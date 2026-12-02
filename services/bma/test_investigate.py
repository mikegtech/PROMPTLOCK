import io
import json
import os
import sys
import unittest
from types import SimpleNamespace
from unittest.mock import patch

from client import BmaError, GATEWAY_LABEL, collect_turn
from investigate import ACTION, INCIDENT, main, read_request, recommendation, safe_text


RUNBOOK = {
    "id": "incident-triage",
    "kind": "runbook",
    "content": "A degraded demo is eligible for a recovery proposal.",
    "sourceRevision": "demo-fixture-001",
    "releaseId": INCIDENT["releaseId"],
}
TOOLS = {name: f"DemoContext___{name}" for name in ("context_search", "runbook_resolve", "release_inspect")}
SCOPE = {key: INCIDENT[key] for key in ("appId", "releaseId")}
ANSWER = json.dumps({"summary": "Synthetic health is degraded.", "recommendedAction": ACTION})


def event(kind, **fields):
    return SimpleNamespace(model_dump=lambda **_: {"type": f"agent.session.{kind}", **fields})


def tool_event(tool, output, **overrides):
    return event("turn.item.done", item={
        "type": "mcp_call",
        "name": TOOLS[tool],
        "server_label": GATEWAY_LABEL,
        "status": "completed",
        "arguments": json.dumps(SCOPE),
        "output": output,
        "error": None,
        **overrides,
    })


def bma_events(runbook=None, release=None):
    if runbook is None:
        runbook = tool_event("runbook_resolve", {"content": [
            {"type": "text", "text": json.dumps({"results": [RUNBOOK]})},
        ]})
    if release is None:
        release = tool_event("release_inspect", {"structuredContent": {
            **SCOPE, "published": True, "sourceRevision": RUNBOOK["sourceRevision"],
        }})
    return [
        event("created", session={"id": "sess_synthetic"}),
        runbook,
        release,
        event("turn.item.done", item={
            "type": "message", "role": "assistant", "status": "completed", "phase": "final_answer",
            "content": [{"type": "output_text", "text": ANSWER}],
        }),
        event("turn.completed"),
    ]


