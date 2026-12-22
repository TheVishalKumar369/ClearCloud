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
import { AssumeRoleCommand, STSClient } from '@aws-sdk/client-sts';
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
import { isValidExternalId, isValidIamRoleArn } from './awsOnboarding.ts';
import { guessContentType, isValidRegion } from './workspaceStore.ts';

/**
 * Per-request, per-user cross-account AWS STS context.
 * MyClearCloud NEVER executes S3, Cost Explorer, ECR, or App Runner calls against
 * the server's own AWS credentials — every live AWS call MUST assume the signed-in
 * user's own scoped IAM Role with their unique External ID.
 */
export interface AssumedAwsContext {
  uid: string;
  roleArn: string;
  externalId: string;
  region: AwsRegion;
}

interface ScopedAwsCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
}

interface CachedStsEntry {
  credentials: ScopedAwsCredentials;
  expiresAtMs: number;
}

const MAX_STS_CACHE_ENTRIES = 500;
const STS_REFRESH_BUFFER_MS = 120_000; // Refresh 2 min before expiry

function extractAccountIdFromRoleArn(roleArn: string): string {
  const match = roleArn.match(/^arn:aws:iam::([0-9]{12}):role\//);
  return match ? match[1] : 'connected';
}

function buildRoleSessionName(uid: string): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_=,.@-]/g, '').slice(0, 42);
  return `myclearcloud-${safeUid || 'session'}`;
}

export class AwsBridge {
  // Short-lived in-memory temporary STS token cache strictly keyed by (uid, roleArn, externalId)
  private readonly stsCache = new Map<string, CachedStsEntry>();

  private hasConfiguredStsBrokerCredentials(): boolean {
    const hasKeys = Boolean(
      process.env.AWS_ACCESS_KEY_ID?.trim() && process.env.AWS_SECRET_ACCESS_KEY?.trim()
    );
    const hasProfile = Boolean(process.env.AWS_PROFILE?.trim());
    const hasTaskRole = Boolean(
      process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI?.trim() ||
        process.env.AWS_CONTAINER_CREDENTIALS_FULL_URI?.trim() ||
        process.env.AWS_WEB_IDENTITY_TOKEN_FILE?.trim()
    );
    return hasKeys || hasProfile || hasTaskRole;
  }

  public getConfiguredRegion(fallback: AwsRegion): AwsRegion {
    const envRegion = process.env.AWS_REGION?.trim();
    if (envRegion && isValidRegion(envRegion)) return envRegion;
    return fallback;
  }

  /**
   * Resolves short-lived (15-minute) STS temporary credentials strictly for the
   * caller's verified cross-account IAM Role + External ID.
   * Never falls back to host/founder AWS credentials.
   */
  private async resolveAssumedCredentials(
    ctx: AssumedAwsContext | null | undefined
  ): Promise<ScopedAwsCredentials | null> {
    if (!ctx || !this.hasConfiguredStsBrokerCredentials()) return null;
    if (!ctx.uid || !isValidIamRoleArn(ctx.roleArn) || !isValidExternalId(ctx.externalId)) {
      return null;
    }

    const cacheKey = `${ctx.uid}:${ctx.roleArn}:${ctx.externalId}`;
    const now = Date.now();
    const cached = this.stsCache.get(cacheKey);
    if (cached && cached.expiresAtMs - STS_REFRESH_BUFFER_MS > now) {
      return cached.credentials;
    }

    try {
      const sts = new STSClient({ region: ctx.region });
      const assumed = await sts.send(
        new AssumeRoleCommand({
          RoleArn: ctx.roleArn,
          ExternalId: ctx.externalId,
          RoleSessionName: buildRoleSessionName(ctx.uid),
          DurationSeconds: 900, // 15-minute temporary session
        })
      );

      const creds = assumed.Credentials;
      if (!creds?.AccessKeyId || !creds.SecretAccessKey || !creds.SessionToken) {
        return null;
      }

      const scoped: ScopedAwsCredentials = {
        accessKeyId: creds.AccessKeyId,
        secretAccessKey: creds.SecretAccessKey,
        sessionToken: creds.SessionToken,
      };
      const expiresAtMs = creds.Expiration
        ? creds.Expiration.getTime()
        : now + 14 * 60 * 1000;

      // Bound cache size to prevent unbounded memory growth
      if (this.stsCache.size >= MAX_STS_CACHE_ENTRIES) {
        const oldestKey = this.stsCache.keys().next().value;
        if (oldestKey) this.stsCache.delete(oldestKey);
      }
      this.stsCache.set(cacheKey, { credentials: scoped, expiresAtMs });
      return scoped;
    } catch {
      this.stsCache.delete(cacheKey);
      return null;
    }
  }

  public async getStatus(
    defaultRegion: AwsRegion,
    ctx?: AssumedAwsContext | null
  ): Promise<ConnectionStatus> {
    const region = ctx?.region || this.getConfiguredRegion(defaultRegion);

    // Without an authenticated user's own verified IAM Role, ALWAYS stay in Practice / Local mode.
    // Never reveal or use the host/founder AWS account identity.
    if (!ctx) {
      return {
        mode: 'local-workspace',
        region,
        accountId: 'local-sandbox',
        arn: null,
        profileName: 'local-sandbox',
        liveCapabilities: { s3: false, costExplorer: false, sts: false },
      };
    }

    const creds = await this.resolveAssumedCredentials(ctx);
    if (!creds) {
      return {
        mode: 'local-workspace',
        region,
        accountId: 'local-sandbox',
        arn: null,
        profileName: 'local-sandbox',
        liveCapabilities: { s3: false, costExplorer: false, sts: false },
      };
    }

    return {
      mode: 'aws-live',
      region: ctx.region,
      accountId: extractAccountIdFromRoleArn(ctx.roleArn),
      arn: ctx.roleArn,
      profileName: 'sts-assumed-role',
      liveCapabilities: { s3: true, costExplorer: true, sts: true },
    };
  }

