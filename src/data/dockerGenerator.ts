import {
  AwsRegion,
  BlockKind,
  CanvasBlock,
  CanvasWire,
  DockerBlueprint,
  DockerBoxConfig,
  DockerRuntime,
  DockerSizeTier,
} from '../types/canvas';
import { BlockSecurityInfo, slugify } from './canvasTemplates';

export const PLAIN_KIND_COPY: Record<BlockKind, { friendlyName: string; roleNote: string }> = {
  container: {
    friendlyName: 'App Box (Docker)',
    roleNote: 'Runs any web app, API, or GitHub project cleanly',
  },
  website: {
    friendlyName: 'Website',
    roleNote: 'Public pages visitors open in their browser',
  },
  api: {
    friendlyName: 'App Server',
    roleNote: 'Handles forms, orders, and backend logic',
  },
  storage: {
    friendlyName: 'File Vault (S3)',
    roleNote: 'Stores photos, PDFs, and uploads privately',
  },
  database: {
    friendlyName: 'Database (SQL)',
    roleNote: 'Saves users, orders, and structured data',
  },
  function: {
    friendlyName: 'Background Task',
    roleNote: 'Runs emails, alerts, and small automations',
  },
  bedrock: {
    friendlyName: 'Private AI Model',
    roleNote: 'Answers questions with privacy guardrails ON',
  },
  knowledgebase: {
    friendlyName: 'Docs Search (RAG)',
    roleNote: 'Lets AI answer from your PDFs and guides',
  },
  cognito: {
    friendlyName: 'User Sign-In',
    roleNote: 'Handles email and Google login safely',
  },
  dynamodb: {
    friendlyName: 'Fast Table',
    roleNote: 'Stores chats, bookings, and instant lists',
  },
};

export interface DockerBlueprintOption {
  id: DockerBlueprint;
  label: string;
  techLabel: string;
  plainDescription: string;
  defaultRuntime: DockerRuntime;
  defaultPort: number;
  exposePublicUrl: boolean;
}

export const DOCKER_BLUEPRINT_OPTIONS: DockerBlueprintOption[] = [
  {
    id: 'web-app',
    label: 'Web App / API',
    techLabel: 'Node.js 22 · Port 3000 · Public HTTPS',
    plainDescription: 'Website or backend with a ready-to-share HTTPS link',
    defaultRuntime: 'node',
    defaultPort: 3000,
    exposePublicUrl: true,
  },
  {
    id: 'ai-bot',
    label: 'AI Chat / Python',
    techLabel: 'Python 3.12 · Port 8000 · FastAPI / Uvicorn',
    plainDescription: 'AI assistant, chatbot, or Python API server',
    defaultRuntime: 'python',
    defaultPort: 8000,
    exposePublicUrl: true,
  },
  {
    id: 'full-stack',
    label: 'Full-Stack SaaS',
    techLabel: 'Node.js 22 · Port 3000 · DB + S3 + Auth',
    plainDescription: 'Complete web app connected to database, files, and login',
    defaultRuntime: 'node',
    defaultPort: 3000,
    exposePublicUrl: true,
  },
  {
    id: 'worker',
    label: 'Private Worker',
    techLabel: 'Node.js 22 · Internal VPC · No Public Ingress',
    plainDescription: 'Quiet background job runner with no public internet link',
    defaultRuntime: 'node',
    defaultPort: 3000,
    exposePublicUrl: false,
  },
  {
    id: 'github',
    label: 'From GitHub',
    techLabel: 'Auto-Detect Stack · Custom Repo Dockerfile',
    plainDescription: 'Paste any public GitHub link and pack it automatically',
    defaultRuntime: 'node',
    defaultPort: 3000,
    exposePublicUrl: true,
  },
];

export interface DockerRuntimeOption {
  id: DockerRuntime;
  plainLabel: string;
  techLabel: string;
  defaultPort: number;
}

export const DOCKER_RUNTIME_OPTIONS: DockerRuntimeOption[] = [
  { id: 'node', plainLabel: 'JavaScript / Node', techLabel: 'Node.js 22', defaultPort: 3000 },
  { id: 'python', plainLabel: 'Python / AI', techLabel: 'Python 3.12', defaultPort: 8000 },
  { id: 'static', plainLabel: 'Static HTML/Site', techLabel: 'Nginx Alpine', defaultPort: 8080 },
  {
    id: 'custom-dockerfile',
    plainLabel: 'Use Repo Dockerfile',
    techLabel: 'Custom Dockerfile',
    defaultPort: 3000,
  },
];

export interface DockerSizeOption {
  id: DockerSizeTier;
  label: string;
  monthlyEstimate: number;
  plainNote: string;
  techSpec: string;
}

