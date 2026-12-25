# Stellar Testnet acceptance walkthrough

Run these steps against the updated working tree. Use a dedicated funded Testnet identity only; do not use Mainnet keys or send real funds. Commands shown use Bash/Git Bash. See the [Stellar CLI manual](https://developers.stellar.org/docs/tools/cli/stellar-cli) for installation, supported toolchain versions and current CLI options.

These commands provide a reproducible acceptance guide. A maintainer completed a live Testnet demonstration in GitHub Codespaces. See the [recorded evidence](../testing/REVIEW_EVIDENCE.md).

## 1. Build and deploy a new receipt contract

Install a Rust toolchain compatible with the locked Soroban SDK 29 and the Stellar CLI, then:

```bash
rustup target add wasm32v1-none
cd contracts/execution-receipts
cargo test --locked
stellar contract build
stellar keys generate heragent-admin --network testnet --fund
stellar keys generate heragent-issuer --network testnet --fund
stellar keys generate heragent-reader --network testnet --fund
stellar contract deploy \
  --wasm target/wasm32v1-none/release/execution_receipts.wasm \
  --source-account heragent-admin --network testnet \
  --alias heragent-receipts-v2 -- --admin heragent-admin
```

Copy the **actual C-address** printed by deployment; do not use the alias in the helper commands, which intentionally require an independently validated address.

```bash
CONTRACT_ID="REPLACE_WITH_THE_DEPLOYED_C_ADDRESS"
ISSUER=$(stellar keys address heragent-issuer)
stellar contract invoke --id "$CONTRACT_ID" --source-account heragent-admin \
  --network testnet -- register_issuer --issuer "$ISSUER"
stellar contract invoke --id "$CONTRACT_ID" --source-account heragent-reader \
  --network testnet --send=no -- issuer_authorized --issuer "$ISSUER"
```

The last read should return true. If your CLI version differs, use `stellar contract invoke --id "$CONTRACT_ID" --source-account heragent-reader --network testnet -- --help` to inspect the generated interface; the adapter expects the documented underscore function and argument names and JSON output. Do not change to Mainnet to fix a Testnet issue.

## 2. Import real Testnet payment operations

Optional: create dedicated payer/payee identities (or reuse the dedicated Testnet issuer and reader), then send one small **test-only** native payment using official CLI. In the same terminal:

```bash
stellar tx new payment --source-account heragent-reader --network testnet \
  --destination "$ISSUER" --asset native --amount 10000000
cd ../..
mkdir -p private
node scripts/finance.mjs import "$ISSUER" private/testnet-statement.json
node scripts/finance.mjs preview private/testnet-statement.json
```

The amount is 1 XLM in Testnet stroops. Horizon ingestion can lag; if the imported file is empty, wait and import to a **new** filename. Confirm the operation appears under the account in Horizon before claiming this is a live payment report. Import fails on an oversized history instead of silently truncating it.

For offline reproduction, substitute the clearly marked synthetic fixture:
`packages/agent-core/fixtures/synthetic-statement.json`.

## 3. Approve, publish, verify and replay

Review the summary first. Save a new private file (no overwrite):

```bash
node scripts/finance.mjs approve private/testnet-statement.json private/testnet-receipt.json --approve
node scripts/finance.mjs check private/testnet-receipt.json

node scripts/finance.mjs publish private/testnet-receipt.json "$CONTRACT_ID" "$ISSUER" heragent-issuer --publish
node scripts/finance.mjs verify private/testnet-receipt.json "$CONTRACT_ID" "$ISSUER" heragent-reader
node scripts/finance.mjs publish private/testnet-receipt.json "$CONTRACT_ID" "$ISSUER" heragent-issuer --publish
```

Expected states: first publication `recorded-and-verified`; verification `verified: true`; second publication `already-recorded`. The wrapper signs only via the named CLI identity. A conflict or failed verification is not success. If submission times out, run verify on the **same** bundle, inspect the receipt and transaction history, then decide whether to retry. Do not regenerate a salt just to retry.

The CLI's write output is intentionally not treated as finality proof; it must perform the read-back. Capture the actual Testnet registration transaction hash from the CLI/Explorer transaction history, not the receipt ID or the source payment's transaction hash.

## 4. Negative checks

- Copy the private JSON and change a statement amount or summary total without recomputing hashes. `check` and `verify` must fail.
- Verify with a different valid G address as expected issuer: return false and exit nonzero.
- Prepare a second bundle before revoking the issuer. Revoke with admin, then attempt to publish the new bundle; the contract must reject the write. The original receipt remains verifiable.

```bash
stellar contract invoke --id "$CONTRACT_ID" --source-account heragent-admin \
  --network testnet -- revoke_issuer --issuer "$ISSUER"
```

## 5. Collect public review evidence

Record actual GitHub merge/commit and CI URLs, the public Testnet contract ID, expected issuer public address, registration transaction hash, receipt ID and successful read-back. Check the contract's deployed WASM hash with `stellar contract info hash` against the local build. Capture a short demo of the real imported workflow and negative check. Do not publish the private report or salt unless the fixture is knowingly synthetic/test-only. Never publish a signing key. After Testnet resets, update the evidence and redeploy as required.
