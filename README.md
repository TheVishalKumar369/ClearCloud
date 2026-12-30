# MyClearCloud

**Open-Source Visual AWS & AI Architecture Studio — Zero-Config, Zero Vendor Lock-In, Apache 2.0.**

MyClearCloud turns complex AWS infrastructure and AI stacks into an interactive visual canvas. Drag AWS services onto the grid, connect wires between blocks to auto-generate scoped IAM policies and environment variables, simulate live requests across hops, audit public exposure with Security X-Ray, and export clean **Docker Compose**, **AWS CLI (`.sh`)**, and **Terraform HCL (`main.tf`)** packs—completely free and open source.

---

## Zero-Config Quick Start (10 Seconds)

No `.env` file, no Firebase project, and no AWS keys are required to run MyClearCloud locally—every feature is unlocked out of the box.

### Option 1: Node.js (Fastest)

```bash
git clone https://github.com/TheVishalKumar369/ClearCloud.git
cd ClearCloud
npm install --legacy-peer-deps
npm run dev
```

Open **`http://localhost:3000`** in your browser.

### Option 2: Docker

```bash
docker build -t myclearcloud .
docker run -p 3000:3000 myclearcloud
```

Open **`http://localhost:3000`** in your browser.

---

## Key Features (100% Unlocked in Open Source)

- **Visual AWS & AI Architecture Canvas**: Static Website (`S3 + CloudFront`), App Server (`App Runner`), Serverless Function (`AWS Lambda`), File Vault (`Amazon S3`), SQL Database (`Amazon RDS Postgres`), DynamoDB, Cognito Auth, Bedrock AI, and RAG Knowledge Bases.
- **Auto-Wiring & Least-Privilege IAM**: Connect any two blocks to generate scoped IAM permissions and service environment variables automatically.
- **Live Request Simulator**: Animate `GET /checkout`, `POST /upload`, `POST /ask-ai`, and `GET /health` across connected hops with 1-click fixes for paused services, missing CORS, or unconfigured guardrails.
- **Security X-Ray**: Audit public vs. private exposure across every node and wire, with 1-click hardening.
- **Docker Pack, AWS CLI & Terraform Export**: Export ready-to-run `Dockerfile`, `docker-compose.yml`, deployment shell scripts, and Terraform HCL (`main.tf`) with zero lock-in.
- **Zero-Password AWS Connection (Optional)**: Connect your real AWS account using an official **AWS Cross-Account IAM Role + External ID** via CloudFormation (temporary 1-hour STS tokens, logged in your AWS CloudTrail, revocable in 1 click).
- **Dual Studio Themes**: Warm Cream architectural grid (Light Mode) and Obsidian Black & Orange grid (Dark Mode).

---

## Optional Integrations

MyClearCloud works completely locally in your browser without any external accounts. If you want to deploy a hosted multi-user instance, you can optionally configure:

| Integration | How to Enable | Required? |
| :--- | :--- | :--- |
| **Local Workspace & Exports** | Works out of the box with zero configuration | Included |
| **Cloud Sync & Google Sign-In** | Add `firebase-applet-config.json` or set `VITE_FIREBASE_*` in `.env` | Optional |
| **Live AWS STS Cross-Account Bridge** | Attach an IAM Task Role (or set `AWS_REGION` + `CLEARCLOUD_TRUSTED_AWS_ACCOUNT_ID`) with `sts:AssumeRole` only | Optional |

See [`.env.example`](./.env.example) for all optional server and client variables.

---

## Development & Verification

```bash
npm run dev      # Start local Express + Vite dev server on http://localhost:3000
npm run lint     # Run TypeScript type-checking (tsc --noEmit)
npm run build    # Build production frontend bundle to dist/
```

---

## Contributing

Contributions, templates, bug fixes, and ideas are welcome! Please read [`CONTRIBUTING.md`](./CONTRIBUTING.md) before opening a pull request.

---

## License

MyClearCloud is open-source software licensed under the **Apache License 2.0** — see [`LICENSE.md`](./LICENSE.md) for details.
