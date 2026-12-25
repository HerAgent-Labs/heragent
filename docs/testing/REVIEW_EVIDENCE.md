# v0.2 review checklist

This change set extends the uploaded November 11 baseline, whose web app and API were mostly templates and whose receipt contract had only the initial register/get/hash-match path.

## Locally verified in development

- Root pnpm 10.28.2 frozen-lockfile install (Node 24.24.0).
- 17 JavaScript tests: exact math, amount bounds, normalization, rejection, commitments, bundle validation, mocked Horizon pagination and mocked Stellar CLI calls.
- NestJS production build, native health test and real local HTTP smoke (health, valid summary, duplicate rejection, unexpected field rejection).
- Next.js production build.
- Chromium browser smoke using synthetic input: summary, blocked approval before checking, commitment preparation, private file export, local integrity check, invalidation on edit, validation error and mobile width check.
- Synthetic CLI preview/approve/check commands (no network).

The network adapter tests use mocked responses; they are not a live Horizon or RPC integration test. The UI shows "Prepared · Not published" until publication is independently performed. No deployment ID or transaction hash is fabricated.

## Implementation and CI evidence

- [Merged implementation PR #34](https://github.com/HerAgent-Labs/heragent/pull/34)
- [Merge commit](https://github.com/HerAgent-Labs/heragent/commit/071d1cc323d39a256e25f73b622b230b7b4b4c3f)
- [Successful CI run on main](https://github.com/HerAgent-Labs/heragent/actions/runs/51769320711)
- Application and Soroban CI jobs passed, including locked Rust contract tests.

## Stellar Testnet deployment evidence

The maintainer completed a live acceptance run in GitHub Codespaces.

| Property | Value |
| --- | --- |
| Network | Stellar Testnet |
| Contract ID | `CCAXM4LOLPA77AWMC4QKSINHZHUZQ47KUPOC46L6JLZXSMZEXCBD6RNJ` |
| Authorized issuer | `GAINFMPEF762GFXO456IS5CIMB44WQJKOJSWLX5RTN43FH5P2KJ4MLUH` |
| Receipt ID | `3abb664847d165d44027c25adccaf0319c4b78adb62bfb434e3287a615d6f44b` |
| Registration ledger | `6434374` |
| Optimized WASM size | 5447 bytes |
| Locally built WASM hash | `c70e432ff2cec4912b4334c0a2f079973e0edffcbbed6bed98a3637d7c74667e` |
| Full receipt verification | `true` |

### Public blockchain references

- [Deployed contract](https://lab.stellar.org/r/testnet/contract/CCAXM4LOLPA77AWMC4QKSINHZHUZQ47KUPOC46L6JLZXSMZEXCBD6RNJ)
- [Issuer authorization transaction](https://stellar.expert/explorer/testnet/tx/4671a70a7b2173d5d2af2d3f56a4db9efdab20f96e9c5aa3d7df0e66a46d9a45)
- [Receipt registration transaction](https://stellar.expert/explorer/testnet/tx/3e6c98b7f69b9601d43073d79c715023fb6604515f84671854970eda15084f9a)

### Completed live acceptance checks

- Successful contract compilation and deployment.
- Issuer registration and authorization read-back.
- Import of Testnet payment operations through Horizon.
- Deterministic finance report and explicit local approval.
- Private receipt generation and integrity validation.
- On-chain receipt publication and full verification.
- Duplicate publication handled as already recorded.
- Incorrect result hash rejected.
- Receipt registration event retrieved with transaction hash and ledger.

Reproduce the workflow using the
[Stellar Testnet walkthrough](../deployment/STELLAR_TESTNET.md).

## Limitations and remaining work

This is a deterministic finance workflow demonstrated on Testnet,
not a production AI platform or independently audited financial system.

Mainnet readiness, persistent workspace authorization, AI provider
integration, storage archival management and production operational
monitoring remain future work. The local WASM hash has been recorded;
an independent deployed hash comparison is not documented here.
Testnet state may also be reset or archived.

Private statements, salts and signing credentials are not included
in the public deployment evidence.

## Manual UI review

1. Launch web app, click Review payments; example should report 130 received, 35.125 sent, 94.875 net XLM.
2. Confirm prepare is disabled until review approval. Prepare and download private bundle.
3. Check downloaded bundle in verifier locally. Edit an amount inside the statement and verify again; local integrity check must fail.
4. Change the statement in editor: review/approval/commitment clears. Provide malformed input: see validation message.
5. Repeat at mobile width. No horizontal page overflow should occur.

## Sources

- [Drips maintainer appeal process](https://docs.drips.network/wave/maintainers/participating-in-a-wave/)
- [Stellar CLI reference](https://developers.stellar.org/docs/tools/cli/stellar-cli)
- [Stellar smart contract development](https://developers.stellar.org/docs/build/smart-contracts/overview)
