# Context architecture — current hackathon contract

The agent never talks directly to Redis Iris or AWS Context; it calls read-only context tools on AgentCore Gateway. The gateway targets Lambda or an MCP context integration service. `operations/ingestion.yaml` selects the knowledge and runbook artifacts; `deploy` publication must correspond to the approved release. Context results must contain application ID, release ID, source revision, and classification. Profiles select knowledge sets; selection never grants permission.

Fallback for public synthetic demo only: a pinned fixture held by the context Lambda, activated by `PROMPTLOCK_CONTEXT_MODE=demo`. This is explicitly **not** evidence of Redis Iris or AWS Context integration.
