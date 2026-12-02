# Lane A — Amazon Quick integration

Prefer Quick's documented connection to an AgentCore Gateway MCP tool or AWS Agent Registry resource. Do **not** assume the Quick desktop ACP interface natively launches Bedrock Managed Agent sessions. For the hackathon, Quick needs only read-only incident inquiry and a safe, authenticated operator approval handoff.

Expose these integration operations as controlled tools when implemented:

- `incident_investigate`: start BMA investigation (returns job/session ID).
- `incident_status`: retrieve proposed plan + evidence.
- `recovery_execute`: check durable operator approval on the server (never trust a model-produced yes/no).

Keep prompt/plan outputs small enough for Quick tool timeout; long-running BMA sessions should be polled by ID. Do not publish an MCP mutation tool until an independent, authenticated approval store and single-use check exist.