export const DOCKER_SIZE_OPTIONS: DockerSizeOption[] = [
  {
    id: 'starter',
    label: 'Starter',
    monthlyEstimate: 7,
    plainNote: 'Great for launches & small sites',
    techSpec: '0.25 vCPU · 0.5 GB RAM',
  },
  {
    id: 'growth',
    label: 'Growth',
    monthlyEstimate: 18,
    plainNote: 'Smooth for daily customers & AI',
    techSpec: '0.5 vCPU · 1 GB RAM',
  },
  {
    id: 'scale',
    label: 'Scale',
    monthlyEstimate: 36,
    plainNote: 'High traffic & heavy jobs',
    techSpec: '1 vCPU · 2 GB RAM',
  },
];

export function getEffectiveDockerConfig(block: CanvasBlock): DockerBoxConfig {
  const existing = block.dockerConfig;
  if (existing) {
    return {
      blueprint: existing.blueprint ?? 'web-app',
      runtime: existing.runtime ?? 'node',
      sizeTier: existing.sizeTier ?? 'starter',
      port: existing.port ?? 3000,
      githubUrl: existing.githubUrl ?? block.repo,
      detectedStack: existing.detectedStack,
      autoPause: existing.autoPause ?? true,
      exposePublicUrl: existing.exposePublicUrl ?? true,
      awsServiceArn: existing.awsServiceArn,
      ecrRepoUri: existing.ecrRepoUri,
      liveAwsDeployed: existing.liveAwsDeployed,
    };
  }
  return {
    blueprint: block.repo ? 'github' : 'web-app',
    runtime: 'node',
    sizeTier: 'starter',
    port: 3000,
    githubUrl: block.repo,
    autoPause: true,
    exposePublicUrl: true,
  };
}

export function getPlainSecurityCopy(
  block: CanvasBlock,
  raw: BlockSecurityInfo
): BlockSecurityInfo {
  if (raw.riskLevel === 'warn') {
    if (block.kind === 'storage') {
      return {
        exposure: 'Public files open',
        detail: 'Anyone with a link can view files here — turn Private Lock ON unless needed.',
        riskLevel: 'warn',
      };
    }
    if (block.kind === 'bedrock') {
      return {
        exposure: 'AI privacy filter off',
        detail: 'Turn Guardrails ON so private customer info is automatically protected.',
        riskLevel: 'warn',
      };
    }
    return raw;
  }

  switch (block.kind) {
    case 'storage':
      return {
        exposure: 'Private & locked',
        detail: 'Only your app can read or upload files here.',
        riskLevel: 'safe',
      };
    case 'database':
      return {
        exposure: 'Private database',
        detail: 'Hidden from the public internet and encrypted.',
        riskLevel: 'safe',
      };
    case 'dynamodb':
      return {
        exposure: 'Private fast table',
        detail: 'Encrypted and reachable only by wired parts.',
        riskLevel: 'safe',
      };
    case 'bedrock':
      return {
        exposure: 'Private AI protected',
        detail: 'Your prompts stay private with safety filters ON.',
        riskLevel: 'safe',
      };
    case 'container':
      return block.dockerConfig?.exposePublicUrl === false
        ? {
            exposure: 'Private worker',
            detail: 'Runs quietly behind the scenes with no public link.',
            riskLevel: 'safe',
          }
        : {
            exposure: 'Secure HTTPS link',
            detail: 'Automatic SSL padlock with isolated permissions.',
            riskLevel: 'safe',
          };
    case 'website':
    case 'api':
      return {
        exposure: 'Secure HTTPS link',
        detail: 'Encrypted HTTPS padlock is turned on automatically.',
        riskLevel: 'safe',
      };
    default:
      return raw;
  }
}

export function getPlainWireLabel(envKey: string): string {
  const key = envKey.toUpperCase();
  if (key.includes('BUCKET') || key.includes('S3')) return 'Saves files (S3)';
  if (key.includes('DYNAMODB') || key.includes('TABLE')) return 'Fast table (DynamoDB)';
  if (key.includes('DATABASE') || key.includes('POSTGRES')) return 'Saves data (SQL)';
  if (key.includes('BEDROCK') || key.includes('MODEL')) return 'Calls AI model';
  if (key.includes('KNOWLEDGE') || key.includes('RAG')) return 'Searches PDFs';
  if (key.includes('COGNITO') || key.includes('AUTH')) return 'Checks sign-in';
  if (key.includes('LAMBDA') || key.includes('WORKER')) return 'Runs task';
  if (key.includes('API')) return 'Calls app server';
  return 'Auto-connected';
}

