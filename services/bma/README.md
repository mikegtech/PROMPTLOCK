# Lane B — Bedrock Managed Agents integration

Use the AWS-documented **`environment-python-bma` template** for AgentCore Runtime rather than copying private internals into this repository. The official tutorial generates a lifecycle server, Dockerfile, CDK, policies, and BMA SDK client. It is still a *preview*.

## Runnable smoke test (after provisioning)

This repository includes `client.py`, a **read-only BMA Gateway smoke test** derived from the documented preview SDK shape. It has not been executed against your AWS account.

```bash
cd services/bma
uv run --project . client.py --raw
```

The client requires `BMA_RUNTIME_ARN`, `BMA_SESSION_ROLE_ARN`, and `AGENTCORE_GATEWAY_ARN` from server-side environment variables (or equivalent flags). It performs no AWS mutation and uses the session role to invoke the Gateway. If tools are not discovered, verify Gateway MCP `2025-03-26` support and IAM session-role permissions.

## Preflight

1. Confirm account/region preview access and a Bedrock Managed Agents model (the AWS tutorial shows `openai.gpt-5.6-luna`; do not assume universal access).
2. Confirm **BMA client identity**, **BMA session role**, and **AgentCore Runtime execution role** are different appropriately scoped principals, including scoped `iam:PassRole`.
3. Deploy using the AWS template and run a minimal session first.
4. Attach the AgentCore Gateway to the BMA session via `agent.tools=[{"type":"mcp","server_label":"portfolio_context","connector_id":"<gateway ARN>"}]`.
5. Verify Gateway supports MCP version **`2025-03-26`**, and record actual discovered `context_search`, `runbook_resolve`, and `release_inspect` tools (visible names include target prefixes).
6. In the agent instruction, require context lookup for `showcase-approval` / `hackathon-v1` *before* proposing the recovery. Never grant the agent production mutation credentials.

```python
# Fragment only; pass in the AWS official tutorial's client.beta.agents session flow.
agent = {
    "model": "<authorized BMA model>",
    "instructions": (
        "Read approved synthetic runbook context for showcase-approval release hackathon-v1 "
        "through the AgentCore Gateway before proposing a recovery. "
        "Do not execute AWS mutations or approve your own plan. Include provenance."
    ),
    "tools": [{"type": "mcp", "server_label": "portfolio_context", "connector_id": gateway_arn}],
}
# The official tutorial also sets `environment={type:'aws_bedrock_agentcore', ...}`
# and passes the *session* role via `extra_body={'role_arn': role_arn}`.
```

Reference: https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-get-started-bma.html

**Fallback:** if BMA cannot create a real session, use a real Bedrock Converse invocation for diagnosis, retaining the same server-side approval check. Label this accurately in the UI and submission.
