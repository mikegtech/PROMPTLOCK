# Coordinator — PROMPTLOCK parallel hackathon implementation

Goal: make one functional, safe demo using existing authorized showcase resources, Amazon Quick business UI when possible, AWS Bedrock Managed Agents, and AgentCore Gateway context retrieval. Do not recreate Agent Control or Redis Iris.

Run four independent workstreams concurrently using `docs/engineering/parallel-lanes.md` ownership. Begin by freezing the small JSON/TypeScript interfaces in that file. Pin this repository's `.ai` profiles and `.ai/policies` from a trusted commit. Each lane works in its own branch/worktree and makes a reviewed PR to `main`; no shared uncoordinated writes.

BMA lane must use the AWS-documented environment-python-bma AgentCore template and verify actual gateway tool discovery with MCP 2025-03-26. Context lane exposes only read-only release-aware tools; fallback is clearly labeled synthetic. Security lane separately owns exact-action approval verification and negative tests; never accept model-reported approval as proof. UI lane builds Quick first and TanStack fallback without changing server authorization semantics.

At integration, choose the strongest working path. If any lane misses its gate, prune that feature, not the safety boundary. Preserve a functional Bedrock Converse + pinned fixture + deterministic approval path as last-resort demo. Capture real AWS evidence and disclose simulated elements. No unauthorized production or banking access; no auto-merges to release branch.

If parallel agents stall or collide: STOP concurrent edits, pick the strongest available coder, and execute the single-coder contingency described in `docs/engineering/parallel-lanes.md`. Preserve accepted tests and verified artifacts. Do not fabricate AWS results.