class InvestigationTests(unittest.TestCase):
    def run_cli(self, request, provider="converse"):
        stdout = io.StringIO()
        stderr = io.StringIO()
        args = ["investigate.py", "--provider", provider]
        with (
            patch.object(sys, "argv", args),
            patch.object(sys, "stdin", io.StringIO(json.dumps(request))),
            patch.object(sys, "stdout", stdout),
            patch.object(sys, "stderr", stderr),
        ):
            status = main()
        return status, stdout.getvalue(), stderr.getvalue()

    def test_cli_emits_one_frozen_recommendation(self):
        request = {**INCIDENT, "state": "degraded", "artifacts": [RUNBOOK]}
        with patch("investigate.converse", return_value=(ANSWER, "test-model", "req-1")) as invoke:
            status, stdout, stderr = self.run_cli(request)
        self.assertEqual((status, stderr, len(stdout.splitlines())), (0, "", 1))
        invoke.assert_called_once_with(request)
        self.assertEqual(json.loads(stdout), {
            "provider": "bedrock-converse", "model": "test-model",
            "summary": "Synthetic health is degraded.", "recommendedAction": ACTION, "invocationRef": "req-1",
        })

    def test_cli_validates_scope_before_invocation(self):
        request = {**INCIDENT, "appId": "out-of-scope", "state": "degraded", "artifacts": []}
        with patch("investigate.converse") as invoke:
            status, stdout, stderr = self.run_cli(request)
        self.assertEqual((status, stdout), (1, ""))
        self.assertIn("outside the synthetic demo scope", stderr)
        invoke.assert_not_called()

    def test_input_projects_contract_fields_and_rejects_sensitive_evidence(self):
        marker = "mock-operator-secret"
        request = {**INCIDENT, "state": "degraded", "artifacts": [{**RUNBOOK, "diagnostic": marker}], "token": marker}
        with patch.dict(os.environ, {"PROMPTLOCK_OPERATOR_TOKEN": marker}):
            with patch.object(sys, "stdin", io.StringIO(json.dumps(request))):
                self.assertEqual(read_request(), {**INCIDENT, "state": "degraded", "artifacts": [RUNBOOK]})
            request["artifacts"][0]["content"] = f"Evidence includes {marker}"
            with patch("investigate.converse") as invoke:
                status, stdout, stderr = self.run_cli(request)
        self.assertEqual((status, stdout), (1, ""))
        self.assertNotIn(marker, stderr)
        invoke.assert_not_called()

    def test_cli_sanitizes_upstream_exception(self):
        request = {**INCIDENT, "state": "degraded", "artifacts": []}
        with patch("investigate.converse", side_effect=RuntimeError("private provider details")):
            self.assertEqual(
                self.run_cli(request),
                (1, "", "investigation failed: converse request or response failed\n"),
            )

    def test_recommendation_rejects_wrong_action_and_authority_fields(self):
        for answer, state in [
            ({"summary": "Healthy", "recommendedAction": ACTION}, "healthy"),
            ({"summary": "Degraded", "recommendedAction": "unknown"}, "degraded"),
            ({"summary": "Degraded", "recommendedAction": ACTION, "approvalId": "spoofed"}, "degraded"),
        ]:
            with self.subTest(answer=answer), patch(
                "investigate.converse", return_value=(json.dumps(answer), "test-model", "req-1"),
            ):
                request = {**INCIDENT, "state": state, "artifacts": [RUNBOOK]}
                self.assertEqual(self.run_cli(request), (
                    1, "", "investigation failed: model returned an invalid recommendation\n",
                ))

    def test_healthy_recommendation_can_omit_invocation_reference(self):
        self.assertEqual(
            recommendation('{"summary":"Healthy","recommendedAction":"none"}', "healthy", "bedrock-converse", "m", None),
            {"provider": "bedrock-converse", "model": "m", "summary": "Healthy", "recommendedAction": "none"},
        )

    def test_bma_without_configuration_fails_before_inference(self):
        names = ("BMA_RUNTIME_ARN", "BMA_SESSION_ROLE_ARN", "AGENTCORE_GATEWAY_ARN")
        request = {**INCIDENT, "state": "degraded", "artifacts": [RUNBOOK]}
        with patch.dict(os.environ, dict.fromkeys(names, "")), patch("client.discover_gateway") as discover:
            status, stdout, stderr = self.run_cli(request, "bma")
        self.assertEqual((status, stdout), (1, ""))
        self.assertIn("configure BMA_RUNTIME_ARN", stderr)
        discover.assert_not_called()


class BmaEvidenceTests(unittest.TestCase):
    def test_accepts_completed_turn_with_matching_provider_tool_results(self):
        self.assertEqual(
            collect_turn(bma_events(), SCOPE, TOOLS, safe_text),
            (ANSWER, "sess_synthetic"),
        )

    def test_rejects_model_answer_with_missing_mismatched_or_failed_gateway_evidence(self):
        events = bma_events()
        for invalid in [
            events[:1] + events[2:],
            bma_events(release=tool_event("release_inspect", {
                **SCOPE, "published": True, "sourceRevision": "another-revision",
            })),
            bma_events(release=tool_event("release_inspect", {
                **SCOPE, "published": True, "sourceRevision": RUNBOOK["sourceRevision"],
            }, server_label="another-server")),
            bma_events(runbook=tool_event("runbook_resolve", {"results": [RUNBOOK]}, error="failed")),
            bma_events(runbook=tool_event(
                "runbook_resolve", {"results": [RUNBOOK]}, arguments={**SCOPE, "appId": "another-app"},
            )),
            events[:1] + [events[3], events[1], events[2], events[4]],
        ]:
            with self.subTest(), self.assertRaisesRegex(BmaError, "matching Gateway evidence"):
                collect_turn(invalid, SCOPE, TOOLS, safe_text)

    def test_rejects_incomplete_or_failed_turn(self):
        events = bma_events()
        for terminal in [[], [event("turn.failed")], [event("turn.cancelled")]]:
            with self.subTest(terminal=terminal), self.assertRaises(BmaError):
                collect_turn(events[:-1] + terminal, SCOPE, TOOLS, safe_text)
