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
import {
  AppRunnerClient,
  CreateServiceCommand,
  ListServicesCommand,
  PauseServiceCommand,
  ResumeServiceCommand,
} from '@aws-sdk/client-apprunner';
import {
  CreateRepositoryCommand,
  DescribeRepositoriesCommand,
  ECRClient,
} from '@aws-sdk/client-ecr';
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

  public async deployAppBoxToAws(params: {
    slug: string;
    region: AwsRegion;
    port: number;
    sizeTier: 'starter' | 'growth' | 'scale';
    exposePublicUrl: boolean;
    envVars: Record<string, string>;
  }): Promise<{
    mode: 'aws-live' | 'local-workspace';
    deployed: boolean;
    serviceArn?: string;
    serviceUrl?: string;
    ecrRepoUri?: string;
    message: string;
  }> {
    if (!this.hasConfiguredEnvCredentials()) {
      return {
        mode: 'local-workspace',
        deployed: false,
        message:
          'Running in Sandbox Preview — connect your cloud account or download the App Pack to launch directly onto AWS.',
      };
    }

    const { slug, region, port, sizeTier, exposePublicUrl, envVars } = params;
    const cpu = sizeTier === 'scale' ? '2048' : sizeTier === 'growth' ? '1024' : '512';
    const memory = sizeTier === 'scale' ? '4096' : sizeTier === 'growth' ? '2048' : '1024';

    try {
      const ecr = new ECRClient({ region });
      let ecrRepoUri: string | undefined;
      try {
        const desc = await ecr.send(new DescribeRepositoriesCommand({ repositoryNames: [slug] }));
        ecrRepoUri = desc.repositories?.[0]?.repositoryUri;
      } catch {
        const created = await ecr.send(
          new CreateRepositoryCommand({
            repositoryName: slug,
            imageScanningConfiguration: { scanOnPush: true },
          })
        );
        ecrRepoUri = created.repository?.repositoryUri;
      }

      const appRunner = new AppRunnerClient({ region });
      const existing = await appRunner.send(new ListServicesCommand({ MaxResults: 20 }));
      const match = (existing.ServiceSummaryList || []).find((s) => s.ServiceName === slug);
      if (match && match.ServiceArn) {
        return {
          mode: 'aws-live',
          deployed: true,
          serviceArn: match.ServiceArn,
          serviceUrl: match.ServiceUrl ? `https://${match.ServiceUrl}` : undefined,
          ecrRepoUri,
          message: `Connected to live AWS App Box (${slug}) in ${region}.`,
        };
      }

      const createdSvc = await appRunner.send(
        new CreateServiceCommand({
          ServiceName: slug,
          InstanceConfiguration: { Cpu: cpu, Memory: memory },
          NetworkConfiguration: {
            IngressConfiguration: { IsPubliclyAccessible: exposePublicUrl },
          },
          SourceConfiguration: {
            AutoDeploymentsEnabled: false,
            ImageRepository: {
              ImageIdentifier: 'public.ecr.aws/aws-containers/hello-app-runner:latest',
              ImageRepositoryType: 'ECR_PUBLIC',
              ImageConfiguration: {
                Port: '8000',
                RuntimeEnvironmentVariables: {
                  ...envVars,
                  APP_PORT: String(port),
                },
              },
            },
          },
        })
      );

      const svc = createdSvc.Service;
      return {
        mode: 'aws-live',
        deployed: true,
        serviceArn: svc?.ServiceArn,
        serviceUrl: svc?.ServiceUrl ? `https://${svc.ServiceUrl}` : undefined,
        ecrRepoUri,
        message: `Live AWS App Box created in ${region}. Push your custom code anytime with the downloadable App Pack.`,
      };
    } catch (err) {
      return {
        mode: 'aws-live',
        deployed: false,
        message:
          err instanceof Error
            ? `AWS launch paused: ${err.message}`
            : 'Could not launch App Box to AWS right now.',
      };
    }
  }

  public async toggleAppBoxPowerOnAws(
    action: 'pause' | 'resume',
    serviceArn: string,
    region: AwsRegion
  ): Promise<{ ok: boolean; message: string }> {
    if (!this.hasConfiguredEnvCredentials()) {
      return { ok: true, message: `App Box ${action === 'pause' ? 'paused' : 'woken'} in Sandbox Preview.` };
    }
    if (!serviceArn.startsWith('arn:aws:apprunner:')) {
      return { ok: false, message: 'Invalid AWS App Runner service ARN.' };
    }
    try {
      const client = new AppRunnerClient({ region });
      if (action === 'pause') {
        await client.send(new PauseServiceCommand({ ServiceArn: serviceArn }));
      } else {
        await client.send(new ResumeServiceCommand({ ServiceArn: serviceArn }));
      }
      return {
        ok: true,
        message: `Live AWS App Box ${action === 'pause' ? 'paused to save cost' : 'woken up'}.`,
      };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Could not update AWS App Box power state.',
      };
    }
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
