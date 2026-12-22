import {
  AccountProfile,
  AwsRegion,
  BlockCategory,
  BlockKind,
  CanvasBlock,
  CanvasStudioState,
  CanvasWire,
  CliCommandEntry,
  RequestScenario,
} from '../types/canvas';

export const BLOCK_WIDTH = 256;
export const BLOCK_HEIGHT = 132;

export const AWS_REGIONS: { id: AwsRegion; label: string }[] = [
  { id: 'us-east-1', label: 'N. Virginia' },
  { id: 'us-west-2', label: 'Oregon' },
  { id: 'eu-central-1', label: 'Frankfurt' },
  { id: 'ap-south-1', label: 'Mumbai' },
];

export interface AccountProfileMeta {
  id: AccountProfile;
  label: string;
  shortLabel: string;
  description: string;
  requiresPro: boolean;
}

export const ACCOUNT_PROFILES: AccountProfileMeta[] = [
  {
    id: 'dev-sandbox',
    label: 'Practice (Dev Sandbox)',
    shortLabel: 'Practice',
    description: 'Safe local & sandbox AWS workspace for building and testing.',
    requiresPro: false,
  },
  {
    id: 'staging-aws',
    label: 'Staging AWS',
    shortLabel: 'Staging',
    description: 'Pre-launch environment isolated from live customer traffic.',
    requiresPro: true,
  },
  {
    id: 'prod-aws',
    label: 'Production AWS',
    shortLabel: 'Prod',
    description: 'Live customer-facing AWS account with manual confirmation gates.',
    requiresPro: true,
  },
];

export interface BedrockModelOption {
  id: string;
  label: string;
  note: string;
}

export const BEDROCK_MODELS: BedrockModelOption[] = [
  {
    id: 'anthropic.claude-3-7-sonnet-20250219-v1:0',
    label: 'Claude 3.7 Sonnet',
    note: 'Best overall reasoning & coding',
  },
  {
    id: 'anthropic.claude-3-5-haiku-20241022-v1:0',
    label: 'Claude 3.5 Haiku',
    note: 'Fast & low-cost chat responses',
  },
  {
    id: 'amazon.nova-pro-v1:0',
    label: 'Amazon Nova Pro',
    note: 'Multimodal AWS native model',
  },
  {
    id: 'amazon.nova-lite-v1:0',
    label: 'Amazon Nova Lite',
    note: 'Ultra-low-cost high volume',
  },
  {
    id: 'meta.llama3-3-70b-instruct-v1:0',
    label: 'Llama 3.3 70B',
    note: 'Open-weight serverless inference',
  },
];

export interface BlockCatalogItem {
  kind: BlockKind;
  category: BlockCategory;
  defaultName: string;
  plainRole: string;
  awsBacking: string;
  monthlyEstimate: number;
  sampleRepo?: string;
}

export const BLOCK_CATALOG: BlockCatalogItem[] = [
  {
    kind: 'container',
    category: 'core',
    defaultName: 'app-box',
    plainRole: 'Docker App Box',
    awsBacking: 'Docker · AWS ECS & ECR',
    monthlyEstimate: 7.0,
    sampleRepo: 'github.com/myclearcloud/starter-app-box',
  },
  {
    kind: 'website',
    category: 'core',
    defaultName: 'web-frontend',
    plainRole: 'Public Website',
    awsBacking: 'S3 + CloudFront CDN',
    monthlyEstimate: 1.5,
  },
  {
    kind: 'api',
    category: 'core',
    defaultName: 'core-api',
    plainRole: 'Backend API Server',
    awsBacking: 'AWS App Runner / ECS',
    monthlyEstimate: 7.0,
  },
  {
    kind: 'storage',
    category: 'core',
    defaultName: 'media-bucket',
    plainRole: 'Private File Vault',
    awsBacking: 'Amazon S3 (Private)',
    monthlyEstimate: 0.45,
  },
  {
    kind: 'database',
    category: 'core',
    defaultName: 'app-postgres',
    plainRole: 'SQL Database',
    awsBacking: 'Amazon RDS PostgreSQL',
    monthlyEstimate: 12.0,
  },
  {
    kind: 'function',
    category: 'core',
    defaultName: 'email-worker',
    plainRole: 'Background Task',
    awsBacking: 'AWS Lambda Serverless',
    monthlyEstimate: 0,
  },
  {
    kind: 'bedrock',
    category: 'ai',
    defaultName: 'ai-assistant',
    plainRole: 'Private AI Model',
    awsBacking: 'Amazon Bedrock + Guardrails',
    monthlyEstimate: 4.5,
  },
  {
    kind: 'knowledgebase',
    category: 'ai',
    defaultName: 'docs-search',
    plainRole: 'PDF & Docs Search',
    awsBacking: 'Bedrock Knowledge Base (RAG)',
    monthlyEstimate: 3.0,
  },
  {
    kind: 'cognito',
    category: 'core',
    defaultName: 'user-auth',
    plainRole: 'User Sign-In',
    awsBacking: 'Amazon Cognito User Pool',
    monthlyEstimate: 0,
  },
  {
    kind: 'dynamodb',
    category: 'core',
    defaultName: 'fast-records',
    plainRole: 'Fast NoSQL Table',
    awsBacking: 'Amazon DynamoDB On-Demand',
    monthlyEstimate: 0.75,
  },
];

