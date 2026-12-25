# Contributor roadmap after the finance vertical slice

These are real outstanding engineering tasks, not existing features. Prioritize successful local Rust tests, deployment and evidence before expanding scope. Suggested issues for contributors:

| Issue | Scope | Acceptance evidence |
| --- | --- | --- |
| Receipt lifecycle and archival inventory | Add a durable public commitment index with cursor and TTL monitoring | Tests detect nearing expiry and distinguish missing/archived entries; documented restore workflow |
| Durable issuer publication outbox | Persist approved commitment, target network/contract, attempt and uncertain submission state | Tests prove retries reconcile existing receipt, conflicts halt and no duplicate write is attempted |
| Workspace authorization | Implement persisted membership and isolate receipt records and exports | E2E cross-workspace negative cases; no unauthenticated record access |
| Authenticated approval binding | Bind actor, exact statement-derived commitment, expiry and policy version | Tamper, expiry, replay, tenant mismatch and unauthorized approval tests |
| Asset-aware Stellar payments | Extend the report to issued assets with asset-code+issuer identity and distinct totals | Multi-asset tests prevent conflating equal symbols or aggregating unrelated asset units |
| Live Horizon fixture integration | Add an opt-in Testnet suite and versioned redacted fixture | Fresh dedicated test account, documented successful native payment import and error paths |
| Contract event consumer | Decode receipt event and reconcile receipt values using trusted contract address | Deduplicated cursor-based event ingestion; tests for replay and out-of-scope emitters |
| AI explanation adapter | Provider-neutral, typed read-only explanation over deterministic totals | Mock provider tests; generated prose cannot overwrite computed totals or initiate transfers |

Each contribution should include scope, security assumptions, real tests, and a reviewable PR. Contributors should not be asked to create dummy issues, inflate activity, or claim a Testnet result without evidence.