  public async listS3Buckets(
    ctx: AssumedAwsContext | null | undefined
  ): Promise<S3Bucket[] | null> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) return null;
    try {
      const client = new S3Client({ region: ctx.region, credentials });
      const res = await client.send(new ListBucketsCommand({}));
      return (res.Buckets || []).map((b) => ({
        name: b.Name || 'unnamed',
        region: ctx.region,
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

  public async createS3Bucket(
    name: string,
    region: AwsRegion,
    ctx: AssumedAwsContext | null | undefined
  ): Promise<boolean> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials) return false;
    const client = new S3Client({ region, credentials });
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

  public async deleteS3Bucket(
    name: string,
    ctx: AssumedAwsContext | null | undefined
  ): Promise<boolean> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) return false;
    const client = new S3Client({ region: ctx.region, credentials });
    await client.send(new DeleteBucketCommand({ Bucket: name }));
    return true;
  }

  public async listS3Objects(
    bucket: string,
    ctx: AssumedAwsContext | null | undefined
  ): Promise<S3ObjectItem[] | null> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) return null;
    try {
      const client = new S3Client({ region: ctx.region, credentials });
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
    ctx: AssumedAwsContext | null | undefined
  ): Promise<boolean> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) return false;
    const client = new S3Client({ region: ctx.region, credentials });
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

  public async deleteS3Object(
    bucket: string,
    key: string,
    ctx: AssumedAwsContext | null | undefined
  ): Promise<boolean> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) return false;
    const client = new S3Client({ region: ctx.region, credentials });
    await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    return true;
  }

  public async createPresignedUrl(
    bucket: string,
    key: string,
    expiresInSeconds: number,
    ctx: AssumedAwsContext | null | undefined
  ): Promise<string | null> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) return null;
    const client = new S3Client({ region: ctx.region, credentials });
    const cmd = new GetObjectCommand({ Bucket: bucket, Key: key });
    return getSignedUrl(client, cmd, { expiresIn: expiresInSeconds });
  }

  public async deployAppBoxToAws(
    params: {
      slug: string;
      region: AwsRegion;
      port: number;
      sizeTier: 'starter' | 'growth' | 'scale';
      exposePublicUrl: boolean;
      envVars: Record<string, string>;
    },
    ctx: AssumedAwsContext | null | undefined
  ): Promise<{
    mode: 'aws-live' | 'local-workspace';
    deployed: boolean;
    serviceArn?: string;
    serviceUrl?: string;
    ecrRepoUri?: string;
    message: string;
  }> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) {
      return {
        mode: 'local-workspace',
        deployed: false,
        message:
          'Running in Practice Mode — connect your own AWS account (Scoped Deploy role) or download the App Box Pack to launch live on AWS.',
      };
    }

    const { slug, region, port, sizeTier, exposePublicUrl, envVars } = params;
    const cpu = sizeTier === 'scale' ? '2048' : sizeTier === 'growth' ? '1024' : '512';
    const memory = sizeTier === 'scale' ? '4096' : sizeTier === 'growth' ? '2048' : '1024';

    try {
      const ecr = new ECRClient({ region, credentials });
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

      const appRunner = new AppRunnerClient({ region, credentials });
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
        message: `Live AWS App Box created in your AWS account (${region}). Push your custom code anytime with the downloadable App Pack.`,
      };
    } catch (err) {
      return {
        mode: 'aws-live',
        deployed: false,
        message:
          err instanceof Error
            ? `AWS launch paused: ${err.message}`
            : 'Could not launch App Box to your AWS account right now.',
      };
    }
  }

  public async toggleAppBoxPowerOnAws(
    action: 'pause' | 'resume',
    serviceArn: string,
    region: AwsRegion,
    ctx: AssumedAwsContext | null | undefined
  ): Promise<{ ok: boolean; message: string }> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials || !ctx) {
      return {
        ok: true,
        message: `App Box ${action === 'pause' ? 'paused' : 'woken'} in Practice Mode.`,
      };
    }
    if (!serviceArn.startsWith('arn:aws:apprunner:')) {
      return { ok: false, message: 'Invalid AWS App Runner service ARN.' };
    }
    // Verify the serviceArn belongs to the exact AWS account in the user's assumed role
    const expectedAccountId = extractAccountIdFromRoleArn(ctx.roleArn);
    const arnParts = serviceArn.split(':');
    if (arnParts.length < 5 || arnParts[4] !== expectedAccountId) {
      return {
        ok: false,
        message: 'Service ARN does not match your connected AWS account.',
      };
    }
    try {
      const client = new AppRunnerClient({ region, credentials });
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

  public async getLiveCostSummary(
    ctx: AssumedAwsContext | null | undefined
  ): Promise<{
    mtdSpendUsd: number;
    dailySeries: { date: string; spendUsd: number }[];
  } | null> {
    const credentials = await this.resolveAssumedCredentials(ctx);
    if (!credentials) return null;
    try {
      const ce = new CostExplorerClient({ region: 'us-east-1', credentials });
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