export type TemplateCategory = 'containers' | 'business' | 'creators' | 'apps';

export type TemplateId =
  | 'docker-web'
  | 'docker-ai'
  | 'docker-fullstack'
  | 'docker-worker'
  | 'docker-github'
  | 'fullstack'
  | 'ai-rag'
  | 'online-store'
  | 'booking-app'
  | 'creator-blog'
  | 'restaurant-orders'
  | 'blank';

export interface TemplateCatalogItem {
  id: TemplateId;
  category: TemplateCategory;
  title: string;
  audience: string;
  summary: string;
  cost: string;
  blockCount: number;
  suggestedScenario?: RequestScenario;
}

export const TEMPLATE_CATALOG: TemplateCatalogItem[] = [
  {
    id: 'docker-web',
    category: 'containers',
    title: 'Web App Box (Docker)',
    audience: 'Docker Starter',
    summary: 'A single Docker App Box with HTTPS plus a private S3 vault for user uploads.',
    cost: '~$7.45/mo · 2 parts',
    blockCount: 2,
    suggestedScenario: 'upload',
  },
  {
    id: 'docker-ai',
    category: 'containers',
    title: 'Private AI Chat Box',
    audience: 'AI & Docs',
    summary: 'Docker chat app wired to Amazon Bedrock AI, PDF RAG search, and a private S3 folder.',
    cost: '~$14.95/mo · 4 parts',
    blockCount: 4,
    suggestedScenario: 'ask-ai',
  },
  {
    id: 'docker-fullstack',
    category: 'containers',
    title: 'Full-Stack SaaS Box',
    audience: 'SaaS Founders',
    summary: 'Docker app connected to PostgreSQL, private S3 storage, and Cognito login.',
    cost: '~$19.45/mo · 4 parts',
    blockCount: 4,
    suggestedScenario: 'checkout',
  },
  {
    id: 'docker-worker',
    category: 'containers',
    title: 'Private Background Worker',
    audience: 'Automation',
    summary: 'Internal Docker worker (no public URL) synced with DynamoDB and a private S3 vault.',
    cost: '~$8.20/mo · 3 parts',
    blockCount: 3,
    suggestedScenario: 'health',
  },
  {
    id: 'docker-github',
    category: 'containers',
    title: 'Launch from GitHub Repo',
    audience: 'GitHub → AWS',
    summary: 'Auto-detects any Node.js or Python GitHub repo, packs a Dockerfile, and wires S3.',
    cost: '~$7.45/mo · 2 parts',
    blockCount: 2,
    suggestedScenario: 'health',
  },
  {
    id: 'fullstack',
    category: 'apps',
    title: 'Classic Full-Stack Web App',
    audience: 'Web & API',
    summary: 'Fast CloudFront website, backend API server, PostgreSQL database, and private S3 files.',
    cost: '~$20.95/mo · 4 parts',
    blockCount: 4,
    suggestedScenario: 'checkout',
  },
  {
    id: 'ai-rag',
    category: 'apps',
    title: 'AI Knowledge Assistant (RAG)',
    audience: 'Teams & Support',
    summary: 'Chat website with Cognito login, Bedrock AI guardrails, and PDF docs search.',
    cost: '~$9.45/mo · 5 parts',
    blockCount: 5,
    suggestedScenario: 'ask-ai',
  },
  {
    id: 'online-store',
    category: 'business',
    title: 'Online Shop & Checkout',
    audience: 'E-Commerce',
    summary: 'Storefront website, checkout API, orders PostgreSQL database, and product photos S3.',
    cost: '~$20.95/mo · 4 parts',
    blockCount: 4,
    suggestedScenario: 'checkout',
  },
  {
    id: 'booking-app',
    category: 'business',
    title: 'Clinic & Salon Booking App',
    audience: 'Local Business',
    summary: 'Appointment booking site, slots API, fast DynamoDB schedule table, and reminder Lambda.',
    cost: '~$9.25/mo · 4 parts',
    blockCount: 4,
    suggestedScenario: 'health',
  },
  {
    id: 'creator-blog',
    category: 'creators',
    title: 'Creator Portfolio & Media Hub',
    audience: 'Creators',
    summary: 'Lightning-fast static website, private media downloads S3, and contact form Lambda.',
    cost: '~$1.95/mo · 3 parts',
    blockCount: 3,
    suggestedScenario: 'upload',
  },
  {
    id: 'restaurant-orders',
    category: 'business',
    title: 'Restaurant Menu & Live Orders',
    audience: 'Food & Retail',
    summary: 'Menu site, live ordering API, DynamoDB kitchen queue, and menu photo storage.',
    cost: '~$9.70/mo · 4 parts',
    blockCount: 4,
    suggestedScenario: 'checkout',
  },
  {
    id: 'blank',
    category: 'creators',
    title: 'Blank Canvas',
    audience: 'Custom Build',
    summary: 'Start completely empty and add only the exact cloud parts you need.',
    cost: '$0.00/mo · 0 parts',
    blockCount: 0,
    suggestedScenario: 'health',
  },
];

