import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ActivityEvent,
  AwsRegion,
  ComputeTier,
  ContainerService,
  CostOverview,
  IdleResource,
  S3Bucket,
  S3ObjectItem,
  ServiceEnvVar,
  StaticSite,
} from '../src/types.ts';

export interface WorkspaceState {
  defaultRegion: AwsRegion;
  sites: StaticSite[];
  services: ContainerService[];
  buckets: S3Bucket[];
  budgetCapUsd: number;
  alertThresholds: { pct: number; enabled: boolean }[];
  idleResources: IdleResource[];
  activities: ActivityEvent[];
}

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const USERS_ROOT = path.join(DATA_ROOT, 'users');
const VALID_TENANT_ID = /^[a-zA-Z0-9_-]{1,128}$/;

export function isValidTenantId(uid: string): boolean {
  return typeof uid === 'string' && VALID_TENANT_ID.test(uid);
}

const VALID_REGIONS = new Set<AwsRegion>([
  'us-east-1',
  'us-west-2',
  'eu-west-1',
  'eu-central-1',
  'ap-south-1',
  'ap-southeast-1',
]);

export const TIER_MONTHLY_USD: Record<ComputeTier, number> = {
  starter: 7.5,
  standard: 24.0,
  scale: 52.0,
};

export function isValidRegion(value: unknown): value is AwsRegion {
  return typeof value === 'string' && VALID_REGIONS.has(value as AwsRegion);
}

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 48);
}

export function isValidBucketOrSlug(name: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(name);
}

export function sanitizeObjectKey(rawKey: string): string | null {
  const normalized = rawKey.replace(/\\/g, '/').replace(/^\/+/, '').trim();
  if (!normalized || normalized.length > 512) return null;
  if (normalized.includes('\0')) return null;
  const parts = normalized.split('/');
  for (const part of parts) {
    if (part === '..' || part === '.') return null;
  }
  return normalized;
}

export function validateSafeHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function resolveConfinedPath(baseDir: string, ...segments: string[]): string | null {
  const resolvedBase = path.resolve(baseDir);
  const candidate = path.resolve(resolvedBase, ...segments);
  if (candidate === resolvedBase || candidate.startsWith(resolvedBase + path.sep)) {
    return candidate;
  }
  return null;
}

export function guessContentType(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  const map: Record<string, string> = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.pdf': 'application/pdf',
    '.xml': 'application/xml',
  };
  return map[ext] || 'application/octet-stream';
}

