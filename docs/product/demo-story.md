# The 90-second PROMPTLOCK demo

| Time | Screen | Say or do |
|---|---|---|
| 0–12 s | Incident | “The showcase service is degraded. Can an AI agent restore it without inheriting open-ended AWS permission?” Enter the operator token for live AWS access, then click **Investigate incident**. |
| 12–30 s | Investigation | Point to the model, the context transport, and the pinned release and revision. “Bedrock recommends restoring the one health marker. The approved demo runbook says exactly which operation is allowed.” |
| 30–50 s | Approval | Show the action, disposable table, item key, and new state. Click **Approve exact action**. “The server issued a short-lived, single-use approval for these exact fields.” |
| 50–68 s | Recovery | Click **Execute approved recovery**. Point out `degraded → healthy` and the AWS request ID when using DynamoDB. “A consistent AWS read confirmed recovery.” |
| 68–90 s | Tamper and denial | Change the target item and submit the changed request with the same approval. “The verifier denied the change before sending an AWS mutation. The original health marker stays healthy.” |

## Related

- [Run the demo](../../CONTRIBUTING.md)
- [Approval invariants](../../knowledge/security/approval-invariants.md)
