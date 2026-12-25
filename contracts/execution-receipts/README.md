# Execution receipts — Soroban

Registry for privacy-preserving commitments issued by authorized accounts.

| Function | Behavior |
| --- | --- |
| `__constructor(admin)` | Atomically records the authenticated administrator at deployment |
| `admin()` | Reads administrator address |
| `register_issuer(issuer)` | Administrator authorizes an issuer |
| `revoke_issuer(issuer)` | Administrator revokes future writes |
| `issuer_authorized(issuer)` | Reads current authorization |
| `register_receipt(issuer, receipt_id, result_hash, agent_ref_hash)` | Authorized issuer signs; rejects duplicate IDs and zero commitments; stores receipt and publishes event |
| `get_receipt(receipt_id)` | Returns public receipt or none |
| `receipt_exists(receipt_id)` | Boolean existence check for conflict detection |
| `verify_receipt(receipt_id, result_hash)` | Legacy hash-only check |
| `verify_full_receipt(issuer, receipt_id, result_hash, agent_ref_hash)` | Compares all public fields and expected issuer |

No payment, custody or upgrade APIs. The previous public initializer is intentionally removed; use a **new deployment**.

```bash
cargo test --locked
stellar contract build
```

Follow [the deployment walkthrough](../../docs/deployment/STELLAR_TESTNET.md) and [receipt protocol](../../docs/blockchain/RECEIPT_PROTOCOL.md). The application build does not validate Rust. Contract host tests have passed in CI, and the receipt registry has been deployed and demonstrated on Testnet. See the [deployment evidence](../../docs/testing/REVIEW_EVIDENCE.md). Persistent entries can be archived; production TTL/restoration monitoring is outstanding.