export function slugify(raw: string): string {
  const cleaned = raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
  return cleaned.slice(0, 40) || 'my-service';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}

export function buildEndpoint(kind: BlockKind, name: string, region: AwsRegion): string {
  const slug = slugify(name);
  switch (kind) {
    case 'container':
      return `https://${slug}.ecs.${region}.on.aws`;
    case 'website':
      return `https://${slug}.cloudfront.net`;
    case 'api':
      return `https://${slug}.api.${region}.on.aws`;
    case 'storage':
      return `s3://${slug}-bucket`;
    case 'database':
      return `postgres://app@${slug}.rds.${region}.internal:5432/appdb`;
    case 'function':
      return `arn:aws:lambda:${region}:account:function:${slug}`;
    case 'bedrock':
      return `bedrock-runtime.${region}.amazonaws.com`;
    case 'knowledgebase':
      return `kb-${slug.slice(0, 12)}.${region}.bedrock.internal`;
    case 'cognito':
      return `https://${slug}.auth.${region}.amazoncognito.com`;
    case 'dynamodb':
      return `arn:aws:dynamodb:${region}:account:table/${slug}`;
  }
}

export function buildCreateCli(kind: BlockKind, name: string, region: AwsRegion): string {
  const slug = slugify(name);
  switch (kind) {
    case 'container':
      return `aws ecr create-repository --repository-name ${slug} --region ${region} && aws ecs create-express-gateway-service --service-name ${slug} --region ${region}`;
    case 'website':
      return `aws s3api create-bucket --bucket ${slug}-web --region ${region} && aws cloudfront create-distribution --origin-domain-name ${slug}-web.s3.amazonaws.com`;
    case 'api':
      return `aws ecs create-express-gateway-service --service-name ${slug} --region ${region}`;
    case 'storage':
      return `aws s3api create-bucket --bucket ${slug}-bucket --region ${region} && aws s3api put-public-access-block --bucket ${slug}-bucket --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true`;
    case 'database':
      return `aws rds create-db-instance --db-instance-identifier ${slug} --engine postgres --db-instance-class db.t4g.micro --no-publicly-accessible --region ${region}`;
    case 'function':
      return `aws lambda create-function --function-name ${slug} --runtime nodejs22.x --handler index.handler --region ${region}`;
    case 'bedrock':
      return `aws bedrock create-guardrail --name ${slug}-guardrail --blocked-input-messaging "Blocked by policy" --region ${region}`;
    case 'knowledgebase':
      return `aws bedrock-agent create-knowledge-base --name ${slug} --region ${region}`;
    case 'cognito':
      return `aws cognito-idp create-user-pool --pool-name ${slug} --region ${region}`;
    case 'dynamodb':
      return `aws dynamodb create-table --table-name ${slug} --billing-mode PAY_PER_REQUEST --attribute-definitions AttributeName=pk,AttributeType=S --key-schema AttributeName=pk,KeyType=HASH --region ${region}`;
  }
}

export interface BlockSecurityInfo {
  exposure: string;
  detail: string;
  riskLevel: 'safe' | 'warn';
}