export function getPlainWireSummary(envKey: string, fallbackSummary: string): string {
  const key = envKey.toUpperCase();
  if (key.includes('BUCKET') || key.includes('S3')) {
    return 'Automatically lets this app save and read files in your private vault with zero passwords.';
  }
  if (key.includes('DYNAMODB') || key.includes('TABLE')) {
    return 'Automatically connects this app to your fast DynamoDB table with scoped permissions.';
  }
  if (key.includes('DATABASE') || key.includes('POSTGRES')) {
    return 'Automatically connects this app to your encrypted PostgreSQL database over a private link.';
  }
  if (key.includes('BEDROCK') || key.includes('MODEL')) {
    return 'Automatically lets this app ask your private AI model questions with safety guardrails active.';
  }
  if (key.includes('KNOWLEDGE') || key.includes('RAG')) {
    return 'Automatically lets this app search your uploaded PDFs and company docs for grounded answers.';
  }
  if (key.includes('COGNITO') || key.includes('AUTH')) {
    return 'Automatically verifies signed-in users so each customer only sees their own data.';
  }
  return fallbackSummary;
}

export function generateDockerfile(block: CanvasBlock): string {
  const cfg = getEffectiveDockerConfig(block);
  const port = cfg.port || 3000;

  if (cfg.runtime === 'python') {
    return [
      '# Generated by MyClearCloud — Production Python App Box',
      'FROM python:3.12-slim',
      'WORKDIR /app',
      '',
      'COPY requirements.txt ./',
      'RUN pip install --no-cache-dir -r requirements.txt',
      '',
      'COPY . .',
      'RUN useradd -m appuser && chown -R appuser:appuser /app',
      'USER appuser',
      '',
      `ENV PORT=${port}`,
      `EXPOSE ${port}`,
      `CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "${port}"]`,
    ].join('\n');
  }

  if (cfg.runtime === 'static') {
    return [
      '# Generated by MyClearCloud — Lightweight Static Website Box',
      'FROM nginx:1.27-alpine',
      'COPY dist/ /usr/share/nginx/html/',
      `RUN sed -i 's/listen       80;/listen       ${port};/' /etc/nginx/conf.d/default.conf`,
      `EXPOSE ${port}`,
      'CMD ["nginx", "-g", "daemon off;"]',
    ].join('\n');
  }

  if (cfg.runtime === 'custom-dockerfile') {
    return [
      '# MyClearCloud uses the Dockerfile inside your GitHub repository root.',
      `# Expected container port: ${port}`,
      '# Ensure your app binds to 0.0.0.0:$PORT and runs as a non-root user.',
    ].join('\n');
  }

  return [
    '# Generated by MyClearCloud — Production Node.js App Box',
    'FROM node:22-alpine AS builder',
    'WORKDIR /app',
    'COPY package*.json ./',
    'RUN npm ci',
    'COPY . .',
    'RUN npm run build --if-present',
    '',
    'FROM node:22-alpine AS runner',
    'WORKDIR /app',
    'ENV NODE_ENV=production',
    `ENV PORT=${port}`,
    'COPY --from=builder /app/package*.json ./',
    'RUN npm ci --omit=dev',
    'COPY --from=builder /app .',
    'USER node',
    `EXPOSE ${port}`,
    'CMD ["npm", "start"]',
  ].join('\n');
}

export function generateDockerIgnore(): string {
  return [
    'node_modules',
    '.git',
    '.env',
    '.env.*',
    'dist',
    'build',
    '*.log',
    '.DS_Store',
  ].join('\n');
}

