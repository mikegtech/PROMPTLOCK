# Controlled showcase recovery

The server builds one recovery plan from the configured disposable target and the synthetic incident key `incident#showcase-health`. A demo operator with a separately configured bearer token must approve the visible plan. The server signs the exact incident, action, resource, and arguments together with a five-minute expiry and unique approval ID. The browser receives the opaque ID, expiry, and keyed plan digest.

At execution, the service reauthenticates the operator, compares the submitted plan with the signed plan, and atomically claims the approval in SQLite. A mismatch, expiry, or replay ends before the write adapter. A claimed approval stays consumed even if recovery fails or its result is uncertain.

## Live configuration

Use a dedicated disposable `promptlock-demo-*` DynamoDB table with the `pk` string partition key. The recovery factory receives its exact ARN and the AWS profile. Keep the ARN and SQLite file in private server configuration. The operator token and signing secret each require at least 32 bytes and distinct values. Reuse the same SQLite path and signing secret for the lifetime of issued approvals.

The recovery role needs `dynamodb:GetItem` and `dynamodb:UpdateItem` on that table. Scope permissions to `incident#showcase-health` with `dynamodb:LeadingKeys`. Seed the synthetic incident separately. The recovery adapter accepts only the transition from `degraded` to `healthy`, uses an atomic condition on the old state, and verifies the result with a consistent read. The write receipt is the `UpdateItem` AWS request ID. [DynamoDB UpdateItem](https://docs.aws.amazon.com/amazondynamodb/latest/APIReference/API_UpdateItem.html)

Without a configured target ARN, the service uses the same verifier and a labeled local SQLite simulation. A live configuration or backend failure returns a failure and preserves the approval boundary. Use a separate private SQLite file for a new simulation run.

## Related

- [Demo integration contract](../../docs/engineering/demo-contract.md)
- [Approval invariants](../../knowledge/security/approval-invariants.md)