export function getBlockSecurityInfo(block: CanvasBlock): BlockSecurityInfo {
  switch (block.kind) {
    case 'storage':
      if (block.publicAccess) {
        return {
          exposure: 'Public S3 Bucket',
          detail: 'Public read access is enabled — lock private unless intentionally hosting public assets.',
          riskLevel: 'warn',
        };
      }
      return {
        exposure: 'Private S3 Vault',
        detail: block.corsEnabled
          ? 'Block Public Access ON · Signed browser uploads enabled'
          : 'Block Public Access ON · Private IAM access only',
        riskLevel: 'safe',
      };
    case 'bedrock':
      if (block.guardrailsEnabled === false) {
        return {
          exposure: 'Private AI · No Guardrails',
          detail: 'Enable Bedrock Guardrails to redact PII and block prompt injection.',
          riskLevel: 'warn',
        };
      }
      return {
        exposure: 'Private AI + Guardrails',
        detail: 'Zero-data-retention Bedrock endpoint with PII redaction ON',
        riskLevel: 'safe',
      };
    case 'container':
      if (block.dockerConfig && block.dockerConfig.exposePublicUrl === false) {
        return {
          exposure: 'Private Internal Box',
          detail: 'No public internet URL · Private VPC worker only',
          riskLevel: 'safe',
        };
      }
      return {
        exposure: 'Public HTTPS',
        detail: 'Managed TLS 1.3 HTTPS endpoint with isolated IAM task role',
        riskLevel: 'safe',
      };
    case 'website':
      return {
        exposure: 'Public HTTPS CDN',
        detail: 'CloudFront TLS 1.3 edge with Origin Access Control (OAC)',
        riskLevel: 'safe',
      };
    case 'api':
      return {
        exposure: 'Public HTTPS API',
        detail: 'TLS 1.3 HTTPS with scoped least-privilege IAM execution role',
        riskLevel: 'safe',
      };
    case 'database':
      return {
        exposure: 'Private Subnet Only',
        detail: 'No public IP · Encrypted at rest (KMS) · IAM/VPC restricted',
        riskLevel: 'safe',
      };
    case 'dynamodb':
      return {
        exposure: 'Private IAM Table',
        detail: 'Encrypted at rest · Scoped IAM read/write actions only',
        riskLevel: 'safe',
      };
    case 'function':
      return {
        exposure: 'Private Serverless',
        detail: 'Event-triggered IAM execution role with zero open ports',
        riskLevel: 'safe',
      };
    case 'knowledgebase':
      return {
        exposure: 'Private Vector Index',
        detail: 'Isolated RAG embeddings inside your AWS account',
        riskLevel: 'safe',
      };
    case 'cognito':
      return {
        exposure: 'Public Auth Gateway',
        detail: 'Managed OIDC / JWT sign-in with brute-force protection',
        riskLevel: 'safe',
      };
  }
}

export function getWireIamAction(envKey: string, explicitAction?: string): string {
  if (explicitAction && explicitAction.trim()) return explicitAction.trim();
  const key = envKey.toUpperCase();
  if (key.includes('BUCKET') || key.includes('S3')) return 's3:GetObject, s3:PutObject';
  if (key.includes('DATABASE') || key.includes('POSTGRES')) return 'rds-db:connect';
  if (key.includes('DYNAMODB') || key.includes('TABLE')) return 'dynamodb:GetItem, dynamodb:PutItem, dynamodb:Query';
  if (key.includes('BEDROCK') || key.includes('MODEL')) return 'bedrock:InvokeModel';
  if (key.includes('KNOWLEDGE') || key.includes('RAG')) return 'bedrock:RetrieveAndGenerate';
  if (key.includes('COGNITO') || key.includes('AUTH')) return 'cognito-idp:GetUser';
  if (key.includes('LAMBDA') || key.includes('FUNCTION')) return 'lambda:InvokeFunction';
  return 'https:InvokeEndpoint';
}

export function resolveWireConfig(
  source: CanvasBlock,
  target: CanvasBlock
): {
  envKey: string;
  iamSummary: string;
  iamAction: string;
  cliCommand: string;
} {
  const srcSlug = slugify(source.name);
  const tgtSlug = slugify(target.name);

  switch (target.kind) {
    case 'storage':
      return {
        envKey: 'S3_BUCKET_NAME',
        iamSummary: `Grants ${source.name} scoped read & upload permission to ${target.name} without static keys.`,
        iamAction: 's3:GetObject, s3:PutObject',
        cliCommand: `aws iam put-role-policy --role-name ${srcSlug}-role --policy-name allow-${tgtSlug}-s3 --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["s3:GetObject","s3:PutObject"],"Resource":"arn:aws:s3:::${tgtSlug}-bucket/*"}]}'`,
      };
    case 'database':
      return {
        envKey: 'DATABASE_URL',
        iamSummary: `Connects ${source.name} privately to PostgreSQL (${target.name}) over encrypted TLS.`,
        iamAction: 'rds-db:connect',
        cliCommand: `aws secretsmanager get-secret-value --secret-id ${tgtSlug}/db-url --region ${target.region}`,
      };
    case 'dynamodb':
      return {
        envKey: 'DYNAMODB_TABLE_NAME',
        iamSummary: `Grants ${source.name} fast read/write access to DynamoDB table ${target.name}.`,
        iamAction: 'dynamodb:GetItem, dynamodb:PutItem, dynamodb:Query',
        cliCommand: `aws iam put-role-policy --role-name ${srcSlug}-role --policy-name allow-${tgtSlug}-ddb --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["dynamodb:GetItem","dynamodb:PutItem","dynamodb:Query"],"Resource":"arn:aws:dynamodb:${target.region}:*:table/${tgtSlug}"}]}'`,
      };
    case 'bedrock':
      return {
        envKey: 'BEDROCK_MODEL_ID',
        iamSummary: `Allows ${source.name} to call ${target.name} with Amazon Bedrock Guardrails enforced.`,
        iamAction: 'bedrock:InvokeModel',
        cliCommand: `aws iam put-role-policy --role-name ${srcSlug}-role --policy-name allow-bedrock --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":["bedrock:InvokeModel"],"Resource":"*"}]}'`,
      };
    case 'knowledgebase':
      return {
        envKey: 'KNOWLEDGE_BASE_ID',
        iamSummary: `Lets ${source.name} query indexed documents from ${target.name} (RAG).`,
        iamAction: 'bedrock:RetrieveAndGenerate',
        cliCommand: `aws bedrock-agent-runtime retrieve-and-generate --knowledge-base-id ${tgtSlug} --region ${target.region}`,
      };
    case 'cognito':
      return {
        envKey: 'COGNITO_USER_POOL_URL',
        iamSummary: `Enables verified JWT & Google OAuth sign-in from ${target.name} inside ${source.name}.`,
        iamAction: 'cognito-idp:GetUser',
        cliCommand: `aws cognito-idp describe-user-pool --user-pool-id ${tgtSlug} --region ${target.region}`,
      };
    case 'function':
      return {
        envKey: 'WORKER_FUNCTION_ARN',
        iamSummary: `Allows ${source.name} to trigger background Lambda task ${target.name}.`,
        iamAction: 'lambda:InvokeFunction',
        cliCommand: `aws lambda add-permission --function-name ${tgtSlug} --statement-id allow-${srcSlug} --action lambda:InvokeFunction --principal ecs-tasks.amazonaws.com`,
      };
    case 'api':
    case 'container':
      return {
        envKey: 'API_BASE_URL',
        iamSummary: `Routes HTTPS requests from ${source.name} to ${target.name} automatically.`,
        iamAction: 'https:InvokeEndpoint',
        cliCommand: `# Set API_BASE_URL=${target.endpoint} on ${srcSlug}`,
      };
    default:
      return {
        envKey: 'SERVICE_URL',
        iamSummary: `Connects ${source.name} to ${target.name} with scoped environment configuration.`,
        iamAction: 'https:InvokeEndpoint',
        cliCommand: `# Connect ${srcSlug} -> ${tgtSlug}`,
      };
  }
}

