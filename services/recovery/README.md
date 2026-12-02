# Lane D — controlled showcase recovery

Recovery will mutate only a disposable resource explicitly allowlisted in the demonstration account. The model NEVER receives AWS mutation permission. The server verifies HMAC-bound approval and atomically consumes its ID in a durable approval store before performing the AWS write. For the hackathon, DynamoDB `UpdateItem` on a `promptlock-demo-*` table is an eligible target; require exact resource and `demo.restore_healthy` action. Always verify the read-after-write result.

The included `packages/approval-binding/` signature helper is a **partial implementation**. It lacks a durable atomic single-use approval store, authenticated operator identity, and AWS mutation adapter. Lane D must implement these before claiming a live recovery.

If the durable approval store is unavailable, show a labeled synthetic/no-mutation fallback. **Never** waive the approval check to keep the demo running.
