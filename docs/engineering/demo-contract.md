# Demo integration contract

All lanes branch from the same pinned starter policy and profile revision. `integration/contracts.ts` owns the browser and recommendation types. The coordinator owns `integration/demo-api.ts`. The app mounts `handleDemoRequest` for GET and POST at `/api/demo/$operation`. The handler accepts standard `Request` objects and returns JSON. Transport errors carry `{error: string}` with an HTTP error status.

| Endpoint | Request | Response |
|---|---|---|
| `GET /api/demo/incident` | No body | `Incident` |
| `POST /api/demo/investigate` | `{incidentId}` | `Investigation` after the model returns (or a labelled offline recommendation) |
| `POST /api/demo/approve` | `{jobId, planDigest}` with operator bearer token | `Approval` |
| `POST /api/demo/execute` | `{jobId, approvalId, plan}` with operator bearer token | `ExecutionResult`, including `denied` for a changed request |

`plan` in the execute request is the displayed `PublicPlan`. To demonstrate tampering, copy the displayed plan and change `arguments.itemKey` to `incident#unapproved-target`. Keep the original approval ID. A mismatch must win over a replay classification for an altered request so the operator can demonstrate both after recovery. An unchanged replay must also be denied. Token entry belongs to the operator UI. The token is a server-configured demo credential, held in browser memory by the app and sent only to same-origin approval and execution endpoints.

## Lane interfaces

- **A** mounts the API route and uses the shared browser types. Keep credentials out of the client bundle. Quick may access read-only evidence through an authorized integration when available.
- **B** exposes `services/bma/investigate.py --provider bma|converse`. Read one JSON object from stdin with `incidentId`, `appId`, `releaseId`, `state`, and `artifacts` (`Evidence[]`). Return one `ModelRecommendation` JSON object on stdout and fail with a sanitized error on stderr if inference or validation fails. In BMA mode, require actual matching Gateway tool evidence for the runbook/release before reporting success. Use `AWS_PROFILE`, `AWS_REGION` and the starter BMA environment variables. The model never receives an account ID, resource ARN, operator token, or write tool.
- **C** exposes `resolveDemoContext(tool, query)` from `services/context-tools/src/handler.ts` for `context_search`, `runbook_resolve`, and `release_inspect`. Preserve existing result envelopes and Lambda handler shape. The local handler and Lambda share the pinned, public-synthetic release. Local resolution must reject cross-app, wrong-release reads and preserve provenance. A deployed Gateway must negotiate MCP `2025-03-26` and expose only the three read-only tools. Provide a signed read client and report tool evidence if scoped Gateway deployment is available.
- **D** exposes `createRecoveryService` from `services/recovery/src/index.ts`. The factory options are `{databasePath, approvalSecret, operatorToken, targetArn?, region?, profile?}`. `targetArn` enables live mode. Service exports `plan: RecoveryPlan`, `target: string`, `mode: ExecutionMode`, async `read(): Promise<Health>`, `approve(plan, presentedToken): Approval | Promise<Approval>`, and async `execute(approvalId, plan, presentedToken): Promise<ExecutionResult>`. The `plan` property is server-built for `showcase-health`, action `demo.restore_healthy`, and arguments `{itemKey: 'incident#showcase-health', state: 'healthy'}`. Use a `pk` string partition key and `state` string on the disposable DynamoDB row. Verify the exact resource and canonical action/arguments, authenticate approval and execution, persist approval records atomically, and verify state after the conditional write. Missing or misconfigured live state fails closed. An explicit simulation uses the same verifier with durable local state. Never auto-seed or reset a live incident from the recovery service.

`PublicPlan.target` is a table name or simulation label. The API maps only the known display label to its configured internal exact resource. The coordinator derives the server-side plan digest as a domain-separated HMAC-SHA-256 over `canonicalPlan` from the approval-binding package. REST callers receive only the digest, approval ID and expiry. The recovery service owns the durable approval and its authenticator.

## Related

- [Parallel lanes](parallel-lanes.md)
- [Context contract](../architecture/context-contract.md)