function columnForKind(kind: BlockKind): number {
  switch (kind) {
    case 'website':
      return 0;
    case 'cognito':
      return 0;
    case 'container':
    case 'api':
      return 1;
    case 'function':
    case 'bedrock':
    case 'knowledgebase':
      return 2;
    case 'database':
    case 'dynamodb':
    case 'storage':
      return 3;
  }
}

export function autoArrangeBlocks(blocks: CanvasBlock[]): CanvasBlock[] {
  if (blocks.length === 0) return [];
  const buckets = new Map<number, CanvasBlock[]>();
  blocks.forEach((block) => {
    const col = columnForKind(block.kind);
    const list = buckets.get(col) ?? [];
    list.push(block);
    buckets.set(col, list);
  });

  const orderedCols = Array.from(buckets.keys()).sort((a, b) => a - b);
  const colGapX = BLOCK_WIDTH + 96;
  const rowGapY = BLOCK_HEIGHT + 44;
  const startX = 110;
  const startY = 110;

  const positions = new Map<string, { x: number; y: number }>();
  const maxRows = Math.max(...orderedCols.map((c) => (buckets.get(c) ?? []).length), 1);

  orderedCols.forEach((colKey, visualColIdx) => {
    const colBlocks = buckets.get(colKey) ?? [];
    const verticalOffset = ((maxRows - colBlocks.length) * rowGapY) / 2;
    colBlocks.forEach((blk, rowIdx) => {
      positions.set(blk.id, {
        x: Math.round(startX + visualColIdx * colGapX),
        y: Math.round(startY + verticalOffset + rowIdx * rowGapY),
      });
    });
  });

  return blocks.map((b) => {
    const pos = positions.get(b.id);
    return pos ? { ...b, x: pos.x, y: pos.y } : b;
  });
}

function makeBlock(
  id: string,
  kind: BlockKind,
  name: string,
  region: AwsRegion,
  overrides: Partial<CanvasBlock> = {}
): CanvasBlock {
  const meta = BLOCK_CATALOG.find((c) => c.kind === kind) ?? BLOCK_CATALOG[0];
  return {
    id,
    kind,
    name,
    subtitle: overrides.subtitle ?? meta.plainRole,
    awsBacking: overrides.awsBacking ?? meta.awsBacking,
    region,
    x: overrides.x ?? 120,
    y: overrides.y ?? 120,
    status: overrides.status ?? 'Live',
    monthlyEstimate: overrides.monthlyEstimate ?? meta.monthlyEstimate,
    endpoint: overrides.endpoint ?? buildEndpoint(kind, name, region),
    version: overrides.version ?? 'v1.0',
    corsEnabled: kind === 'storage' ? overrides.corsEnabled ?? true : overrides.corsEnabled,
    publicAccess: kind === 'storage' ? overrides.publicAccess ?? false : overrides.publicAccess,
    aiModel: kind === 'bedrock' ? overrides.aiModel ?? BEDROCK_MODELS[0].id : overrides.aiModel,
    guardrailsEnabled:
      kind === 'bedrock' ? overrides.guardrailsEnabled ?? true : overrides.guardrailsEnabled,
    authProvider:
      kind === 'cognito' ? overrides.authProvider ?? 'Email + Google OAuth' : overrides.authProvider,
    tableBillingMode:
      kind === 'dynamodb' ? overrides.tableBillingMode ?? 'PAY_PER_REQUEST' : overrides.tableBillingMode,
    indexedDocs: kind === 'knowledgebase' ? overrides.indexedDocs ?? 12 : overrides.indexedDocs,
    dockerConfig:
      kind === 'container'
        ? overrides.dockerConfig ?? {
            blueprint: 'web-app',
            runtime: 'node',
            sizeTier: 'starter',
            port: 3000,
            autoPause: true,
            exposePublicUrl: true,
          }
        : overrides.dockerConfig,
    envVars: overrides.envVars ?? [],
    files: kind === 'storage' ? overrides.files ?? [] : overrides.files,
    logs: overrides.logs ?? [
      { id: `${id}-log-1`, time: 'Ready', message: `${name} is healthy in ${region}.` },
    ],
    ...overrides,
  };
}

