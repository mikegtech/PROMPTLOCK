# PROMPTLOCK

**When the prompt changes, the permission dies.**

PROMPTLOCK investigates a synthetic AWS incident, shows the operator exactly what the agent recommends, and binds approval to one action on one resource. Changing the item key makes the same approval unusable for the changed request.

![PROMPTLOCK verifies a DynamoDB recovery and denies an altered request](docs/screenshots/03-denial.png)

[Investigation](docs/screenshots/01-investigation.png) · [Verified recovery](docs/screenshots/02-recovery.png) · [Tamper denial](docs/screenshots/03-denial.png)

## Locky concept trailer

[Watch the 15-second Locky concept trailer](docs/media/promptlock-locky-trailer.mp4). Gemini generated this promotional animation. The screenshots above document the real AWS demonstration.

## Try it

From this checkout with Node 24 and pnpm 12:

```bash
pnpm install --frozen-lockfile && pnpm dev
```

Open the displayed local URL and use the operator token printed in the terminal. The default rehearsal uses a labeled local simulation. The [showcase setup](CONTRIBUTING.md) connects the same workflow to Bedrock, Gateway, and the disposable DynamoDB row.

## Verified showcase

The live AWS run used `us-east-1`.

| Capability | Status | Verified behavior |
|---|---|---|
| Amazon Bedrock inference | **LIVE · BMA fallback** | The Converse API invoked Amazon Nova Micro (`amazon.nova-micro-v1:0`) and returned a structured recovery recommendation. |
| AgentCore Gateway + AWS Lambda | **LIVE** | An IAM-authenticated MCP `2025-03-26` Gateway served three read-only tools. The backing dataset is the public synthetic fixture pinned to `hackathon-v1` / `demo-fixture-001`. Wrong applications and releases were denied. |
| Amazon DynamoDB recovery | **LIVE** | One conditional `UpdateItem` changed the exact health marker from `degraded` to `healthy`. A consistent read confirmed the result. |
| Exact-action approval | **LIVE** | An authenticated operator issued a five-minute HMAC-bound ticket. SQLite atomically consumed it before the AWS write. Altered requests and replays were denied. |
| Amazon Quick | **NOT IMPLEMENTED** | No Quick subscription was found in the checked Regions. TanStack Start served the complete workflow. |
| Amazon Bedrock Managed Agents | **NOT IMPLEMENTED LIVE** | The preview API reported that BMA was unavailable to the account. A preview client is in the repo. The live recommendation came from Converse. |

## How the approval works

The Gateway retrieves scoped evidence and the model recommends a typed action. The server builds the executable plan from the configured disposable resource. The approval verifier checks the operator token, exact incident, action, resource, and arguments. It verifies the signature, checks expiry, and claims the approval once before calling the write adapter. In the live run, a changed item key returned `APPROVAL_INVALID` with zero mutation calls. An independent AWS read confirmed the changed item was absent.

[90-second walkthrough](docs/product/demo-story.md) · [Live verification](docs/engineering/showcase-evidence.md) · [Builder Center project text](docs/product/builder-center.md) · [Documentation](docs/README.md)
