# PROMPTLOCK

### When the prompt changes, the permission dies.

**AI agents can recommend. Humans authorize. Independent controls enforce.**

<img src="apps/web/public/images/locky-hero.webp" width="380" alt="Locky, the PROMPTLOCK mascot">

[Watch the Locky concept trailer](docs/media/promptlock-locky-trailer.mp4) · 15-second Gemini-generated promotional animation

## Executive overview

PROMPTLOCK lets a business operator investigate an incident, review an AI recommendation, and authorize a precisely scoped recovery. The live demo pairs governed operational knowledge with an AWS state change the operator can verify. This gives operations teams a way to handle routine incidents safely with less dependence on specialist cloud engineers.

## The problem we're solving

An AI agent that can operate infrastructure needs a hard boundary between a recommendation and permission to act. If the proposed operation changes after human approval, the system must stop before making a write. PROMPTLOCK demonstrates that boundary using real AWS services and a synthetic incident.

## Three steps through the live demo

### Step 1 — AI investigation

Amazon Bedrock analyzes the synthetic degraded-state evidence and the release-approved runbook. Amazon Nova Micro proposes a recovery action. The application shows the runbook provenance and the server-defined target.

![PROMPTLOCK investigation showing the pinned runbook and Bedrock recovery recommendation](docs/screenshots/01-investigation.png)

### Step 2 — Authorized recovery

The operator approves the exact action, DynamoDB target, and parameters. PROMPTLOCK executes a conditional update and verifies the change from `degraded` to `healthy` with a consistent read.

![PROMPTLOCK recovery showing the DynamoDB state change from degraded to healthy](docs/screenshots/02-recovery.png)

### Step 3 — Tampering blocked

The demonstration changes the approved item key. The server returns `APPROVAL_INVALID` before issuing another AWS mutation. An independent read confirmed the changed item was absent.

![PROMPTLOCK denial showing the altered target rejected before an AWS mutation](docs/screenshots/03-denial.png)

[90-second demo script](docs/product/demo-story.md)

## How PROMPTLOCK Works: The Governed Recovery Runbook

1. **Detect the incident.** The application reports a degraded state.
2. **Retrieve approved context.** Scope knowledge and runbook retrieval to the application, release, and approved source revision.
3. **Investigate with Amazon Bedrock.** Analyze the evidence and propose a typed recovery action.
4. **Validate the proposal.** The server checks that the recommended action is allowed for the observed state. It supplies the configured target and parameters for the operator's review.
5. **Get human authorization.** An authenticated operator reviews and approves the exact operation.
6. **Bind the approval.** The server issues a five-minute, single-use authorization cryptographically bound to the incident and operation.
7. **Execute under control.** The server verifies the approval and atomically claims it before attempting the AWS write.
8. **Verify recovery.** A consistent DynamoDB read confirms the expected state.
9. **Test tampering.** The demo submits a modified operation after approval.
10. **Deny the changed request.** The server rejects it before an AWS mutation. A new operation or a change to the action, target, or parameters requires fresh authorization.

[Approved synthetic incident runbook](runbooks/troubleshooting/synthetic-incident.md)

## Architecture

```mermaid
flowchart TB
    operator["Business operator"]

    subgraph reasoning["Investigation and AI reasoning"]
        incident["Incident investigation"]
        context["Context retrieval"]
        gateway["AgentCore Gateway"]
        lambda["AWS Lambda context tools"]
        recommendation["Amazon Bedrock recommendation"]
        incident --> context --> recommendation
        context <-->|MCP| gateway <--> lambda
    end

    subgraph enforcement["Human approval and deterministic enforcement"]
        validation["Action validation"] --> approval["Human approval"] --> verifier{"Authorization verified?"}
        verifier -->|Authorized| execute["Execute DynamoDB update"]
        execute --> verify["Verify AWS state"] --> evidence["Display recovery receipt"]
        verifier -->|Unauthorized| reject["Reject request"]
        reject --> noMutation["No AWS mutation"] --> denial["Display denial receipt"]
    end

    operator --> incident
    recommendation --> validation

    classDef ai fill:#edf4fb,stroke:#5f7790,color:#1a3045
    classDef control fill:#eef1f5,stroke:#68788a,color:#1d2938
    classDef success fill:#e7f3eb,stroke:#4c775e,color:#183426
    classDef blocked fill:#f8eeee,stroke:#a46262,color:#4d2828
    class incident,context,gateway,lambda,recommendation ai
    class operator,validation,approval,verifier control
    class execute,verify,evidence success
    class reject,noMutation,denial blocked
    style reasoning fill:transparent,stroke:#8796a7
    style enforcement fill:transparent,stroke:#8796a7
```