function wireBlocks(blocks: CanvasBlock[], pairs: [string, string][]): {
  blocks: CanvasBlock[];
  wires: CanvasWire[];
  cliHistory: CliCommandEntry[];
} {
  const arranged = autoArrangeBlocks(blocks);
  const byId = new Map(arranged.map((b) => [b.id, { ...b, envVars: [...b.envVars] }]));
  const wires: CanvasWire[] = [];
  const cliHistory: CliCommandEntry[] = [];

  pairs.forEach(([srcId, tgtId], idx) => {
    const src = byId.get(srcId);
    const tgt = byId.get(tgtId);
    if (!src || !tgt) return;
    const cfg = resolveWireConfig(src, tgt);
    wires.push({
      id: `wire-${srcId}-${tgtId}-${idx}`,
      sourceId: srcId,
      targetId: tgtId,
      envKey: cfg.envKey,
      iamSummary: cfg.iamSummary,
      iamAction: cfg.iamAction,
      createdAt: 'Ready',
    });
    src.envVars = [
      ...src.envVars.filter((ev) => ev.key !== cfg.envKey),
      { key: cfg.envKey, value: tgt.endpoint, autoWired: true },
    ];
    cliHistory.push({
      id: `cli-init-${idx}`,
      timestamp: 'Template',
      summary: `Wired ${src.name} → ${tgt.name} (${cfg.envKey})`,
      region: src.region,
      command: cfg.cliCommand,
    });
  });

  return { blocks: Array.from(byId.values()), wires, cliHistory };
}

function buildStudio(
  region: AwsRegion,
  budgetCap: number,
  blocks: CanvasBlock[],
  pairs: [string, string][]
): CanvasStudioState {
  const wired = wireBlocks(blocks, pairs);
  return {
    region,
    monthlyBudgetCap: budgetCap,
    planTier: 'free',
    accountProfile: 'dev-sandbox',
    autoSleepPolicy: 'off',
    blocks: wired.blocks,
    wires: wired.wires,
    cliHistory: wired.cliHistory,
  };
}

export function getFullStackTemplate(region: AwsRegion = 'us-east-1'): CanvasStudioState {
  return buildStudio(
    region,
    30,
    [
      makeBlock('blk-web', 'website', 'web-frontend', region, { subtitle: 'React + Vite Storefront' }),
      makeBlock('blk-api', 'api', 'core-api', region, { subtitle: 'Node.js REST API' }),
      makeBlock('blk-db', 'database', 'app-postgres', region, { subtitle: 'Managed PostgreSQL' }),
      makeBlock('blk-s3', 'storage', 'media-bucket', region, { subtitle: 'Private Uploads Vault' }),
    ],
    [
      ['blk-web', 'blk-api'],
      ['blk-api', 'blk-db'],
      ['blk-api', 'blk-s3'],
    ]
  );
}

export function getAiRagTemplate(region: AwsRegion = 'us-east-1'): CanvasStudioState {
  return buildStudio(
    region,
    25,
    [
      makeBlock('blk-chat', 'website', 'ai-chat-ui', region, { subtitle: 'Private Chat Portal' }),
      makeBlock('blk-auth', 'cognito', 'team-login', region, { subtitle: 'Google + Email Sign-In' }),
      makeBlock('blk-ai', 'bedrock', 'claude-assistant', region, {
        subtitle: 'Claude 3.7 Sonnet · Guardrails ON',
        version: '3.7 Sonnet',
      }),
      makeBlock('blk-kb', 'knowledgebase', 'company-docs', region, {
        subtitle: 'PDF & Policy Vector Search',
        indexedDocs: 18,
      }),
      makeBlock('blk-pdfs', 'storage', 'docs-vault', region, { subtitle: 'Private PDF Storage' }),
    ],
    [
      ['blk-chat', 'blk-auth'],
      ['blk-chat', 'blk-ai'],
      ['blk-ai', 'blk-kb'],
      ['blk-kb', 'blk-pdfs'],
    ]
  );
}

