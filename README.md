# ClearCloud

**Visual AWS & AI Architecture Canvas — Free for Solo Builders, Fair-Code Open Core.**

ClearCloud turns complex AWS infrastructure and AI stacks into an interactive visual canvas. Drag AWS services onto the architectural grid, pull wires between blocks to auto-generate scoped IAM policies and environment variables, watch live test requests animate across hops, audit public exposure with Security X-Ray, and export clean AWS CLI or Terraform HCL with zero vendor lock-in.

---

## Included AWS & AI Services

- **Core Stack**: Static Website (`S3 + CloudFront`), Backend API (`App Runner`), Quick Function (`AWS Lambda`), File Storage (`Amazon S3`), SQL Database (`Amazon RDS Postgres`)
- **AI & Auth Stack**: Bedrock AI (`Amazon Bedrock` — Claude / Llama / Nova with PII Guardrails), RAG Knowledge Base (`Bedrock Knowledge Bases + OpenSearch`), Cognito Auth (`Amazon Cognito` JWT/OAuth), DynamoDB (`Amazon DynamoDB` On-Demand)

## Key Capabilities

- **Visual Auto-Wiring**: Pull any right output handle to another block to generate least-privilege IAM actions and environment variables (`DATABASE_URL`, `BEDROCK_MODEL_ID`, `DYNAMODB_TABLE_NAME`, `S3_BUCKET_NAME`).
- **Live Test Request Runner**: Animate `GET /checkout`, `POST /upload`, `POST /ask-ai`, and `GET /health` across connected hops with 1-click fixes for sleeping services, missing CORS, or disabled Bedrock Guardrails.
- **Security X-Ray**: Inspect Public vs. Private IAM exposure across every block and wire, with 1-click Auto-Fix hardening.
- **Live Server AWS Bridge**: Connect optional AWS credentials server-side for live S3 bucket sync and AWS Cost Explorer spend tracking—or run completely offline in Local Workspace mode.
- **Dual Studio Themes**: Warm Cream architectural grid (Light Mode) and Pure Obsidian Black & Glowing Orange grid (Dark Mode).

---

## Quick Start (Self-Hosted)

### Option 1: Docker (Recommended)

```bash
docker build -t clearcloud .
docker run -p 3000:3000 \
  -e AWS_REGION=us-east-1 \
  clearcloud
```

Open `http://localhost:3000`.

To enable live AWS S3 & Cost Explorer sync or a commercial self-hosted Pro/Team license key:

```bash
docker run -p 3000:3000 \
  -e AWS_REGION=us-east-1 \
  -e AWS_ACCESS_KEY_ID=your_key \
  -e AWS_SECRET_ACCESS_KEY=your_secret \
  -e CLEARCLOUD_LICENSE_KEY=CC1.your_signed_license_key \
  clearcloud
```

### Option 2: Local Node.js Development

```bash
cp .env.example .env
npm install
npm run dev
```

---

## Editions & Fair-Code Business Model

ClearCloud follows a **Fair-Code** model: **free to build and self-host for solo developers**, funded by **Managed Cloud** and **Commercial Self-Hosted License Keys** for teams and power users.

| Tier | Price | Best For | Key Features |
| :--- | :--- | :--- | :--- |
| **Solo Free** | **$0 forever** | Solo devs, students & indie builders | All 9 AWS & AI blocks, 1 AWS account, Live Test Requests, Security X-Ray, manual 1-click sleep, unlimited AWS CLI (`.sh`) exports |
| **Pro Automation** | **$15/mo** *(yearly)* / $19/mo | Freelancers, power users & startups | Scheduled 7d/14d Auto-Sleep cost saver, up to 5 AWS accounts (Dev/Staging/Prod), production Terraform HCL (`main.tf`), daily X-Ray drift alerts |
| **Team & Agency** | **$39/mo** *(yearly, 5 seats)* | Agencies & scaling engineering teams | Unlimited client AWS accounts, shared workspaces, deploy approvals, Slack/Discord budget cap webhooks, compliance audit log |

### Issuing Self-Hosted Commercial License Keys (For Maintainers)

Set `CLEARCLOUD_LICENSE_SIGNING_SECRET` on your server and generate signed `CC1` license keys locally using the included CLI script:

```bash
CLEARCLOUD_LICENSE_SIGNING_SECRET="your-long-random-secret" \
  npx tsx scripts/issue-license.ts --tier pro --email founder@company.com --seats 1 --days 365
```

Buyers paste the generated `CC1...` key into **Pricing → Activate Self-Hosted License Key** or set `CLEARCLOUD_LICENSE_KEY` in their Docker environment.

---

## License

ClearCloud is licensed under the **ClearCloud Sustainable Use License (Fair-Code)** — see [`LICENSE.md`](./LICENSE.md) for full terms.
