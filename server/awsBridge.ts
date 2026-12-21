import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { GetCallerIdentityCommand, STSClient } from '@aws-sdk/client-sts';
import { CostExplorerClient, GetCostAndUsageCommand } from '@aws-sdk/client-cost-explorer';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AwsRegion, ConnectionStatus, S3Bucket, S3ObjectItem } from '../src/types.ts';
import { guessContentType, isValidRegion } from './workspaceStore.ts';

export class AwsBridge {
  private cachedStatus: ConnectionStatus | null = null;
  private lastCheckedMs = 0;

  private hasConfiguredEnvCredentials(): boolean {
    const hasKeys = Boolean(
      process.env.AWS_ACCESS_KEY_ID?.trim() && process.env.AWS_SECRET_ACCESS_KEY?.trim()
    );
    const hasProfile = Boolean(process.env.AWS_PROFILE?.trim());
    return hasKeys || hasProfile;
  }

  public getConfiguredRegion(fallback: AwsRegion): AwsRegion {
    const envRegion = process.env.AWS_REGION?.trim();
    if (envRegion && isValidRegion(envRegion)) return envRegion;
    return fallback;
  }

  public async getStatus(defaultRegion: AwsRegion): Promise<ConnectionStatus> {
    const region = this.getConfiguredRegion(defaultRegion);
    const now = Date.now();
    if (this.cachedStatus && now - this.lastCheckedMs < 30_000) {
      return { ...this.cachedStatus, region };
    }

    if (!this.hasConfiguredEnvCredentials()) {
      this.cachedStatus = {
        mode: 'local-workspace',
        region,
        accountId: 'local-sandbox',
        arn: null,
        profileName: 'local-sandbox',
        liveCapabilities: { s3: false, costExplorer: false, sts: false },
      };
      this.lastCheckedMs = now;
      return this.cachedStatus;
    }

    try {
      const sts = new STSClient({ region });
      const identity = await sts.send(new GetCallerIdentityCommand({}));
      this.cachedStatus = {
        mode: 'aws-live',
        region,
        accountId: identity.Account || 'connected',
        arn: identity.Arn || null,
        profileName: process.env.AWS_PROFILE?.trim() || 'env-credentials',
        liveCapabilities: { s3: true, costExplorer: true, sts: true },
      };
      this.lastCheckedMs = now;
      return this.cachedStatus;
    } catch {
      this.cachedStatus = {
        mode: 'local-workspace',
        region,
        accountId: 'local-sandbox',
        arn: null,
        profileName: 'local-sandbox',
        liveCapabilities: { s3: false, costExplorer: false, sts: false },
      };
      this.lastCheckedMs = now;
      return this.cachedStatus;
    }
  }

  public async listS3Buckets(region: AwsRegion): Promise<S3Bucket[] | null> {
    if (!this.hasConfiguredEnvCredentials()) return null;
    try {
      const client = new S3Client({ region });
      const res = await client.send(new ListBucketsCommand({}));
      return (res.Buckets || []).map((b) => ({
        name: b.Name || 'unnamed',
        region,
        createdAt: b.CreationDate ? b.CreationDate.toISOString() : new Date().toISOString(),
        publicAccess: 'private',
        corsEnabled: false,
        objectCount: 0,
        totalSizeBytes: 0,
        source: 'aws',
      }));
    } catch {
      return null;
    }
  }

  public async createS3Bucket(name: string, region: AwsRegion): Promise<boolean> {
    if (!this.hasConfiguredEnvCredentials()) return false;
    const client = new S3Client({ region });
    await client.send(
      new CreateBucketCommand({
        Bucket: name,
        ...(region !== 'us-east-1'
          ? { CreateBucketConfiguration: { LocationConstraint: region } }
          : {}),
      })
    );
    return true;
  }

  public async deleteS3Bucket(name: string, region: AwsRegion): Promise<boolean> {
    if (!this.hasConfiguredEnvCredentials()) return false;
    const client = new S3Client({ region });
    await client.send(new DeleteBucketCommand({ Bucket: name }));
    return true;
  }

  public async listS3Objects(bucket: string, region: AwsRegion): Promise<S3ObjectItem[] | null> {
    if (!this.hasConfiguredEnvCredentials()) return null;
    try {
      const client = new S3Client({ region });
      const res = await client.send(new ListObjectsV2Command({ Bucket: bucket, MaxKeys: 200 }));
      return (res.Contents || []).map((obj) => {
        const key = obj.Key || '';
        return {
          key,
          sizeBytes: obj.Size || 0,
          lastModified: obj.LastModified ? obj.LastModified.toISOString() : new Date().toISOString(),
          contentType: key.endsWith('/') ? 'application/x-directory' : guessContentType(key),
          etag: obj.ETag || '-',
          storageClass: obj.StorageClass || 'STANDARD',
          isFolder: key.endsWith('/'),
        };
      });
    } catch {
      return null;
    }
  }

  public async putS3Object(
    bucket: string,
    key: string,
    body: Buffer,
    region: AwsRegion
  ): Promise<boolean> {
    if (!this.hasConfiguredEnvCredentials()) return false;
    const client = new S3Client({ region });
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: guessContentType(key),
      })
    );
    return true;
  }

  public async deleteS3Object(bucket: string, key: string, region: AwsRegion): Promise<boolean> {
    if (!this.hasConfiguredEnvCredentials()) return false;
    const client = new S3Client({ region });
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  }

  public async createPresignedUrl(
    bucket: string,
    key: string,
    expiresInSeconds: number,
    region: AwsRegion
  ): Promise<string | null> {
    if (!this.hasConfiguredEnvCredentials()) return null;
    const client = new S3Client({ region });
    const cmd = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(client, cmd, { expiresIn: expiresInSeconds });
  }

  public async getLiveCostSummary(): Promise<{
    mtdSpendUsd: number;
    dailySeries: { date: string; spendUsd: number }[];
  } | null> {
    if (!this.hasConfiguredEnvCredentials()) return null;
    try {
      const ce = new CostExplorerClient({ region: 'us-east-1' });
      const now = new Date();
      const start = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
      const endDate = new Date(now.getTime() + 86400 * 1000);
      const end = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}-${String(endDate.getDate()).padStart(2, '0')}`;

      const res = await ce.send(
        new GetCostAndUsageCommand({
          TimePeriod: { Start: start, End: end },
          Granularity: 'DAILY',
          Metrics: ['UnblendedCost'],
        })
      );

      let total = 0;
      const dailySeries = (res.ResultsByTime || []).map((r) => {
        const amount = Number(r.Total?.UnblendedCost?.Amount || 0);
        total += amount;
        return {
          date: r.TimePeriod?.Start?.slice(5) || '',
          spendUsd: Number(amount.toFixed(2)),
        };
      });

      return {
        mtdSpendUsd: Number(total.toFixed(2)),
        dailySeries,
      };
    } catch {
      return null;
    }
  }
}
