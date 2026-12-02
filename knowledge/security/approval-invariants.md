# Immutable recovery approval requirements

- Bedrock/BMA interprets incident evidence and proposes a typed operation; it never approves or executes that operation.
- Only `demo.restore_healthy` on an allowlisted disposable `promptlock-demo-*` DynamoDB table is eligible.
- Approval must bind incident ID, action, exact ARN, canonical arguments, expiry, and unique approval ID.
- The operator must approve through an independently authenticated interface (or disclose demo-only identity if not implemented).
- Changed action, changed target, changed parameters, expired ticket, or previously consumed approval: deny **before AWS mutation**.
- Production-strength enforcement requires atomic consumption of approvals in a durable store; process memory is only a testing fixture.
- Do not ingest sensitive banking records, KMS secrets, access tokens, or unredacted incident payloads into prompts, traces, or shared context.
