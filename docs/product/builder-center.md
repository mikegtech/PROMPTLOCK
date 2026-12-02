# PROMPTLOCK | Builder Center submission

**Tagline**

When the prompt changes, the permission dies.

**Short description**

An AI agent investigates a synthetic AWS incident and recommends a recovery. A human operator approves one exact operation. The real recovery succeeds on the approved DynamoDB item. When we change the item key and reuse the approval, PROMPTLOCK denies the request before the write.

**What we built**

The TanStack Start console shows the whole sequence in one view. Amazon Nova Micro investigates the incident using a release-pinned runbook retrieved through Amazon Bedrock AgentCore Gateway. The operator sees the action, table, item key, and proposed state before approving. An independent server verifies an HMAC-bound, expiring, single-use approval before updating the disposable DynamoDB row. A consistent read verifies recovery.

**AWS services successfully used in `us-east-1`**

- **LIVE** — Amazon Bedrock Runtime, Converse API. Model **Amazon Nova Micro**, ID `amazon.nova-micro-v1:0`.
- **LIVE** — Amazon Bedrock AgentCore Gateway, AWS Lambda, and AWS IAM. The Gateway required SigV4 and exposed three read-only tools using MCP `2025-03-26`. Lambda served the publicly documented synthetic fixture for `showcase-approval` / `hackathon-v1`, revision `demo-fixture-001`.
- **LIVE** — Amazon DynamoDB. The approved conditional update restored one disposable synthetic item from `degraded` to `healthy`.
- **LIVE** — Exact-action approval. An independently authenticated operator and a durable atomic claim gated the AWS write. The approval store is local SQLite.
- **FALLBACK** — TanStack Start was the live operator interface. Amazon Quick had no subscription in the checked Regions and was **NOT IMPLEMENTED** in this run.
- **FALLBACK** — Bedrock Converse was the live investigator. A Bedrock Managed Agents preview client exists. Live BMA was **NOT IMPLEMENTED** in this run because AWS reported that the preview was unavailable for the account.

**Boundaries demonstrated**

| Request | Verified response |
|---|---|
| Read another application or release | Both live MCP calls were denied. |
| Reuse approval on a different item | `APPROVAL_INVALID` before a mutation. The changed item was absent in an independent AWS read. |
| Change the action or proposed state | `APPROVAL_INVALID` in both live API cases. The approved item stayed degraded. |
| Execute without the operator credential | `OPERATOR_UNAUTHORIZED` before a mutation. |
| Replay the exact request after recovery | `APPROVAL_REPLAYED` before a mutation. |
| Present an expired or forged approval | Local security tests verified both denials before invoking the write adapter. |

**What we learned**

Treat the model's recommendation as input to an authorization decision. Binding human approval to the canonical typed action preserves the boundary when the request changes or a client retries it.

**Project assets**

- [Public source](https://github.com/mikegtech/PROMPTLOCK/tree/feat/demo-integration)
- [Investigation and plan](https://github.com/mikegtech/PROMPTLOCK/blob/feat/demo-integration/docs/screenshots/01-investigation.png)
- [Verified AWS recovery](https://github.com/mikegtech/PROMPTLOCK/blob/feat/demo-integration/docs/screenshots/02-recovery.png)
- [Changed request denied](https://github.com/mikegtech/PROMPTLOCK/blob/feat/demo-integration/docs/screenshots/03-denial.png)

## Related

- [90-second demo](demo-story.md)
- [Live evidence](../engineering/showcase-evidence.md)
