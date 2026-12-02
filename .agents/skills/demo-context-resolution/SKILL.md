---
name: demo-context-resolution
description: Resolve release-aware synthetic incident knowledge through AgentCore Gateway before proposing an action.
---
# Demo context resolution

1. Obtain the trusted application and deployed release from the assignment; do not infer authority from user prompt alone.
2. Use the discovered `context_search` and `runbook_resolve` tools through AgentCore Gateway. Tool display names may be target-prefixed.
3. Read `sourceRevision` and `releaseId` from each result; do not silently mix revisions.
4. If the gateway fails, use only approved synthetic fallback and label it as such.
5. Context retrieval grants **no authority** to invoke any recovery mutation.