export function generateDockerCompose(blocks: CanvasBlock[], wires: CanvasWire[]): string {
  const appBlocks = blocks.filter((b) => b.kind === 'container' || b.kind === 'api');
  const hasPostgres = blocks.some((b) => b.kind === 'database');
  const lines: string[] = [
    '# Generated by MyClearCloud — Local & Portable Docker Compose',
    'services:',
  ];

  const targets =
    appBlocks.length > 0
      ? appBlocks
      : [
          {
            id: 'default',
            kind: 'container' as const,
            name: 'my-app-box',
            subtitle: 'App Box',
            awsBacking: 'Docker',
            region: 'us-east-1' as const,
            x: 0,
            y: 0,
            status: 'Live' as const,
            monthlyEstimate: 7,
            endpoint: '',
            version: 'v1.0',
            envVars: [],
            logs: [],
          },
        ];

  targets.forEach((b, idx) => {
    const svcName = slugify(b.name);
    const cfg = getEffectiveDockerConfig(b);
    const port = cfg.port || 3000;
    const hostPort = port + idx;
    const outgoing = wires.filter((w) => w.sourceId === b.id);

    lines.push(`  ${svcName}:`);
    lines.push('    build: .');
    if (cfg.exposePublicUrl) {
      lines.push('    ports:');
      lines.push(`      - "${hostPort}:${port}"`);
    }
    lines.push('    environment:');
    lines.push('      - NODE_ENV=production');
    lines.push(`      - PORT=${port}`);
    outgoing.forEach((w) => {
      const target = blocks.find((t) => t.id === w.targetId);
      if (target) {
        lines.push(`      - ${w.envKey}=${target.endpoint}`);
      }
    });
    if (hasPostgres) {
      lines.push('    depends_on:');
      lines.push('      - postgres');
    }
    lines.push('    restart: unless-stopped');
  });

  if (hasPostgres) {
    lines.push('  postgres:');
    lines.push('    image: postgres:16-alpine');
    lines.push('    environment:');
    lines.push('      POSTGRES_DB: appdb');
    lines.push('      POSTGRES_USER: app');
    lines.push('      POSTGRES_PASSWORD: change-me-locally');
    lines.push('    ports:');
    lines.push('      - "5432:5432"');
    lines.push('    volumes:');
    lines.push('      - pgdata:/var/lib/postgresql/data');
    lines.push('');
    lines.push('volumes:');
    lines.push('  pgdata:');
  }

  return lines.join('\n');
}

export function generateAwsDockerDeployScript(blocks: CanvasBlock[], region: AwsRegion): string {
  const primary = blocks.find((b) => b.kind === 'container') ?? blocks.find((b) => b.kind === 'api');
  const slug = slugify(primary?.name ?? 'my-app-box');
  const cfg = primary ? getEffectiveDockerConfig(primary) : null;
  const port = cfg?.port ?? 3000;

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '# Generated by MyClearCloud — Deploy Docker App Box to AWS ECR + ECS Express Mode',
    `AWS_REGION="${region}"`,
    `REPO_NAME="${slug}"`,
    'ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"',
    'ECR_URI="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${REPO_NAME}:latest"',
    '',
    'echo "1/3 Ensuring private ECR repository exists..."',
    'aws ecr describe-repositories --repository-names "${REPO_NAME}" --region "${AWS_REGION}" >/dev/null 2>&1 || \\',
    '  aws ecr create-repository --repository-name "${REPO_NAME}" --region "${AWS_REGION}" >/dev/null',
    '',
    'echo "2/3 Logging into Amazon ECR and pushing linux/amd64 image..."',
    'aws ecr get-login-password --region "${AWS_REGION}" | docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com"',
    'docker build --platform linux/amd64 -t "${ECR_URI}" .',
    'docker push "${ECR_URI}"',
    '',
    'echo "3/3 Image pushed! Ready for Amazon ECS Express Mode:"',
    `echo "    Image URI: \${ECR_URI} (Container Port: ${port})"`,
  ].join('\n');
}

export function generateCompleteAppPackScript(
  blocks: CanvasBlock[],
  wires: CanvasWire[],
  region: AwsRegion
): string {
  const primary = blocks.find((b) => b.kind === 'container') ?? blocks.find((b) => b.kind === 'api') ?? blocks[0];
  const dockerfile = primary
    ? generateDockerfile(primary)
    : generateDockerfile({
        id: 'default',
        kind: 'container',
        name: 'my-app-box',
        subtitle: 'App Box',
        awsBacking: 'Docker',
        region,
        x: 0,
        y: 0,
        status: 'Live',
        monthlyEstimate: 7,
        endpoint: '',
        version: 'v1.0',
        envVars: [],
        logs: [],
      });
  const compose = generateDockerCompose(blocks, wires);
  const dockerIgnore = generateDockerIgnore();
  const deployScript = generateAwsDockerDeployScript(blocks, region);

  return [
    '#!/usr/bin/env bash',
    'set -euo pipefail',
    '# MyClearCloud 1-File App Box Setup Pack',
    '# Run: bash setup-app-box.sh',
    '',
    "cat <<'EOF' > Dockerfile",
    dockerfile,
    'EOF',
    '',
    "cat <<'EOF' > .dockerignore",
    dockerIgnore,
    'EOF',
    '',
    "cat <<'EOF' > docker-compose.yml",
    compose,
    'EOF',
    '',
    "cat <<'EOF' > deploy-to-aws.sh",
    deployScript,
    'EOF',
    'chmod +x deploy-to-aws.sh',
    '',
    'echo "Unpacked Dockerfile, .dockerignore, docker-compose.yml, and deploy-to-aws.sh!"',
    'echo "Run locally: docker compose up --build"',
    'echo "Push to AWS: ./deploy-to-aws.sh"',
  ].join('\n');
}
