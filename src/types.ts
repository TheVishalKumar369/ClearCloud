export type AwsRegion =
  | 'us-east-1'
  | 'us-west-2'
  | 'eu-west-1'
  | 'eu-central-1'
  | 'ap-south-1'
  | 'ap-southeast-1';

export const AWS_REGIONS: { id: AwsRegion; label: string; location: string }[] = [
  { id: 'us-east-1', label: 'us-east-1', location: 'N. Virginia' },
  { id: 'us-west-2', label: 'us-west-2', location: 'Oregon' },
  { id: 'eu-west-1', label: 'eu-west-1', location: 'Ireland' },
  { id: 'eu-central-1', label: 'eu-central-1', location: 'Frankfurt' },
  { id: 'ap-south-1', label: 'ap-south-1', location: 'Mumbai' },
  { id: 'ap-southeast-1', label: 'ap-southeast-1', location: 'Singapore' },
];

export interface ConnectionStatus {
  mode: 'aws-live' | 'local-workspace';
  region: AwsRegion;
  accountId: string;
  arn: string | null;
  profileName: string;
  liveCapabilities: {
    s3: boolean;
    costExplorer: boolean;
    sts: boolean;
  };
}

export interface SiteRevision {
  version: number;
  deployedAt: string;
  note: string;
  sizeBytes: number;
  fileCount: number;
}

export interface StaticSite {
  id: string;
  name: string;
  slug: string;
  bucketName: string;
  distributionId: string;
  customDomain: string;
  region: AwsRegion;
  sourceType: 'upload' | 'template' | 'git';
  sourceLabel: string;
  repoUrl?: string;
  status: 'live' | 'deploying' | 'paused';
  autoHttps: boolean;
  cdnInvalidatedAt: string;
  createdAt: string;
  updatedAt: string;
  monthlyRequests: number;
  sizeBytes: number;
  activeRevision: number;
  revisions: SiteRevision[];
  files: string[];
}

export interface ServiceEnvVar {
  key: string;
  value: string;
  secret?: boolean;
}

export interface ServiceRevision {
  version: number;
  deployedAt: string;
  sourceUri: string;
  note: string;
}

export interface ServiceLogEntry {
  id: string;
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  message: string;
}

export type ComputeTier = 'starter' | 'standard' | 'scale';

export interface ContainerService {
  id: string;
  name: string;
  slug: string;
  sourceType: 'image' | 'git';
  sourceUri: string;
  runtime: 'Node.js 22' | 'Python 3.12' | 'Go 1.23' | 'Docker';
  port: number;
  region: AwsRegion;
  tier: ComputeTier;
  monthlyEstimateUsd: number;
  minInstances: number;
  maxInstances: number;
  scaleToZero: boolean;
  status: 'running' | 'deploying' | 'paused' | 'failed';
  endpointUrl: string;
  activeRevision: number;
  revisions: ServiceRevision[];
  envVars: ServiceEnvVar[];
  logs: ServiceLogEntry[];
  createdAt: string;
  updatedAt: string;
  awsResources: {
    appRunnerArn: string;
    logGroup: string;
    iamRole: string;
  };
}

export interface S3Bucket {
  name: string;
  region: AwsRegion;
  createdAt: string;
  publicAccess: 'private' | 'public-read';
  corsEnabled: boolean;
  objectCount: number;
  totalSizeBytes: number;
  source: 'aws' | 'local';
}

export interface S3ObjectItem {
  key: string;
  sizeBytes: number;
  lastModified: string;
  contentType: string;
  etag: string;
  storageClass: string;
  isFolder: boolean;
}

export interface IdleResource {
  id: string;
  name: string;
  awsService: string;
  region: AwsRegion;
  reason: string;
  monthlySavingsUsd: number;
  status: 'idle' | 'cleaned';
  resourceId: string;
}

export interface CostOverview {
  source: 'aws' | 'local';
  monthLabel: string;
  mtdSpendUsd: number;
  forecastedSpendUsd: number;
  budgetCapUsd: number;
  dailyAverageUsd: number;
  alertThresholds: { pct: number; enabled: boolean }[];
  dailySeries: { date: string; spendUsd: number }[];
  serviceBreakdown: {
    service: string;
    amountUsd: number;
    changePct: number;
    resourceCount: number;
  }[];
  idleResources: IdleResource[];
}

export interface ActivityEvent {
  id: string;
  timestamp: string;
  category: 'static' | 'service' | 's3' | 'cost';
  action: string;
  target: string;
  detail: string;
  region: AwsRegion;
}

export interface OverviewData {
  status: ConnectionStatus;
  summary: {
    totalSites: number;
    liveSites: number;
    totalServices: number;
    runningServices: number;
    totalBuckets: number;
    totalStorageBytes: number;
    mtdSpendUsd: number;
    forecastedSpendUsd: number;
    budgetCapUsd: number;
    idleSavingsUsd: number;
    idleCount: number;
  };
  recentDeployments: {
    id: string;
    kind: 'static' | 'service';
    name: string;
    stack: string;
    region: AwsRegion;
    status: string;
    url: string;
    updatedAt: string;
  }[];
  activities: ActivityEvent[];
  idleResources: IdleResource[];
}
