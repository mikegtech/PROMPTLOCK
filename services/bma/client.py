"""Investigate through a BMA preview session and verify its Gateway tool results."""
from importlib.util import module_from_spec, spec_from_file_location
import json
import os
from pathlib import Path
import re


GATEWAY_LABEL = "portfolio_context"
BMA_MODEL = "openai.gpt-5.6-luna"
SESSION_PREFIX = "agent.session."


class BmaError(Exception):
    """A fixed BMA diagnostic safe to write to stderr."""


def bma_config():
    names = ("BMA_RUNTIME_ARN", "AGENTCORE_GATEWAY_ARN", "BMA_SESSION_ROLE_ARN")
    runtime, gateway, role = (os.getenv(name, "") for name in names)
    if not all((runtime, gateway, role)):
        raise BmaError("configure BMA_RUNTIME_ARN, AGENTCORE_GATEWAY_ARN and BMA_SESSION_ROLE_ARN")

    arn = r"arn:aws:bedrock-agentcore:([a-z0-9-]{1,20}):(\d{12}):"
    runtime_match = re.fullmatch(arn + r"runtime/[A-Za-z0-9_-]+", runtime)
    gateway_match = re.fullmatch(arn + r"gateway/([a-z0-9-]{1,52}-[a-z0-9]{10})", gateway)
    role_match = re.fullmatch(r"arn:aws:iam::(\d{12}):role/[A-Za-z0-9_+=,.@/-]+", role)
    if not all((runtime_match, gateway_match, role_match)):
        raise BmaError("invalid BMA Runtime, Gateway or session role configuration")
    region, account = runtime_match.groups()
    gateway_region, gateway_account, gateway_id = gateway_match.groups()
    if (gateway_region, gateway_account, role_match[1]) != (region, account, account):
        raise BmaError("BMA resources must share the Runtime account and Region where applicable")
    if os.getenv("AWS_REGION") not in (None, "", region):
        raise BmaError("AWS_REGION must match the BMA Runtime Region")
    return runtime, gateway, role, gateway_id, region


def discover_gateway(aws_session, gateway_id, region):
    # Reuse Lane C's signed discovery in the integrated checkout.
    gateway_path = Path(__file__).resolve().parents[1] / "context-tools" / "gateway.py"
    spec = spec_from_file_location("promptlock_context_gateway", gateway_path)
    gateway_module = module_from_spec(spec)
    spec.loader.exec_module(gateway_module)
    url = f"https://{gateway_id}.gateway.bedrock-agentcore.{region}.amazonaws.com/mcp"
    credentials = aws_session.get_credentials().get_frozen_credentials()
    gateway = gateway_module.Gateway(url, region, credentials)
    gateway.initialize()
    return gateway.discover_tools()


def parse_object(value):
    if isinstance(value, str):
        try:
            value = json.loads(value)
        except (ValueError, RecursionError):
            return {}
    return value if isinstance(value, dict) else {}


def tool_payload(value):
    output = parse_object(value)
    if output.get("isError") or output.get("error"):
        return {}
    if "structuredContent" in output:
        return parse_object(output["structuredContent"])
    if "content" in output:
        blocks = output["content"]
        if not isinstance(blocks, list) or len(blocks) != 1:
            return {}
        block = parse_object(blocks[0])
        return parse_object(block.get("text")) if block.get("type") == "text" else {}
    return output


def gateway_result(item, scope):
    if (
        item.get("type") != "mcp_call"
        or item.get("server_label") != GATEWAY_LABEL
        or item.get("status") != "completed"
        or item.get("error")
    ):
        return {}
    args = parse_object(item.get("arguments"))
    if any(args.get(key) != value for key, value in scope.items()):
        return {}
    return tool_payload(item.get("output"))


def runbook_revisions(payload, scope, safe_text):
    records = payload.get("results")
    if not isinstance(records, list):
        return set()
    return {
        record["sourceRevision"] for record in records
        if isinstance(record, dict)
        and record.get("kind") == "runbook"
        and record.get("releaseId") == scope["releaseId"]
        and record.get("appId", scope["appId"]) == scope["appId"]
        and record.get("classification", "public") == "public"
        and safe_text(record.get("sourceRevision"))
        and safe_text(record.get("id"))
        and safe_text(record.get("content"))
    }


