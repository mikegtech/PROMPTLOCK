# Agent guidance (repository entry point)

This is a public, synthetic hackathon repo. No production customer data, decrypted banking values, private repository source, AWS account IDs, keys, or credentials may enter the codebase or model context.

Before coding, read `docs/engineering/parallel-lanes.md`, the assigned `.ai/profiles/*.json`, and the knowledge sets it declares. The profile and policies are **context and declared posture**, not a permission grant. The orchestrator pins the effective policy from a trusted revision; candidate changes cannot widen active privileges.

Repository baseline: pnpm workspace, Node 24, TypeScript 7, TanStack Start, Vitest, no ESLint. Use no ad hoc shell-based executable gate definitions. Work in a separate branch/worktree and open a PR to `main`.

The single-most-important invariant: `recovery.execute` can only mutate an allowlisted disposable resource when the exact canonical action/resource/arguments are approved, unexpired, and unused. Approval state cannot be supplied by the model as trusted truth. BMA/Bedrock/Context failures never bypass authorization.

For BMA preview, use the AWS-documented AgentCore Runtime template and attach MCP `connector_id` pointing to AgentCore Gateway. Verify protocol support `2025-03-26` and discovered tools before claiming integration success. Do not invent preview API parameters.
