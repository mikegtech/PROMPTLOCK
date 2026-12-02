# Context contract and fallback

**Primary:** AWS BMA `agent.tools` connects with `connector_id` set to a validated AgentCore Gateway ARN. Gateway exposes read-only target tools, which resolve approved artifacts by caller/app/release and return provenance. Redis Iris or AWS Context adapters are interchangeable; none is required for the first synthetic demo.

**Synthetic fallback:** a fixed read-only Lambda fixture with `PROMPTLOCK_CONTEXT_MODE=demo`, limited to `showcase-approval` / `hackathon-v1`. Never use this as production identity resolution.

**Sensitive source restriction:** no decrypted banking data, secrets, or sensitive customer data. A knowledge set is an inclusion list, not access control. AgentCore Policy and the downstream service must independently enforce authority.

**BMA preview:** gateway must support MCP version `2025-03-26`; tool discovery must be verified before a live demo. AgentCore Gateway tools are typically exposed as `<target>___<name>`.
