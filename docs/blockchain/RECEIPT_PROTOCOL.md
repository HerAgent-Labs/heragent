# Finance execution receipt v1

## Workflow and trust boundaries

1. Import normalized JSON or use the Horizon Testnet importer. Horizon is a trusted data source in this prototype, not cryptographically reverified. The importer scans at most 11 pages of 200 records, enforces monotonic cursors and rejects overflow instead of exporting partial data. It selects successful classic direct native-payment operations, omits self-payments and muxed-account payments and ignores non-native and other operation types. It is not a live indexer or point-in-time ledger snapshot.
2. Validate the account and payment parties using Stellar StrKey version/checksum rules, operation ID, amount, UTC second timestamp and transaction hash. Reject duplicate, foreign and malformed records.
3. Normalize amounts to seven decimals and sort by numeric operation ID. Compute totals using arbitrary-precision integer arithmetic (individual values must fit Stellar's positive int64 stroop range).
4. Show the report to a human. In the web screen an edit clears prior approval; the CLI requires `--approve`. This is explicit local review, not an authenticated approval record or cryptographic signature from a business owner.
5. Generate a random 32-byte salt and prepare the private bundle. Never use a public fixture salt for a private report.
6. Validate the bundle again before submitting. A named local Stellar CLI issuer signs the contract call after explicit `--publish`. No secret key is accepted by the app or CLI wrapper. The contract is the authority for issuer authorization and unique IDs.
7. Verify via read-only `verify_full_receipt` against independently trusted issuer and contract identifiers. A matching existing receipt is idempotent; an incompatible ID fails. A failed or timed-out publication is uncertain, not automatically retried.

## Canonical commitment

All SHA-256 digests use UTF-8 bytes of `domain + NUL + canonical-json(value)`. Canonical JSON here is the project's v1 protocol: recursively lexicographic object key ordering, normal JSON escaping, preserved array order. The statement is normalized first. Summary values are integers or strings (no floats). This is not a claim of RFC 8785 compliance.

- `agentRefHash = H("heragent.agent:v1", "stellar-native-payments-summary.v1")`
- `resultHash = H("heragent.result:v1", {schema, nonce, statement, summary, agentRefHash})`
- `receiptId = H("heragent.receipt-id:v1", {nonce, resultHash, agentRefHash})`

Here `schema = "heragent.finance-receipt.v1"`; `nonce` is lowercase hex, 64 characters. The portable implementation and golden vector are in [finance.mjs](../../packages/agent-core/finance.mjs) and [finance.test.mjs](../../packages/agent-core/test/finance.test.mjs).

### Private bundle

The JSON contains schema, agent, nonce, normalized account/payments, derived summary, and commitment. Only the three commitment hashes, issuer and ledger timestamp are stored publicly by the contract; a registration event exposes commitment fields and issuer. A constant agent reference can reveal workflow type. Public timing, issuer and fee payer may allow correlation. Keep the bundle and salt private except when deliberately sharing with a verifier. Browser downloads are not encrypted; CLI exports use exclusive writes and owner-only mode where supported. Store them under the ignored `private/` directory.

### Verification semantics

- Local check recomputes data and hashes, detecting inconsistent edits. Anyone with the full data can generate another internally consistent bundle. Authenticity requires an independently trusted issuer and contract.
- The contract's legacy `verify_receipt` compares only the result hash. Prefer `verify_full_receipt`, which also matches issuer and agent reference.
- An issuer signature and matching receipt attest to bytes, not correctness, completeness, identity ownership, expense categorization, or actual AI generation. The report excludes fees, reserves, account creation, token balances, path payments, muxed/subaccount semantics, transfers through contracts and non-native assets; net movement is not profit or balance.
- An existing receipt remains verifiable if its issuer is later revoked; revocation prevents future registration.
- Testnet resets and archival can affect availability. Persistent storage is not infinite live retention. Maintain private evidence, contract identifiers and TTL inventory; restoration/extension operations are not automated yet. Verification errors are not converted to a false confirmation.
- CLI/RPC results rely on a trusted RPC and deployed code. Verify deployed WASM hash against a reviewed build, and confirm the expected contract and issuer via a trusted channel.

## Fresh deployment only

The previous public `initialize` entry point allowed a first caller to select an administrator. v0.2 moves this to `__constructor` with administrator authorization. This is a breaking contract interface change: deploy a new Testnet contract, do not assume an old contract can be used or upgraded in-place. No upgrade/migration or admin rotation mechanism is implemented. The contract does not hold or move funds.