export function getTemplateById(
  id: TemplateId,
  region: AwsRegion = 'us-east-1'
): CanvasStudioState {
  switch (id) {
    case 'docker-web':
      return buildStudio(
        region,
        25,
        [
          makeBlock('blk-box', 'container', 'my-web-box', region, {
            subtitle: 'Website / Web App · Docker Box',
            dockerConfig: {
              blueprint: 'web-app',
              runtime: 'node',
              sizeTier: 'starter',
              port: 3000,
              autoPause: true,
              exposePublicUrl: true,
            },
          }),
          makeBlock('blk-s3', 'storage', 'app-uploads', region),
        ],
        [['blk-box', 'blk-s3']]
      );

    case 'docker-ai':
      return buildStudio(
        region,
        30,
        [
          makeBlock('blk-box', 'container', 'ai-chat-box', region, {
            subtitle: 'AI Chat App · Docker Box',
            dockerConfig: {
              blueprint: 'ai-bot',
              runtime: 'python',
              sizeTier: 'starter',
              port: 8000,
              autoPause: true,
              exposePublicUrl: true,
            },
          }),
          makeBlock('blk-ai', 'bedrock', 'bedrock-brain', region, { version: '3.7 Sonnet' }),
          makeBlock('blk-kb', 'knowledgebase', 'docs-rag', region, { indexedDocs: 14 }),
          makeBlock('blk-s3', 'storage', 'pdf-vault', region),
        ],
        [
          ['blk-box', 'blk-ai'],
          ['blk-box', 'blk-kb'],
          ['blk-kb', 'blk-s3'],
        ]
      );

    case 'docker-fullstack':
      return buildStudio(
        region,
        35,
        [
          makeBlock('blk-box', 'container', 'saas-app-box', region, {
            subtitle: 'Full-Stack App · Docker Box',
            dockerConfig: {
              blueprint: 'full-stack',
              runtime: 'node',
              sizeTier: 'starter',
              port: 3000,
              autoPause: true,
              exposePublicUrl: true,
            },
          }),
          makeBlock('blk-db', 'database', 'saas-postgres', region),
          makeBlock('blk-s3', 'storage', 'customer-files', region),
          makeBlock('blk-auth', 'cognito', 'saas-users', region),
        ],
        [
          ['blk-box', 'blk-db'],
          ['blk-box', 'blk-s3'],
          ['blk-box', 'blk-auth'],
        ]
      );

    case 'docker-worker':
      return buildStudio(
        region,
        20,
        [
          makeBlock('blk-box', 'container', 'sync-worker-box', region, {
            subtitle: 'Background Worker · Private Box',
            dockerConfig: {
              blueprint: 'worker',
              runtime: 'node',
              sizeTier: 'starter',
              port: 3000,
              autoPause: true,
              exposePublicUrl: false,
            },
          }),
          makeBlock('blk-ddb', 'dynamodb', 'jobs-table', region),
          makeBlock('blk-s3', 'storage', 'exports-vault', region),
        ],
        [
          ['blk-box', 'blk-ddb'],
          ['blk-box', 'blk-s3'],
        ]
      );

    case 'docker-github':
      return buildStudio(
        region,
        25,
        [
          makeBlock('blk-box', 'container', 'github-app-box', region, {
            subtitle: 'Launch from GitHub · Docker Box',
            repo: 'https://github.com/myclearcloud/starter-app-box',
            dockerConfig: {
              blueprint: 'github',
              runtime: 'node',
              sizeTier: 'starter',
              port: 3000,
              githubUrl: 'https://github.com/myclearcloud/starter-app-box',
              detectedStack: 'Node.js + Express',
              autoPause: true,
              exposePublicUrl: true,
            },
          }),
          makeBlock('blk-s3', 'storage', 'repo-media', region),
        ],
        [['blk-box', 'blk-s3']]
      );

    case 'ai-rag':
      return getAiRagTemplate(region);

    case 'online-store':
      return buildStudio(
        region,
        35,
        [
          makeBlock('blk-web', 'website', 'shop-storefront', region, { subtitle: 'Public Storefront' }),
          makeBlock('blk-api', 'api', 'checkout-api', region, { subtitle: 'Cart & Orders API' }),
          makeBlock('blk-db', 'database', 'orders-postgres', region, { subtitle: 'Orders & Inventory' }),
          makeBlock('blk-s3', 'storage', 'product-photos', region, { subtitle: 'Photos & Receipts' }),
        ],
        [
          ['blk-web', 'blk-api'],
          ['blk-api', 'blk-db'],
          ['blk-api', 'blk-s3'],
        ]
      );

    case 'booking-app':
      return buildStudio(
        region,
        20,
        [
          makeBlock('blk-web', 'website', 'booking-portal', region, { subtitle: 'Client Booking Site' }),
          makeBlock('blk-api', 'api', 'slots-api', region, { subtitle: 'Appointments API' }),
          makeBlock('blk-ddb', 'dynamodb', 'appointments', region, { subtitle: 'Fast Schedule Table' }),
          makeBlock('blk-fn', 'function', 'sms-reminders', region, { subtitle: '24h Reminder Task' }),
        ],
        [
          ['blk-web', 'blk-api'],
          ['blk-api', 'blk-ddb'],
          ['blk-api', 'blk-fn'],
        ]
      );

    case 'creator-blog':
      return buildStudio(
        region,
        15,
        [
          makeBlock('blk-web', 'website', 'creator-site', region, { subtitle: 'Portfolio & Blog' }),
          makeBlock('blk-s3', 'storage', 'digital-downloads', region, { subtitle: 'Private Media Files' }),
          makeBlock('blk-fn', 'function', 'contact-handler', region, { subtitle: 'Contact Form Task' }),
        ],
        [
          ['blk-web', 'blk-s3'],
          ['blk-web', 'blk-fn'],
        ]
      );

    case 'restaurant-orders':
      return buildStudio(
        region,
        20,
        [
          makeBlock('blk-web', 'website', 'menu-site', region, { subtitle: 'Online Menu' }),
          makeBlock('blk-api', 'api', 'order-api', region, { subtitle: 'Live Orders Server' }),
          makeBlock('blk-ddb', 'dynamodb', 'kitchen-queue', region, { subtitle: 'Live Order Queue' }),
          makeBlock('blk-s3', 'storage', 'menu-photos', region, { subtitle: 'Dish Photos Vault' }),
        ],
        [
          ['blk-web', 'blk-api'],
          ['blk-api', 'blk-ddb'],
          ['blk-api', 'blk-s3'],
        ]
      );

    case 'blank':
      return buildStudio(region, 25, [], []);

    case 'fullstack':
    default:
      return getFullStackTemplate(region);
  }
}

