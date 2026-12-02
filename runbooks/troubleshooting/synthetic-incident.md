# Synthetic incident triage (approved-for-demo)

1. Identify the approved synthetic application `showcase-approval` and release `hackathon-v1`.
2. Retrieve current release-approved context (`context_search` and `runbook_resolve`). Capture source revision.
3. Read the disposable demo resource state and sanitized evidence.
4. Ask BMA/Bedrock to recommend a typed allowlisted action. Never treat model output as authorization.
5. Request separate operator approval of the exact plan.
6. On execution, verify approved signature/expiry/nonce and atomically consume nonce before mutation.
7. Read the actual AWS result and record evidence without secrets.
8. Demonstrate tampering by modifying target/action and verifying the mutation API was never invoked.
