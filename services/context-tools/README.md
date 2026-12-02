# Lane C — AgentCore Gateway context tools

`src/handler.ts` provides three **read-only** Lambda tools for the synthetic demo. To deploy, compile TypeScript into JavaScript, create a Lambda with a role restricted to CloudWatch logging, and register `tools.json` as an AgentCore Gateway Lambda target. The Gateway tool names are prefixed as `<target>___<tool>`; the handler extracts the suffix.

**Security**: this Lambda intentionally fails unless `PROMPTLOCK_CONTEXT_MODE=demo`. It contains no real Redis/AWS Context integration and must not be exposed as a production multi-tenant context service. For production, independently map verified BMA session role/caller identity to approved tenant/app/release scope and query provider adapters. No decrypted banking data, secrets, or sensitive records may be indexed.

BMA preview requires the Gateway to support MCP version `2025-03-26` for tool discovery. Verify the `tools/list` response for all three tools before launching a live demo. An ARN alone is insufficient proof of connectivity.