export function generateTerraformHcl(
  blocks: CanvasBlock[],
  wires: CanvasWire[],
  region: AwsRegion
): string {
  const lines: string[] = [
    '# Generated by MyClearCloud — Zero Lock-In Terraform Blueprint',
    'terraform {',
    '  required_version = ">= 1.6.0"',
    '  required_providers {',
    '    aws = {',
    '      source  = "hashicorp/aws"',
    '      version = "~> 5.70"',
    '    }',
    '  }',
    '}',
    '',
    'provider "aws" {',
    `  region = "${region}"`,
    '}',
    '',
  ];

  blocks.forEach((b) => {
    const tfName = slugify(b.name).replace(/-/g, '_');
    const slug = slugify(b.name);
    if (b.kind === 'storage') {
      lines.push(
        `resource "aws_s3_bucket" "${tfName}" {`,
        `  bucket = "${slug}-bucket"`,
        '}',
        '',
        `resource "aws_s3_bucket_public_access_block" "${tfName}_lock" {`,
        `  bucket                  = aws_s3_bucket.${tfName}.id`,
        `  block_public_acls       = ${!b.publicAccess}`,
        `  block_public_policy     = ${!b.publicAccess}`,
        `  ignore_public_acls      = ${!b.publicAccess}`,
        `  restrict_public_buckets = ${!b.publicAccess}`,
        '}',
        ''
      );
    } else if (b.kind === 'dynamodb') {
      lines.push(
        `resource "aws_dynamodb_table" "${tfName}" {`,
        `  name         = "${slug}"`,
        '  billing_mode = "PAY_PER_REQUEST"',
        '  hash_key     = "pk"',
        '  attribute {',
        '    name = "pk"',
        '    type = "S"',
        '  }',
        '}',
        ''
      );
    } else if (b.kind === 'container' || b.kind === 'api') {
      lines.push(
        `resource "aws_ecr_repository" "${tfName}" {`,
        `  name                 = "${slug}"`,
        '  image_tag_mutability = "MUTABLE"',
        '  image_scanning_configuration {',
        '    scan_on_push = true',
        '  }',
        '}',
        ''
      );
    } else if (b.kind === 'cognito') {
      lines.push(
        `resource "aws_cognito_user_pool" "${tfName}" {`,
        `  name = "${slug}"`,
        '}',
        ''
      );
    } else {
      lines.push(`# Part: ${b.name} (${b.awsBacking}) in ${b.region}`, '');
    }
  });

  if (wires.length > 0) {
    lines.push('# Scoped IAM Connections');
    wires.forEach((w) => {
      const src = blocks.find((b) => b.id === w.sourceId);
      const tgt = blocks.find((b) => b.id === w.targetId);
      if (src && tgt) {
        lines.push(
          `# ${src.name} -> ${tgt.name} | env: ${w.envKey} | IAM: ${getWireIamAction(w.envKey, w.iamAction)}`
        );
      }
    });
  }

  return lines.join('\n');
}
