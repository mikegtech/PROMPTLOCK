# PROMPTLOCK
### When the prompt changes, the permission dies.

> **AWS re:Invent 2026 attendee hackathon — engineering starter, not a deployed application.**
>
> A business user asks an AI agent to diagnose an incident and proposes recovery. The operator approves exactly one action against exactly one target. A changed request is rejected before execution.

## What makes the demo different

- **Real managed agent**: Amazon Bedrock Managed Agents (BMA, preview), with a planned AgentCore Runtime execution environment.
- **Grounded context**: release-pinned `knowledge/`, `runbooks/` and `.ai/knowledge-sets/` presented through Amazon Bedrock AgentCore Gateway (MCP). Redis Iris / AWS Context are replaceable retrieval providers; the local fixture is a demo fallback.
- **Independent approval**: the model proposes; server-side deterministic code checks the allowlist and exact operator approval.
- **Business-friendly entry**: Amazon Quick via an MCP integration if configured; otherwise a TanStack Start interface.
- **Portable delivery**: parallel engineering lanes, independent Git branches, and a single integration owner.

## The demonstration

| Moment | What judges see | Required evidence |
|---|---|---|
| Incident | Red state on synthetic application | Disposable AWS resource or clearly labeled simulation |
| Investigate | A real BMA or Bedrock model response | Session ID / model invocation response |
| Ground | Approved, versioned troubleshooting context | `appId`, `releaseId`, `sourceRevision` on each result |
| Approve | Exact resource + action + parameters | Signed approval bound to immutable plan |
| Recover | Safe operation changes demo state | AWS read-after-write or equivalent evidence |
| Tamper | Changed request is rejected | No unauthorized write, denied before SDK call |

## High-level architecture

```mermaid
flowchart LR
   U[Business operator] --> Q[Amazon Quick / TanStack Start]
   Q --> B[BMA investigation session]
   B --> G[AgentCore Gateway - MCP]
   G --> CT[Context tools - Lambda]
   CT --> PA[Approved context provider]
   PA --> R[Redis Iris / AWS Context / fixture]
   B --> P[Proposed recovery plan]
   P --> V[Independent approval verifier]
   V -->|Exact approval, allowlisted action| S[Disposable AWS showcase resource]
   V -->|Tampered or expired| D[DENY - no mutation]
```

## Repository contract v1.6.1

This repo follows the organization's agent-aware convention: root `knowledge/`, root `runbooks/`, `.ai/profiles/`, `.ai/knowledge-sets/`, `.ai/prompts/`, `.ai/policies/`, `.ai/mcp/requirements.yaml`, `.agents/skills/`, and `operations/` for publication. The local `.ai/tasks/`, `.ai/scratchpads/`, and `.ai/runs/` directories are ignored. No `.ai/capabilities/` or `.ai/integrations/` is required.

**All published context is a projection of approved artifacts, not a permission source.** Assignment, IAM, gateway policies, and release approvals remain independently enforced.

## Parallel development

See [`docs/engineering/parallel-lanes.md`](docs/engineering/parallel-lanes.md) and [the coordinator assignment](.ai/prompts/parallel-build-coordinator.md).

- Lane A — Quick UX / TanStack Start backup, `apps/web/` and `apps/quick/`.
- Lane B — BMA session and AgentCore Runtime, `services/bma/`.
- Lane C — read-only context Lambda / Gateway binding, `services/context-tools/` and `packages/context-contracts/`.
- Lane D — exact approval contract, security tests and recovery adapter, `packages/approval-binding/` and `services/recovery/`.

All agents use independent worktrees. The integration owner owns `main`, shared contracts, and the final hackathon submission. The four lanes should not simultaneously edit `main`.

## Provider/fallback matrix

| Need | Preferred | Fallback | Never changes |
|---|---|---|---|
| User interface | Amazon Quick + MCP | TanStack Start | Approval binding and results |
| Investigation | Bedrock Managed Agents | Bedrock Converse | Deterministic allow/deny |
| Context | AgentCore Gateway to approved provider | Pinned, sanitized Git fixture | App/release scoping |
| Execution | Safe AWS demo target | Labeled no-mutation simulation | Failed approval NEVER executes |

**Fail closed for any privileged operation.** A missing context system may trigger a read-only fixture; it cannot cause approval bypass. BMA preview errors do not grant additional permissions to the fallback.

## Status at handoff

This starter includes repository conventions, typed contracts, synthetic context, tool schemas, a pure TypeScript approval implementation, offline tests, and integration documentation. It is **not** a built TanStack Start UI, deployed Lambda, connected Quick workspace, deployed BMA Runtime, or functioning Redis Iris integration. Those are the four engineering workstreams.

## Local validation (no AWS credentials)

```bash
node --experimental-strip-types --test tests/*.test.mjs
```

For actual application setup, generate `apps/web` using the current [TanStack Start CLI](https://tanstack.com/start/latest/docs/framework/react/getting-started) with pnpm and **no ESLint**. Maintain pnpm 12 and TypeScript 7, and commit the generated lockfile. The packages below are TypeScript-only; no network installation was performed while preparing this archive.

## Live prerequisites

- Verify BMA preview access and a supported Bedrock model in the chosen Region.
- Use an existing authorized showcase AWS account and an isolated incident resource.
- Configure distinct BMA client, session, and Runtime roles; restrict `iam:PassRole`.
- Configure a gateway with MCP **2025-03-26** compatibility for the BMA preview, and confirm the three read-only tools are discoverable.
- For Quick, enable a permitted AWS Agent Registry / MCP integration as documented, **not** a presumed native Quick-to-BMA ACP bridge.
- Use a public GitHub repository containing no private customer data or showcase secrets.

## References

- [BMA on AgentCore Runtime](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-get-started-bma.html)
- [BMA preview](https://docs.aws.amazon.com/bedrock/latest/userguide/bedrock-managed-agents-openai.html)
- [AgentCore Gateway Lambda targets](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-add-target-lambda.html)
- [Amazon Quick + Agent Registry](https://aws.amazon.com/about-aws/whats-new/2026/08/aws-agent-registry-agents-mcp-servers-quick/)

## Hackathon disclosure

Only claim integrations and behaviors for which there is working evidence. Confirm organizer rules on prebuilt scaffolds and reused infrastructure. Complete the implementation and submission within the permitted contest window.
