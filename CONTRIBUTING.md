# Contributing to MyClearCloud

Thank you for helping improve **MyClearCloud**!

## Getting Started Locally (Zero Config)

You don't need AWS credentials, Firebase, or a `.env` file to contribute:

```bash
git clone https://github.com/TheVishalKumar369/ClearCloud.git
cd ClearCloud
npm install --legacy-peer-deps
npm run dev
```

Open `http://localhost:3000`.

## Before Opening a Pull Request

1. Run TypeScript checks:
   ```bash
   npm run lint
   ```
2. Verify the production build succeeds:
   ```bash
   npm run build
   ```
3. Never commit secrets, `.env` files, personal AWS Account IDs, or private screenshots.

## Reporting Security Issues

If you discover a security issue (especially around IAM Role templates, cross-account isolation, or server routes), please open a private security advisory on GitHub instead of posting exploit details in a public issue.

## License

By contributing to MyClearCloud, you agree that your contributions will be licensed under the **Apache License 2.0** (see [`LICENSE.md`](./LICENSE.md)).
