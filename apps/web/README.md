# HerAgent web

Local finance review and receipt preparation workspace.

From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm dev:web
```

At http://localhost:3000, review the synthetic example or import a normalized statement created by the CLI. Confirm the report before exporting a private salted bundle. The integrity checker recomputes the bundle locally. Blockchain publication and verification require the separate [Testnet CLI guide](../../docs/deployment/STELLAR_TESTNET.md). The app uses Web Crypto (localhost or HTTPS), no external wallet or provider.

```bash
pnpm --filter web build
```
