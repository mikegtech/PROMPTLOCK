# Parallel engineering lanes and single-lane fallback

**Do not have agents edit `main` together.** Integration owner freezes shared contracts first and assigns four non-overlapping file ownership scopes.

| Lane | Branch | Owned files | Acceptance proof |
|---|---|---|---|
| A / Experience | `feat/quick-experience` | `apps/quick/**`, `apps/web/**` | Screen-shareable Quick or TanStack experience |
| B / BMA | `feat/bma-session` | `services/bma/**` | Actual BMA session & context MCP discovery evidence |
| C / Context | `feat/context-tools` | `services/context-tools/**`, `packages/context-contracts/**` | App+release-specific runbook, cross-app denial |
| D / Approval | `feat/approval-enforcement` | `packages/approval-binding/**`, `services/recovery/**`, `tests/**` | Exact approval succeeds; tampered request denied before write |

**Integration owner:** changes root package/workspace files, contracts shared across lanes, `.github/**`, `operations/**`, merges reviewed PRs, runs complete regression suite, captures screenshots, and submits public project. Do not grant that role to the same unreviewed agent author.

Before parallel work, sign off this minimal interface:

- `investigate(incidentId) -> {jobId, status}`
- `context_search({appId, releaseId, search}) -> {results:[{id,kind,content,sourceRevision,releaseId}]}`
- `propose_recovery(incidentId) -> RecoveryPlan`
- `approve(RecoveryPlan) -> ApprovalTicket` (authenticated operator, not agent)
- `execute(RecoveryPlan, ApprovalTicket) -> {status, before, after, awsRequestId}` (single-use, durable record)

**Fallback decision ladder:**
1. Quick unavailable → UI lane serves same workflow from TanStack Start.
2. BMA preview unavailable or times out → Bedrock Converse with same output schema.
3. Live context provider unavailable → synthetic release-pinned read-only fixture with truthful provenance.
4. Approval store or safe AWS mutation fails → labeled no-mutation simulation; never execute without approval.

**Go/no-go gates:**  BMA real session and context tool retrieval tested; the fallback must run independently. Keep public repo free of private showcase implementation. Use meaningful test results, not assertions by the coding agent alone.

**Git worktrees:** `scripts/setup-worktrees.sh` prints or creates the four branches on a local clone of a public repository with `main` established. If a worktree already exists, inspect it rather than overriding it.

## Single-coder contingency

If concurrent coding causes integration conflicts or any lane is blocked, the integration owner stops further lane merges, freezes the current verified baseline, and selects **one** available engineering agent to implement the smallest end-to-end vertical slice on one new branch. Do not force-push, cherry-pick unreviewed partial work, or ask failing agents to keep editing shared paths. The single agent may reuse independently validated changes through reviewed commits only. It must deliver one working Bedrock invocation + context fixture + exact approval rejection, using a minimal TanStack UI if Quick and BMA are unavailable. The single-coder fallback is a staffing/concurrency change; it does **not** relax security or change the live model/provider disclosure.
