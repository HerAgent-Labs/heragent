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

## Required before appeal

- Apply the change set and merge a legitimate PR into the public repository. Verify CI on that actual commit.
- Run `cargo test --locked` and `stellar contract build`, then follow the [Testnet walkthrough](../deployment/STELLAR_TESTNET.md). Rust and Stellar CLI were not available in the development environment; the new contract tests and Wasm build have not been executed here.
- Import a real Testnet payment, produce a receipt from it, publish and verify under an independently trusted issuer/contract; record true registration tx hash and test tamper and replay.
- Add a review evidence section with actual public PR/commit, CI and testnet links; optionally add a demo recording. Remove all placeholders before appeal.
- Be precise: this is a deterministic finance workflow, not a deployed production AI platform. It is not a security audit. Program acceptance is not guaranteed.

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
