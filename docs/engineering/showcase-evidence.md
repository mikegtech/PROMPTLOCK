# Verified showcase evidence

The live run used the `showcase` AWS SSO profile in `us-east-1` on December 1, 2026. AWS STS verified the assumed identity. The demo used public synthetic incident content and one tagged disposable DynamoDB table.

## Live AWS results

- **Amazon Bedrock Runtime** invoked Amazon Nova Micro, model ID `amazon.nova-micro-v1:0`, via Converse. The app received a structured recommendation for `demo.restore_healthy`.
- **Amazon Bedrock AgentCore Gateway and AWS Lambda** negotiated MCP `2025-03-26` and discovered exactly `context_search`, `runbook_resolve`, and `release_inspect` under the `PromptlockContext` target. Their deployment is live. The Lambda serves a pinned public synthetic fixture, `showcase-approval` / `hackathon-v1` at `demo-fixture-001`. Signed calls for an unapproved application and release were both rejected.
- **Amazon DynamoDB** accepted a conditional `UpdateItem` for the approved `incident#showcase-health` row. A consistent read returned `healthy`. An independent consistent read found no item under `incident#unapproved-target`.
- **Approval verification** rejected changed item, action, or state and an unauthorized operator while the original row was still `degraded`. The original approval then executed successfully. The changed item was rejected again, with `mutationAttempted: false`. An exact replay returned `APPROVAL_REPLAYED`.

Bedrock invocation `f70660ca-eea4-4e1d-bae5-10b902d8fc95` and DynamoDB write `60MLI54RIBRLO988SLT1VI0J5VVV4KQNSO5AEMVJF66Q9ASUAAJG` are from the branded browser run. The request IDs shown in the [investigation](../screenshots/01-investigation.png) and [recovery](../screenshots/02-recovery.png) captures are the live service receipts. The [denial](../screenshots/03-denial.png) capture shows the original and changed item keys.

## Provider fallbacks

| Provider | Result |
|---|---|
| Amazon Quick | Subscription lookup returned `ResourceNotFoundException` in `us-east-1`, `us-east-2`, and `us-west-2`. The TanStack Start UI ran live against the verified backend. |
| Bedrock Managed Agents | OpenAI model discovery responded. The signed session-list API returned `401 access_denied` in all three preview Regions. AWS reported that BMA was unavailable for the account. No BMA Runtime or session role was deployed. |
| Redis Iris and AWS Context | No integration was verified. The live Gateway and credential-free local rehearsal use the same synthetic pinned fixture. |
| Local rehearsal | A separate browser run completed the full flow using the local fixture, deterministic recommendation, and durable SQLite simulation. |

## Related

- [PROMPTLOCK](../../README.md)
- [Showcase setup and checks](../../CONTRIBUTING.md)
- [Builder Center project text](../product/builder-center.md)
