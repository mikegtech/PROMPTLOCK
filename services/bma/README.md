# Bedrock investigation

`investigate.py` reads one synthetic incident with release-pinned evidence from stdin and writes one recommendation to stdout. Provider and invocation metadata come from the selected AWS API. The demo API owns fallback selection and approval.

## Bedrock Converse

Run from the repository root with a profile authorized to invoke the model.

```bash
AWS_PROFILE=showcase AWS_REGION=us-east-1 \
  uv run --no-project --python 3.12 --with 'boto3>=1.39.0' \
  python services/bma/investigate.py --provider converse < incident.json
```

Use the request shape in the [demo integration contract](../../docs/engineering/demo-contract.md) for `incident.json`. The default model is `amazon.nova-micro-v1:0`. Set `BEDROCK_MODEL_ID` to a Converse model ID or inference profile ID to override it.

## Bedrock Managed Agents preview

Use an existing preview-enabled Region, an AgentCore Runtime deployed from the AWS `environment-python-bma` template, an IAM-authenticated AgentCore Gateway exposing the three demo context tools, and a scoped BMA session role. Supply their ARNs server-side through `BMA_RUNTIME_ARN`, `AGENTCORE_GATEWAY_ARN`, and `BMA_SESSION_ROLE_ARN`. Set `AWS_PROFILE` and set `AWS_REGION` to the Runtime Region. The default `BMA_MODEL_ID` is `openai.gpt-5.6-luna`. [AWS Runtime template and session setup](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/runtime-get-started-bma.html).

```bash
uv run --project services/bma --python 3.12 \
  python services/bma/investigate.py --provider bma < incident.json
```

BMA mode uses the integrated context service's signed Gateway client to negotiate MCP `2025-03-26` and discover the catalog under the selected AWS profile. BMA uses its session role to call the Gateway through `connector_id`. The session must finish with a recommendation and completed tool results for a runbook and a published release at the same source revision. The invocation reference is the BMA session ID. An unsuccessful investigation exits with a sanitized error on stderr.

## Local tests

```bash
python3 -m unittest discover -s services/bma
```

## Related

- [Release-pinned context](../context-tools/README.md)
- [Amazon Nova Converse](https://docs.aws.amazon.com/nova/latest/userguide/using-converse-api.html)