def collect_turn(events, scope, tools, safe_text):
    session_id = None
    runbook_sources = set()
    release_sources = set()
    answer = None
    for event in events:
        data = event.model_dump(mode="json", warnings=False)
        kind = data["type"].removeprefix(SESSION_PREFIX)
        if kind == "created":
            session_id = (data.get("session") or {}).get("id")
        if kind in ("error", "turn.failed", "turn.cancelled"):
            raise BmaError("BMA turn failed or was cancelled")
        if kind == "turn.completed":
            if not safe_text(session_id) or not re.fullmatch(r"sess_[A-Za-z0-9_-]+", session_id):
                raise BmaError("BMA turn is missing a session reference")
            if not answer:
                raise BmaError("BMA turn is missing a recommendation backed by matching Gateway evidence")
            return answer, session_id
        if kind != "turn.item.done":
            continue

        item = data["item"]
        name = item.get("name")
        if name == tools["runbook_resolve"]:
            runbook_sources.update(runbook_revisions(gateway_result(item, scope), scope, safe_text))
        elif name == tools["release_inspect"]:
            release = gateway_result(item, scope)
            if (
                all(release.get(key) == value for key, value in scope.items())
                and release.get("published") is True
                and safe_text(release.get("sourceRevision"))
            ):
                release_sources.add(release["sourceRevision"])
        elif (
            item.get("type") == "message"
            and item.get("role") == "assistant"
            and item.get("status") == "completed"
            and item.get("phase") != "commentary"
        ):
            answer = None
            if runbook_sources & release_sources:
                answer = "".join(
                    block["text"] for block in item["content"] if block.get("type") == "output_text"
                )
    raise BmaError("BMA stream ended before the turn completed")


def managed_agent(request, instructions, model, safe_text):
    runtime, gateway, role, gateway_id, region = bma_config()

    import boto3
    from aws_bedrock_token_generator import provide_token
    from openai import APIStatusError, OpenAI

    try:
        tools = discover_gateway(boto3.Session(), gateway_id, region)
    except Exception:
        raise BmaError("Gateway discovery failed for MCP 2025-03-26 and the demo tools") from None

    scope = {key: request[key] for key in ("appId", "releaseId")}
    incident = {key: request[key] for key in ("incidentId", "appId", "releaseId", "state")}
    prompt = (
        f"Investigate {json.dumps(incident)}. Retrieve context from {tools['context_search']}, "
        f"{tools['runbook_resolve']} and {tools['release_inspect']} using {json.dumps(scope)}. "
        "Use the resolved runbook and published release from the same revision to ground your answer."
    )
    try:
        with OpenAI(
            api_key=lambda: provide_token(region=region),
            base_url=f"https://bedrock-mantle.{region}.api.aws/openai/v1",
            timeout=30,
            max_retries=0,
        ) as client:
            with client.beta.agents.sessions.create(
                agent={
                    "model": model,
                    "instructions": instructions + " Use only the read-only context tools for lookups.",
                    "tools": [{"type": "mcp", "server_label": GATEWAY_LABEL, "connector_id": gateway}],
                },
                environment={
                    "type": "aws_bedrock_agentcore",
                    "runtime_arn": runtime,
                    "runtime_qualifier": "DEFAULT",
                    "workspace_directory": "/home/app/workspace",
                    "capability_directories": ["/opt/bma/plugins"],
                },
                input=prompt,
                stream=True,
                extra_body={"role_arn": role},
            ) as events:
                text, session_id = collect_turn(events, scope, tools, safe_text)
    except APIStatusError as error:
        status = error.status_code
        if status in (401, 403):
            raise BmaError(f"BMA access denied (HTTP {status})") from None
        raise BmaError("BMA session request failed") from None
    return text, model, session_id