export function buildTemplateHtml(
  templateId: 'saas-landing' | 'docs-portal' | 'portfolio',
  siteName: string,
  slug: string
): string {
  const safeName = siteName.replace(/[<>&"']/g, (ch) => {
    const entities: Record<string, string> = {
      '<': '&lt;',
      '>': '&gt;',
      '&': '&amp;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[ch] || ch;
  });

  if (templateId === 'docs-portal') {
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeName} — Documentation</title>
  <style>
    body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#111827;line-height:1.6}
    .shell{max-width:860px;margin:0 auto;padding:48px 24px}
    .kicker{font-size:12px;color:#2563eb;font-weight:600;letter-spacing:0.04em}
    h1{font-size:36px;margin:8px 0 16px;letter-spacing:-0.02em}
    .lead{color:#4b5563;font-size:17px;max-width:60ch}
    pre{background:#0f172a;color:#e2e8f0;padding:18px;border-radius:8px;overflow:auto;font-size:13px;margin:28px 0}
    .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:16px;margin-top:32px}
    .card{background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:20px}
    .card h3{margin:0 0 8px;font-size:16px}
    .card p{margin:0;color:#6b7280;font-size:14px}
  </style>
</head>
<body>
  <main class="shell">
    <div class="kicker">${slug}.clouddock.aws</div>
    <h1>${safeName}</h1>
    <p class="lead">Static documentation portal deployed in one click to Amazon S3 + CloudFront with automatic TLS and instant cache invalidation.</p>
    <pre><code>curl -X GET https://api.example.com/v1/health
# HTTP/2 200 OK · {"status":"healthy","region":"us-east-1"}</code></pre>
    <div class="grid">
      <div class="card"><h3>Quickstart</h3><p>Install the SDK and authenticate your first request in under two minutes.</p></div>
      <div class="card"><h3>REST Reference</h3><p>Explore typed endpoints, webhook payloads, and idempotency keys.</p></div>
      <div class="card"><h3>Production Checklist</h3><p>Rate limits, caching headers, and regional failover recommendations.</p></div>
    </div>
  </main>
</body>
</html>`;
  }

  if (templateId === 'portfolio') {
    return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeName}</title>
  <style>
    body{margin:0;font-family:Georgia,serif;background:#ffffff;color:#111111;line-height:1.6}
    .wrap{max-width:740px;margin:0 auto;padding:72px 24px}
    h1{font-size:42px;font-weight:500;margin:0 0 16px;letter-spacing:-0.02em}
    p{font-family:system-ui,sans-serif;color:#52525b;font-size:16px}
    .list{margin-top:44px;border-top:1px solid #e4e4e7}
    .row{display:flex;justify-content:space-between;padding:18px 0;border-bottom:1px solid #e4e4e7;font-family:system-ui,sans-serif}
    .row span:last-child{color:#71717a;font-size:14px}
  </style>
</head>
<body>
  <main class="wrap">
    <h1>${safeName}</h1>
    <p>Independent studio crafting focused developer tools, distributed web applications, and resilient cloud interfaces.</p>
    <section class="list">
      <div class="row"><strong>Zero-Config Cloud Control Plane</strong><span>2026 · AWS S3 &amp; CloudFront</span></div>
      <div class="row"><strong>Real-Time Billing Guardrails</strong><span>2026 · Cost Explorer</span></div>
      <div class="row"><strong>Edge Static Asset Pipeline</strong><span>2025 · Global CDN</span></div>
    </section>
  </main>
</body>
</html>`;
  }

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${safeName}</title>
  <style>
    body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#ffffff;color:#09090b}
    .nav{max-width:960px;margin:0 auto;padding:24px;display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #f4f4f5}
    .hero{max-width:960px;margin:0 auto;padding:72px 24px}
    h1{font-size:44px;line-height:1.1;letter-spacing:-0.03em;margin:0 0 20px;max-width:16ch}
    p{font-size:18px;color:#52525b;max-width:52ch;line-height:1.6}
    .cta{display:inline-block;margin-top:24px;background:#2563eb;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:500;font-size:14px}
    .meta{margin-top:48px;padding-top:24px;border-top:1px solid #e4e4e7;font-size:13px;color:#71717a}
  </style>
</head>
<body>
  <header class="nav"><strong>${safeName}</strong><span style="font-size:13px;color:#71717a">Served via S3 + CloudFront</span></header>
  <main class="hero">
    <h1>Ship faster without fighting cloud consoles.</h1>
    <p>This static site was deployed through CloudDock with automated S3 origin policies, CloudFront edge caching, and managed HTTPS certificates.</p>
    <a class="cta" href="#top">Explore Live Preview</a>
    <div class="meta">Site slug: ${slug} · Edge cached · Zero configuration</div>
  </main>
</body>
</html>`;
}

function createInitialState(): WorkspaceState {
  return {
    defaultRegion: 'us-east-1',
    budgetCapUsd: 25,
    alertThresholds: [
      { pct: 50, enabled: true },
      { pct: 80, enabled: true },
      { pct: 100, enabled: true },
    ],
    sites: [],
    services: [],
    buckets: [],
    idleResources: [],
    activities: [],
  };
}

export function buildGuestPracticeCostOverview(): CostOverview {
  const now = new Date();
  const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  return {
    source: 'local',
    monthLabel,
    mtdSpendUsd: 0,
    forecastedSpendUsd: 0,
    budgetCapUsd: 25,
    dailyAverageUsd: 0,
    alertThresholds: [
      { pct: 50, enabled: true },
      { pct: 80, enabled: true },
      { pct: 100, enabled: true },
    ],
    dailySeries: [],
    serviceBreakdown: [],
    idleResources: [],
  };
}

export class WorkspaceStore {
  private readonly tenantRoot: string;
  private readonly stateFile: string;
  private readonly s3Root: string;
  private readonly sitesRoot: string;
  private state: WorkspaceState;

  constructor(tenantId: string) {
    if (!isValidTenantId(tenantId)) {
      throw new Error('Invalid workspace tenant identifier.');
    }
    const confinedRoot = resolveConfinedPath(USERS_ROOT, tenantId);
    if (!confinedRoot) {
      throw new Error('Could not confine workspace tenant directory.');
    }
    this.tenantRoot = confinedRoot;
    this.stateFile = path.join(confinedRoot, 'workspace.json');
    this.s3Root = path.join(confinedRoot, 's3');
    this.sitesRoot = path.join(confinedRoot, 'sites');

    this.ensureDirs();
    if (fs.existsSync(this.stateFile)) {
      try {
        const raw = fs.readFileSync(this.stateFile, 'utf-8');
        this.state = JSON.parse(raw) as WorkspaceState;
      } catch {
        this.state = createInitialState();
      }
    } else {
      this.state = createInitialState();
    }
    this.recomputeBucketStats();
    this.save();
  }

  private ensureDirs(): void {
    fs.mkdirSync(this.tenantRoot, { recursive: true });
    fs.mkdirSync(this.s3Root, { recursive: true });
    fs.mkdirSync(this.sitesRoot, { recursive: true });
  }

  private save(): void {
    this.ensureDirs();
    fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2), 'utf-8');
  }

  public getState(): WorkspaceState {
    this.recomputeBucketStats();
    return this.state;
  }

  public setDefaultRegion(region: AwsRegion): void {
    this.state.defaultRegion = region;
    this.save();
  }

  public addActivity(
    category: ActivityEvent['category'],
    action: string,
    target: string,
    detail: string,
    region: AwsRegion
  ): void {
    this.state.activities.unshift({
      id: `act_${crypto.randomBytes(6).toString('hex')}`,
      timestamp: new Date().toISOString(),
      category,
      action,
      target,
      detail,
      region,
    });
    this.state.activities = this.state.activities.slice(0, 30);
    this.save();
  }

  // ---- Static Sites ----
  public createSite(input: {
    name: string;
    slug: string;
    region: AwsRegion;
    sourceType: 'upload' | 'template' | 'git';
    sourceLabel: string;
    repoUrl?: string;
    customDomain?: string;
    autoHttps: boolean;
    files: { path: string; contentBase64: string }[];
  }): StaticSite {
    const siteDir = resolveConfinedPath(this.sitesRoot, input.slug);
    if (!siteDir) throw new Error('Invalid site slug');
    fs.mkdirSync(siteDir, { recursive: true });

    let totalSize = 0;
    const writtenFiles: string[] = [];

    for (const file of input.files) {
      const safeKey = sanitizeObjectKey(file.path);
      if (!safeKey) continue;
      const filePath = resolveConfinedPath(siteDir, safeKey);
      if (!filePath) continue;
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      const buf = Buffer.from(file.contentBase64, 'base64');
      fs.writeFileSync(filePath, buf);
      totalSize += buf.length;
      writtenFiles.push(safeKey);
    }

    if (writtenFiles.length === 0) {
      const html = buildTemplateHtml('saas-landing', input.name, input.slug);
      fs.writeFileSync(path.join(siteDir, 'index.html'), html, 'utf-8');
      totalSize = Buffer.byteLength(html, 'utf-8');
      writtenFiles.push('index.html');
    }

    const now = new Date().toISOString();
    const distCode = `E${crypto.randomBytes(6).toString('hex').toUpperCase().slice(0, 12)}`;
    const site: StaticSite = {
      id: `site_${crypto.randomBytes(5).toString('hex')}`,
      name: input.name,
      slug: input.slug,
      bucketName: `clouddock-site-${input.slug}`,
      distributionId: distCode,
      customDomain: input.customDomain?.trim() || '',
      region: input.region,
      sourceType: input.sourceType,
      sourceLabel: input.sourceLabel,
      repoUrl: input.repoUrl,
      status: 'live',
      autoHttps: input.autoHttps,
      cdnInvalidatedAt: now,
      createdAt: now,
      updatedAt: now,
      monthlyRequests: 0,
      sizeBytes: totalSize,
      activeRevision: 1,
      revisions: [
        {
          version: 1,
          deployedAt: now,
          note: `Initial one-click deploy (${input.sourceLabel})`,
          sizeBytes: totalSize,
          fileCount: writtenFiles.length,
        },
      ],
      files: writtenFiles,
    };

    this.state.sites.unshift(site);
    this.addActivity(
      'static',
      'Deployed new static site',
      site.name,
      `Provisioned S3 bucket ${site.bucketName} and CloudFront ${site.distributionId}`,
      site.region
    );
    this.save();
    return site;
  }

  public redeploySite(
    id: string,
    note: string,
    files?: { path: string; contentBase64: string }[]
  ): StaticSite | null {
    const site = this.state.sites.find((s) => s.id === id);
    if (!site) return null;

    let totalSize = site.sizeBytes;
    let fileCount = site.files.length;

    if (files && files.length > 0) {
      const siteDir = resolveConfinedPath(this.sitesRoot, site.slug);
      if (siteDir) {
        fs.mkdirSync(siteDir, { recursive: true });
        totalSize = 0;
        const written: string[] = [];
        for (const f of files) {
          const safeKey = sanitizeObjectKey(f.path);
          if (!safeKey) continue;
          const filePath = resolveConfinedPath(siteDir, safeKey);
          if (!filePath) continue;
          fs.mkdirSync(path.dirname(filePath), { recursive: true });
          const buf = Buffer.from(f.contentBase64, 'base64');
          fs.writeFileSync(filePath, buf);
          totalSize += buf.length;
          written.push(safeKey);
        }
        if (written.length > 0) {
          site.files = written;
          fileCount = written.length;
        }
      }
    }

    const nextVersion = Math.max(0, ...site.revisions.map((r) => r.version)) + 1;
    const now = new Date().toISOString();
    site.activeRevision = nextVersion;
    site.sizeBytes = totalSize;
    site.updatedAt = now;
    site.cdnInvalidatedAt = now;
    site.status = 'live';
    site.revisions.unshift({
      version: nextVersion,
      deployedAt: now,
      note: note.trim() || `Redeployed revision #${nextVersion}`,
      sizeBytes: totalSize,
      fileCount,
    });

    this.addActivity(
      'static',
      `Deployed revision #${nextVersion}`,
      site.name,
      `Synced ${fileCount} file(s) and invalidated CloudFront cache`,
      site.region
    );
    this.save();
    return site;
  }

  public rollbackSite(id: string, version: number): StaticSite | null {
    const site = this.state.sites.find((s) => s.id === id);
    if (!site) return null;
    const targetRev = site.revisions.find((r) => r.version === version);
    if (!targetRev) return null;
    const now = new Date().toISOString();
    site.activeRevision = version;
    site.updatedAt = now;
    site.cdnInvalidatedAt = now;
    this.addActivity(
      'static',
      `Rolled back to revision #${version}`,
      site.name,
      `Restored previous bundle and invalidated CloudFront ${site.distributionId}`,
      site.region
    );
    this.save();
    return site;
  }

  public purgeSiteCache(id: string): StaticSite | null {
    const site = this.state.sites.find((s) => s.id === id);
    if (!site) return null;
    site.cdnInvalidatedAt = new Date().toISOString();
    this.addActivity(
      'static',
      'Purged CDN edge cache',
      site.name,
      `Invalidated /* across CloudFront distribution ${site.distributionId}`,
      site.region
    );
    this.save();
    return site;
  }

  public deleteSite(id: string): boolean {
    const idx = this.state.sites.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    const [removed] = this.state.sites.splice(idx, 1);
    const siteDir = resolveConfinedPath(this.sitesRoot, removed.slug);
    if (siteDir && fs.existsSync(siteDir)) {
      fs.rmSync(siteDir, { recursive: true, force: true });
    }
    this.addActivity(
      'static',
      'Deleted static site',
      removed.name,
      `Removed S3 bucket ${removed.bucketName} and CloudFront distribution`,
      removed.region
    );
    this.save();
    return true;
  }

  public getSiteFilePath(slug: string, reqPath: string): string | null {
    if (!isValidBucketOrSlug(slug)) return null;
    const siteDir = resolveConfinedPath(this.sitesRoot, slug);
    if (!siteDir || !fs.existsSync(siteDir)) return null;
    const cleaned = reqPath.replace(/^\/+/, '') || 'index.html';
    const safeKey = sanitizeObjectKey(cleaned);
    if (!safeKey) return null;
    const candidate = resolveConfinedPath(siteDir, safeKey);
    if (!candidate || !fs.existsSync(candidate) || fs.statSync(candidate).isDirectory()) {
      const fallback = resolveConfinedPath(siteDir, 'index.html');
      if (fallback && fs.existsSync(fallback)) return fallback;
      return null;
    }
    return candidate;
  }

  // ---- Container / API Services ----
  public createService(input: {
    name: string;
    slug: string;
    sourceType: 'image' | 'git';
    sourceUri: string;
    runtime: ContainerService['runtime'];
    port: number;
    region: AwsRegion;
    tier: ComputeTier;
    minInstances: number;
    maxInstances: number;
    scaleToZero: boolean;
    envVars: ServiceEnvVar[];
  }): ContainerService {
    const now = new Date().toISOString();
    const suffix = crypto.randomBytes(4).toString('hex');
    const monthlyEstimateUsd = input.scaleToZero
      ? Number((TIER_MONTHLY_USD[input.tier] * 0.45).toFixed(2))
      : TIER_MONTHLY_USD[input.tier];

    const service: ContainerService = {
      id: `svc_${suffix}`,
      name: input.name,
      slug: input.slug,
      sourceType: input.sourceType,
      sourceUri: input.sourceUri,
      runtime: input.runtime,
      port: input.port,
      region: input.region,
      tier: input.tier,
      monthlyEstimateUsd,
      minInstances: input.scaleToZero ? 0 : input.minInstances,
      maxInstances: input.maxInstances,
      scaleToZero: input.scaleToZero,
      status: 'running',
      endpointUrl: `https://${input.slug}.${input.region}.awsapprunner.com`,
      activeRevision: 1,
      revisions: [
        {
          version: 1,
          deployedAt: now,
          sourceUri: input.sourceUri,
          note: 'Initial zero-config deployment',
        },
      ],
      envVars: input.envVars,
      logs: [
        {
          id: `log_${crypto.randomBytes(4).toString('hex')}`,
          timestamp: now,
          level: 'info',
          message: `Created App Runner service ${input.name} (${input.runtime}, port ${input.port}).`,
        },
        {
          id: `log_${crypto.randomBytes(4).toString('hex')}`,
          timestamp: now,
          level: 'info',
          message: `Attached least-privilege IAM role clouddock-apprunner-${input.slug}-role.`,
        },
        {
          id: `log_${crypto.randomBytes(4).toString('hex')}`,
          timestamp: now,
          level: 'info',
          message: `Container healthy on port ${input.port}. Auto-TLS endpoint live.`,
        },
      ],
      createdAt: now,
      updatedAt: now,
      awsResources: {
        appRunnerArn: `arn:aws:apprunner:${input.region}:000000000000:service/${input.slug}/${suffix}`,
        logGroup: `/aws/apprunner/${input.slug}/service`,
        iamRole: `clouddock-apprunner-${input.slug}-role`,
      },
    };

    this.state.services.unshift(service);
    this.addActivity(
      'service',
      'Deployed API service',
      service.name,
      `Launched ${service.runtime} service on ${service.tier} tier (${service.region})`,
      service.region
    );
    this.save();
    return service;
  }

  public performServiceAction(
    id: string,
    action: 'pause' | 'start' | 'redeploy' | 'rollback',
    options?: { note?: string; version?: number }
  ): ContainerService | null {
    const svc = this.state.services.find((s) => s.id === id);
    if (!svc) return null;
    const now = new Date().toISOString();

    if (action === 'pause') {
      svc.status = 'paused';
      svc.updatedAt = now;
      svc.logs.unshift({
        id: `log_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        level: 'info',
        message: 'Service paused by user. Compute billing suspended while configuration is retained.',
      });
      this.addActivity('service', 'Paused service', svc.name, 'Suspended compute instances', svc.region);
    } else if (action === 'start') {
      svc.status = 'running';
      svc.updatedAt = now;
      svc.logs.unshift({
        id: `log_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        level: 'info',
        message: `Service resumed. Health check passing on port ${svc.port}.`,
      });
      this.addActivity('service', 'Resumed service', svc.name, 'Started compute instances', svc.region);
    } else if (action === 'redeploy') {
      const nextVersion = Math.max(0, ...svc.revisions.map((r) => r.version)) + 1;
      svc.activeRevision = nextVersion;
      svc.status = 'running';
      svc.updatedAt = now;
      svc.revisions.unshift({
        version: nextVersion,
        deployedAt: now,
        sourceUri: svc.sourceUri,
        note: options?.note?.trim() || `Triggered zero-downtime redeploy #${nextVersion}`,
      });
      svc.logs.unshift({
        id: `log_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        level: 'info',
        message: `Deployed revision #${nextVersion}. Traffic shifted cleanly with zero dropped requests.`,
      });
      this.addActivity(
        'service',
        `Rolled out revision #${nextVersion}`,
        svc.name,
        `Updated deployment from ${svc.sourceUri}`,
        svc.region
      );
    } else if (action === 'rollback' && typeof options?.version === 'number') {
      const target = svc.revisions.find((r) => r.version === options.version);
      if (!target) return null;
      svc.activeRevision = target.version;
      svc.status = 'running';
      svc.updatedAt = now;
      svc.logs.unshift({
        id: `log_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        level: 'warn',
        message: `Rolled back active traffic to revision #${target.version} (${target.sourceUri}).`,
      });
      this.addActivity(
        'service',
        `Rolled back to revision #${target.version}`,
        svc.name,
        'Restored previous container revision',
        svc.region
      );
    }

    svc.logs = svc.logs.slice(0, 50);
    this.save();
    return svc;
  }

  public updateServiceEnvVars(id: string, envVars: ServiceEnvVar[]): ContainerService | null {
    const svc = this.state.services.find((s) => s.id === id);
    if (!svc) return null;
    const now = new Date().toISOString();
    svc.envVars = envVars;
    svc.updatedAt = now;
    svc.logs.unshift({
      id: `log_${crypto.randomBytes(4).toString('hex')}`,
      timestamp: now,
      level: 'info',
      message: `Updated ${envVars.length} environment variable(s) and reloaded service configuration.`,
    });
    this.addActivity(
      'service',
      'Updated environment variables',
      svc.name,
      `Applied ${envVars.length} config entries`,
      svc.region
    );
    this.save();
    return svc;
  }

  public deleteService(id: string): boolean {
    const idx = this.state.services.findIndex((s) => s.id === id);
    if (idx === -1) return false;
    const [removed] = this.state.services.splice(idx, 1);
    this.addActivity(
      'service',
      'Deleted API service',
      removed.name,
      `Removed App Runner service and IAM role ${removed.awsResources.iamRole}`,
      removed.region
    );
    this.save();
    return true;
  }

  // ---- Local S3 Bucket & Object Manager ----
  private walkLocalBucket(bucketName: string): S3ObjectItem[] {
    const bucketDir = resolveConfinedPath(this.s3Root, bucketName);
    if (!bucketDir || !fs.existsSync(bucketDir)) return [];

    const items: S3ObjectItem[] = [];
    const walk = (dir: string, relPrefix: string) => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) {
          const children = fs.readdirSync(full);
          if (children.length === 0) {
            items.push({
              key: `${rel}/`,
              sizeBytes: 0,
              lastModified: fs.statSync(full).mtime.toISOString(),
              contentType: 'application/x-directory',
              etag: '-',
              storageClass: 'STANDARD',
              isFolder: true,
            });
          } else {
            walk(full, rel);
          }
        } else if (entry.isFile()) {
          const stat = fs.statSync(full);
          const hash = crypto
            .createHash('md5')
            .update(`${rel}:${stat.size}:${stat.mtimeMs}`)
            .digest('hex')
            .slice(0, 16);
          items.push({
            key: rel,
            sizeBytes: stat.size,
            lastModified: stat.mtime.toISOString(),
            contentType: guessContentType(entry.name),
            etag: `"${hash}"`,
            storageClass: 'STANDARD',
            isFolder: false,
          });
        }
      }
    };
    walk(bucketDir, '');
    return items.sort((a, b) => a.key.localeCompare(b.key));
  }

  private recomputeBucketStats(): void {
    for (const bucket of this.state.buckets) {
      const objects = this.walkLocalBucket(bucket.name);
      const filesOnly = objects.filter((o) => !o.isFolder);
      bucket.objectCount = filesOnly.length;
      bucket.totalSizeBytes = filesOnly.reduce((acc, o) => acc + o.sizeBytes, 0);
    }
  }

  public listLocalBuckets(): S3Bucket[] {
    this.recomputeBucketStats();
    return this.state.buckets;
  }

  public createLocalBucket(
    name: string,
    region: AwsRegion,
    publicAccess: 'private' | 'public-read',
    corsEnabled: boolean
  ): S3Bucket {
    if (this.state.buckets.some((b) => b.name === name)) {
      throw new Error(`Bucket "${name}" already exists`);
    }
    const bucketDir = resolveConfinedPath(this.s3Root, name);
    if (!bucketDir) throw new Error('Invalid bucket name');
    fs.mkdirSync(bucketDir, { recursive: true });

    const bucket: S3Bucket = {
      name,
      region,
      createdAt: new Date().toISOString(),
      publicAccess,
      corsEnabled,
      objectCount: 0,
      totalSizeBytes: 0,
      source: 'local',
    };
    this.state.buckets.unshift(bucket);
    this.addActivity(
      's3',
      'Created S3 bucket',
      name,
      `${publicAccess === 'private' ? 'Private (Block Public Access ON)' : 'Public read'} · CORS ${corsEnabled ? 'enabled' : 'disabled'}`,
      region
    );
    this.save();
    return bucket;
  }

  public updateLocalBucketSettings(
    bucketName: string,
    patch: { publicAccess?: 'private' | 'public-read'; corsEnabled?: boolean }
  ): S3Bucket | null {
    const bucket = this.state.buckets.find((b) => b.name === bucketName);
    if (!bucket) return null;
    if (patch.publicAccess) bucket.publicAccess = patch.publicAccess;
    if (typeof patch.corsEnabled === 'boolean') bucket.corsEnabled = patch.corsEnabled;
    this.addActivity(
      's3',
      'Updated bucket access policy',
      bucketName,
      `Access: ${bucket.publicAccess} · Web CORS: ${bucket.corsEnabled ? 'ON' : 'OFF'}`,
      bucket.region
    );
    this.save();
    return bucket;
  }

  public deleteLocalBucket(bucketName: string): boolean {
    const idx = this.state.buckets.findIndex((b) => b.name === bucketName);
    if (idx === -1) return false;
    const [removed] = this.state.buckets.splice(idx, 1);
    const bucketDir = resolveConfinedPath(this.s3Root, bucketName);
    if (bucketDir && fs.existsSync(bucketDir)) {
      fs.rmSync(bucketDir, { recursive: true, force: true });
    }
    this.addActivity('s3', 'Deleted S3 bucket', bucketName, 'Removed bucket and objects', removed.region);
    this.save();
    return true;
  }

  public listLocalObjects(bucketName: string): S3ObjectItem[] {
    return this.walkLocalBucket(bucketName);
  }

  public putLocalObject(bucketName: string, key: string, contentBuffer: Buffer): S3ObjectItem {
    const safeKey = sanitizeObjectKey(key);
    if (!safeKey) throw new Error('Invalid object key');
    const bucketDir = resolveConfinedPath(this.s3Root, bucketName);
    if (!bucketDir || !fs.existsSync(bucketDir)) throw new Error('Bucket not found');
    const targetPath = resolveConfinedPath(bucketDir, safeKey);
    if (!targetPath) throw new Error('Invalid object path');

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, contentBuffer);

    const bucket = this.state.buckets.find((b) => b.name === bucketName);
    this.recomputeBucketStats();
    this.addActivity(
      's3',
      'Uploaded object',
      `${bucketName}/${safeKey}`,
      `${(contentBuffer.length / 1024).toFixed(1)} KB stored in STANDARD class`,
      bucket?.region || this.state.defaultRegion
    );
    this.save();

    return {
      key: safeKey,
      sizeBytes: contentBuffer.length,
      lastModified: new Date().toISOString(),
      contentType: guessContentType(safeKey),
      etag: `"${crypto.createHash('md5').update(contentBuffer).digest('hex').slice(0, 16)}"`,
      storageClass: 'STANDARD',
      isFolder: false,
    };
  }

  public createLocalFolder(bucketName: string, folderKey: string): void {
    const clean = sanitizeObjectKey(folderKey.replace(/\/+$/, ''));
    if (!clean) throw new Error('Invalid folder name');
    const bucketDir = resolveConfinedPath(this.s3Root, bucketName);
    if (!bucketDir || !fs.existsSync(bucketDir)) throw new Error('Bucket not found');
    const targetDir = resolveConfinedPath(bucketDir, clean);
    if (!targetDir) throw new Error('Invalid folder path');
    fs.mkdirSync(targetDir, { recursive: true });
  }

  public getLocalObjectPath(bucketName: string, key: string): string | null {
    if (!isValidBucketOrSlug(bucketName)) return null;
    const safeKey = sanitizeObjectKey(key);
    if (!safeKey) return null;
    const bucketDir = resolveConfinedPath(this.s3Root, bucketName);
    if (!bucketDir) return null;
    const filePath = resolveConfinedPath(bucketDir, safeKey);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) return null;
    return filePath;
  }

  public deleteLocalObject(bucketName: string, key: string): boolean {
    const safeKey = sanitizeObjectKey(key.replace(/\/+$/, ''));
    if (!safeKey) return false;
    const bucketDir = resolveConfinedPath(this.s3Root, bucketName);
    if (!bucketDir) return false;
    const target = resolveConfinedPath(bucketDir, safeKey);
    if (!target || !fs.existsSync(target)) return false;

    fs.rmSync(target, { recursive: true, force: true });
    const bucket = this.state.buckets.find((b) => b.name === bucketName);
    this.recomputeBucketStats();
    this.addActivity(
      's3',
      'Deleted object',
      `${bucketName}/${safeKey}`,
      'Removed object from bucket',
      bucket?.region || this.state.defaultRegion
    );
    this.save();
    return true;
  }

  // ---- Costs & Guardrails ----
  public updateBudget(
    budgetCapUsd?: number,
    alertThresholds?: { pct: number; enabled: boolean }[]
  ): void {
    if (typeof budgetCapUsd === 'number' && Number.isFinite(budgetCapUsd) && budgetCapUsd >= 5 && budgetCapUsd <= 100000) {
      this.state.budgetCapUsd = Math.round(budgetCapUsd);
    }
    if (Array.isArray(alertThresholds)) {
      this.state.alertThresholds = alertThresholds.map((t) => ({
        pct: Number(t.pct),
        enabled: Boolean(t.enabled),
      }));
    }
    this.addActivity(
      'cost',
      'Updated monthly budget cap',
      `$${this.state.budgetCapUsd}/mo`,
      'Applied budget guardrails and alert thresholds',
      this.state.defaultRegion
    );
    this.save();
  }

  public cleanupIdleResource(id: string): IdleResource | null {
    const res = this.state.idleResources.find((r) => r.id === id);
    if (!res) return null;
    res.status = 'cleaned';
    this.addActivity(
      'cost',
      'Stopped idle AWS resource',
      res.name,
      `Reclaimed $${res.monthlySavingsUsd.toFixed(2)}/mo (${res.resourceId})`,
      res.region
    );
    this.save();
    return res;
  }

  public cleanupAllIdleResources(): number {
    let reclaimed = 0;
    let count = 0;
    for (const res of this.state.idleResources) {
      if (res.status === 'idle') {
        res.status = 'cleaned';
        reclaimed += res.monthlySavingsUsd;
        count += 1;
      }
    }
    if (count > 0) {
      this.addActivity(
        'cost',
        `Cleaned up ${count} idle resources`,
        `$${reclaimed.toFixed(2)}/mo saved`,
        'Stopped idle EC2, unattached EBS, and unused Elastic IP resources',
        this.state.defaultRegion
      );
      this.save();
    }
    return reclaimed;
  }

  public computeLocalCostOverview(): CostOverview {
    const now = new Date();
    const dayOfMonth = Math.max(1, now.getDate());
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

    const runningServiceMonthly = this.state.services
      .filter((s) => s.status === 'running')
      .reduce((acc, s) => acc + s.monthlyEstimateUsd, 0);

    const staticSiteMonthly = this.state.sites.length * 1.45;
    const s3Monthly = this.state.buckets.length > 0 ? this.state.buckets.length * 1.35 : 0;
    const cloudWatchMonthly =
      this.state.services.length > 0 || this.state.sites.length > 0 ? 2.8 : 0;
    const activeIdleMonthly = this.state.idleResources
      .filter((r) => r.status === 'idle')
      .reduce((acc, r) => acc + r.monthlySavingsUsd, 0);

    const totalMonthlyRunRate =
      runningServiceMonthly + staticSiteMonthly + s3Monthly + cloudWatchMonthly + activeIdleMonthly;

    const progressRatio = dayOfMonth / daysInMonth;
    const mtdSpendUsd = Number((totalMonthlyRunRate * progressRatio).toFixed(2));
    const dailyAverageUsd = Number((mtdSpendUsd / dayOfMonth).toFixed(2));
    const forecastedSpendUsd = Number(totalMonthlyRunRate.toFixed(2));

    const dailySeries: { date: string; spendUsd: number }[] = [];
    const baseDaily = totalMonthlyRunRate / daysInMonth;
    for (let d = 1; d <= dayOfMonth; d++) {
      const wave = 1 + Math.sin(d * 0.7) * 0.14 + (d % 5 === 0 ? 0.08 : -0.03);
      const label = `${now.toLocaleDateString('en-US', { month: 'short' })} ${d}`;
      dailySeries.push({
        date: label,
        spendUsd: Number((baseDaily * wave).toFixed(2)),
      });
    }

    const serviceBreakdown = [
      {
        service: 'AWS App Runner (APIs)',
        amountUsd: Number((runningServiceMonthly * progressRatio).toFixed(2)),
        changePct: 6.4,
        resourceCount: this.state.services.filter((s) => s.status === 'running').length,
      },
      {
        service: 'Amazon EC2 & EBS (Idle)',
        amountUsd: Number((activeIdleMonthly * progressRatio).toFixed(2)),
        changePct: activeIdleMonthly > 0 ? 18.2 : -100,
        resourceCount: this.state.idleResources.filter((r) => r.status === 'idle').length,
      },
      {
        service: 'Amazon S3 Storage',
        amountUsd: Number((s3Monthly * progressRatio).toFixed(2)),
        changePct: 2.1,
        resourceCount: this.state.buckets.length,
      },
      {
        service: 'Amazon CloudFront CDN',
        amountUsd: Number((staticSiteMonthly * progressRatio).toFixed(2)),
        changePct: -3.5,
        resourceCount: this.state.sites.length,
      },
      {
        service: 'Amazon CloudWatch Logs',
        amountUsd: Number((cloudWatchMonthly * progressRatio).toFixed(2)),
        changePct: 1.4,
        resourceCount: this.state.services.length,
      },
    ].filter((row) => row.amountUsd > 0 || row.resourceCount > 0);

    return {
      source: 'local',
      monthLabel,
      mtdSpendUsd,
      forecastedSpendUsd,
      budgetCapUsd: this.state.budgetCapUsd,
      dailyAverageUsd,
      alertThresholds: this.state.alertThresholds,
      dailySeries,
      serviceBreakdown,
      idleResources: this.state.idleResources,
    };
  }
}

const MAX_CACHED_TENANT_STORES = 200;

export class WorkspaceStoreManager {
  private readonly stores = new Map<string, WorkspaceStore>();

  public getForUser(uid: string): WorkspaceStore {
    if (!isValidTenantId(uid)) {
      throw new Error('Invalid authenticated user identifier.');
    }
    const existing = this.stores.get(uid);
    if (existing) return existing;

    if (this.stores.size >= MAX_CACHED_TENANT_STORES) {
      const oldestKey = this.stores.keys().next().value;
      if (oldestKey) this.stores.delete(oldestKey);
    }

    const created = new WorkspaceStore(uid);
    this.stores.set(uid, created);
    return created;
  }
}