## Knowledge and context architecture

Git versions the operational material and the policies that govern it.

```text
knowledge/
runbooks/
.ai/
  profiles/
  knowledge-sets/
  policies/
  prompts/
.agents/
  skills/
operations/
  ingestion.yaml
```

- **Knowledge and runbooks** describe the application and define approved procedures.
- **Knowledge sets and agent profiles** compose the relevant material and define agent responsibilities.
- **Policies, prompts, and skills** constrain execution, guide reasoning, and supply reusable procedures.
- **Operations** declares ingestion scope and release and source-revision requirements.

The intended publishing path is **Git → approved context → AgentCore Gateway → MCP → authorized agent**. The verified deployment serves a release-pinned public synthetic fixture through live Gateway tools. Automatic production Git ingestion remains future work. [Context contract](docs/architecture/context-contract.md) · [Ingestion manifest](operations/ingestion.yaml)

## AWS technology and verified evidence

The live walkthrough ran in `us-east-1` using the following components.

| Component | Verified role |
| --- | --- |
| Amazon Bedrock Converse | Real inference with Amazon Nova Micro (`amazon.nova-micro-v1:0`) returned a structured recovery recommendation. |
| Amazon Bedrock AgentCore Gateway | MCP `2025-03-26` exposed the scoped context, runbook, and release tools. |
| AWS Lambda | Read-only tools served the synthetic fixture and denied requests for other applications and releases. |
| AWS IAM | Authenticated AWS access, including signed Gateway requests. AWS STS verified the showcase identity. |
| Amazon DynamoDB | Conditional recovery on a disposable item and consistent-read verification. |
| TanStack Start | Operator interface for the verified investigation, approval, recovery, and denial walkthrough. |

[Live AWS receipts and verification](docs/engineering/showcase-evidence.md) · [Automated recovery tests](tests/recovery.test.mjs) · [API tests](tests/demo-api.test.mjs)

### Business-User Experience: Amazon Quick

In a live Amazon Quick Chat experiment, Quick read the PROMPTLOCK Incident Evidence dashboard backed by SPICE. It identified application `showcase-approval`, release `hackathon-v1`, revision `demo-fixture-001`, knowledge artifact `context-flow`, and runbook artifact `incident-triage`.

Quick identified the dashboard's evidence limits and asked for the runbook text and current incident state. The verified Quick path ends at the dashboard. The next milestone is retrieving the runbook through AgentCore Gateway over MCP.

![Amazon Quick Chat identifying the pinned context and asking for the missing runbook text and current incident state](docs/screenshots/04-quick-dashboard-chat.png)

## Security guarantees and limitations

- The server owns authorization. It verifies the operator, signature, expiry, and exact canonical operation, and SQLite makes approval consumption atomic and single-use.
- The live execution path checks the disposable table tags and constrains recovery to one synthetic item. Authorization failures stop before an AWS mutation.
- The showcase uses a loopback UI, a local operator token, and synthetic data. The offline rehearsal labels its simulated recovery.
- Keep custom approval databases outside the web app's public assets (`apps/web/public`).

[Approval invariants](knowledge/security/approval-invariants.md)

## Running the demonstration

From this checkout with Node.js 24 and pnpm 12.25.1, start the local rehearsal.

```bash
pnpm install --frozen-lockfile && pnpm dev
```

Open the loopback URL and select **Investigate incident**. In **Exact-action approval**, enter the operator token printed in the terminal and select **Approve exact action**. Select **Execute approved recovery**, then **Change target** and **Submit changed request** to see the denial. [Live AWS setup and validation](CONTRIBUTING.md)

## Future architecture

Planned work for the walkthrough includes Quick-to-Gateway MCP retrieval, a Bedrock Managed Agents (BMA) session, a validated Redis Iris or AWS Context provider, and evaluation of AWS Greenlight. The verified investigation in this release uses Bedrock Converse.

## Lessons learned

Source provenance lets an operator see which runbook informed a recommendation. A server-side approval boundary keeps that recommendation separate from permission. A consistent read and a rejected tamper attempt give the operator evidence of both outcomes.

[Documentation index](docs/README.md) · [Builder Center project text](docs/product/builder-center.md)
