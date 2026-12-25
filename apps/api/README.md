# HerAgent API

NestJS development API. It is stateless and does not hold Stellar keys or submit transactions.

Run from repository root:

```bash
pnpm install --frozen-lockfile
pnpm dev:api
```

- `GET /api/v1/health`
- `POST /api/v1/finance/preview` — send a normalized statement JSON; returns the deterministic native XLM summary; invalid inputs return 400. Request body limits apply.
- `/api/docs` — OpenAPI.

```bash
curl -X POST http://localhost:4000/api/v1/finance/preview \
  -H "Content-Type: application/json" \
  --data-binary @packages/agent-core/fixtures/synthetic-statement.json
pnpm --filter api build
node --test apps/api/test/*.test.mjs
pnpm test:api-smoke
```

The API binds to 127.0.0.1 by default; `HOST` overrides it. No user/workspace authorization, storage or public deployment abuse limits are implemented. Treat it as local development and use synthetic/Testnet inputs. The web UI processes reports locally by design. Do not expose signing secrets via environment or request bodies.
