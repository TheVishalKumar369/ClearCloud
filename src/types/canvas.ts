export type AwsRegion = 'us-east-1' | 'us-west-2' | 'eu-central-1' | 'ap-south-1';

export type BlockKind =
  | 'container'
  | 'website'
  | 'api'
  | 'function'
  | 'storage'
  | 'database'
  | 'bedrock'
  | 'knowledgebase'
  | 'cognito'
  | 'dynamodb';

export type BlockCategory = 'core' | 'ai';

export type BlockStatus = 'Live' | 'Deploying' | 'Sleeping';

export type PlanTier = 'free' | 'pro' | 'team';

export type AccountProfile = 'dev-sandbox' | 'staging-aws' | 'prod-aws';

export type AutoSleepPolicy = 'off' | '7d' | '14d';

export type DockerBlueprint = 'web-app' | 'ai-bot' | 'full-stack' | 'worker' | 'github';

export type DockerRuntime = 'node' | 'python' | 'static' | 'custom-dockerfile';

export type DockerSizeTier = 'starter' | 'growth' | 'scale';

export interface DockerBoxConfig {
  blueprint: DockerBlueprint;
  runtime: DockerRuntime;
  sizeTier: DockerSizeTier;
  port: number;
  githubUrl?: string;
  detectedStack?: string;
  autoPause: boolean;
  exposePublicUrl: boolean;
  awsServiceArn?: string;
  ecrRepoUri?: string;
  liveAwsDeployed?: boolean;
}

export interface BlockEnvVar {
  key: string;
  value: string;
  autoWired?: boolean;
}

export interface BlockFileItem {
  id: string;
  name: string;
  sizeBytes: number;
  uploadedAt: string;
}

export interface BlockLogEntry {
  id: string;
  time: string;
  message: string;
}

export interface CanvasBlock {
  id: string;
  kind: BlockKind;
  name: string;
  subtitle: string;
  awsBacking: string;
  region: AwsRegion;
  x: number;
  y: number;
  status: BlockStatus;
  deployStage?: number; // 1..3 while Deploying
  monthlyEstimate: number;
  endpoint: string;
  repo?: string;
  version: string;
  previousVersion?: string;
  idleDays?: number;
  corsEnabled?: boolean;
  publicAccess?: boolean;
  aiModel?: string;
  guardrailsEnabled?: boolean;
  authProvider?: string;
  tableBillingMode?: string;
  indexedDocs?: number;
  dockerConfig?: DockerBoxConfig;
  envVars: BlockEnvVar[];
  files?: BlockFileItem[];
  logs: BlockLogEntry[];
}

export interface CanvasWire {
  id: string;
  sourceId: string;
  targetId: string;
  envKey: string;
  iamSummary: string;
  iamAction?: string;
  createdAt: string;
}

export type RequestScenario = 'checkout' | 'upload' | 'ask-ai' | 'health';

export interface RequestTraceHop {
  id: string;
  blockId: string;
  blockName: string;
  wireId?: string;
  status: 'ok' | 'error' | 'warn';
  code: number;
  latencyMs: number;
  detail: string;
  fixAction?: 'wake' | 'cors' | 'guardrails';
}

export interface CliCommandEntry {
  id: string;
  timestamp: string;
  summary: string;
  region: AwsRegion;
  command: string;
}

export interface CanvasStudioState {
  region: AwsRegion;
  monthlyBudgetCap: number;
  planTier: PlanTier;
  accountProfile: AccountProfile;
  autoSleepPolicy: AutoSleepPolicy;
  blocks: CanvasBlock[];
  wires: CanvasWire[];
  cliHistory: CliCommandEntry[];
}
