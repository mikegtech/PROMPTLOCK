"""BMA preview context-tool smoke test. No AWS provisioning or mutation.

Use AFTER deploying AWS's official environment-python-bma Runtime template and
an authorized AgentCore Gateway with three read-only context tools.
"""
import argparse
import json
import os

from aws_bedrock_token_generator import provide_token
from openai import OpenAI


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--runtime", default=os.getenv("BMA_RUNTIME_ARN"), required=False)
    parser.add_argument("--gateway", default=os.getenv("AGENTCORE_GATEWAY_ARN"), required=False)
    parser.add_argument("--role-arn", default=os.getenv("BMA_SESSION_ROLE_ARN"), required=False)
    parser.add_argument("--model", default=os.getenv("BMA_MODEL_ID", "openai.gpt-5.6-luna"))
    parser.add_argument("--raw", action="store_true")
    args = parser.parse_args()
    if not all((args.runtime, args.gateway, args.role_arn)):
        parser.error("BMA_RUNTIME_ARN, AGENTCORE_GATEWAY_ARN, BMA_SESSION_ROLE_ARN required")
    region = args.runtime.split(":")[3]
    instructions = (
        "You are a read-only incident investigator. Before offering a proposal, "
        "use AgentCore Gateway tools to retrieve the approved runbook and current release "
        "for application showcase-approval / hackathon-v1. Include sourceRevision. "
        "Do not execute, approve, or authorize any AWS mutation."
    )
    agent = {
        "model": args.model,
        "instructions": instructions,
        "tools": [{
            "type": "mcp",
            "server_label": "portfolio_context",
            "connector_id": args.gateway,
        }],
    }
    with OpenAI(
        api_key=lambda: provide_token(region=region),
        base_url=f"https://bedrock-mantle.{region}.api.aws/openai/v1",
    ) as client:
        events = client.beta.agents.sessions.create(
            agent=agent,
            environment={
                "type": "aws_bedrock_agentcore",
                "runtime_arn": args.runtime,
                "runtime_qualifier": "DEFAULT",
                "workspace_directory": "/home/app/workspace",
                "capability_directories": ["/opt/bma/plugins"],
            },
            input=(
                "List available Gateway tools, then call runbook_resolve and "
                "release_inspect for showcase-approval release hackathon-v1. "
                "Explain in two sentences what the runbook permits; do not mutate resources."
            ),
            stream=True,
            extra_body={"role_arn": args.role_arn},
        )
        with events:
            for event in events:
                data = event.model_dump(mode="json", warnings=False)
                kind = data.get("type", "")
                if args.raw or "mcp_call" in kind or "error" in kind:
                    print(json.dumps(data, default=str), flush=True)
                elif kind.endswith("output_text.delta"):
                    print(data.get("delta", ""), end="", flush=True)
                if kind.endswith(("completed", "failed", "cancelled")):
                    break


if __name__ == "__main__":
    main()
