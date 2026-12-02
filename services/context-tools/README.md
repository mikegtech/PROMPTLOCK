# Release-pinned context

PROMPTLOCK exposes `context_search`, `runbook_resolve`, and `release_inspect` for `showcase-approval` at `hackathon-v1`. The local resolver and the AgentCore Gateway Lambda target serve the same public synthetic fixture. The fixture pins the repository's incident runbook and context architecture to the starter commit and returns their revision, application, release, and public classification. `release_inspect` reports the fixture publication and `deployed: false`.

## Use the local fixture

```ts
import { resolveDemoContext } from './services/context-tools/src/handler.ts';

const evidence = resolveDemoContext('runbook_resolve', {
  appId: 'showcase-approval',
  releaseId: 'hackathon-v1',
});
```

Use the `local-fixture` transport label for these results. The resolver rejects other applications and releases before reading any artifact. The Lambda requires `PROMPTLOCK_CONTEXT_MODE=demo`.

## Connect an isolated AgentCore Gateway

Reuse the authorized showcase Lambda and Gateway when available. For a dedicated deployment, build the context package from the repository root with Node 24 and Python 3.

```bash
node services/context-tools/build-lambda.mjs /tmp/promptlock-context-demo.zip
```

Use the Lambda runtime `nodejs24.x` and handler `handler.handler`. Set `PROMPTLOCK_CONTEXT_MODE=demo` on the Lambda. The Lambda execution role requires the `lambda.amazonaws.com` trust principal and can run the fixture with zero AWS data permissions.

Register the Lambda with an `AWS_IAM` MCP Gateway configured for `2025-03-26`. Grant the Gateway role `lambda:InvokeFunction` on the chosen Lambda only. In its trust policy, restrict `bedrock-agentcore.amazonaws.com` to the showcase account and the authorized Gateway ARN. Give callers `bedrock-agentcore:InvokeGateway` on that same Gateway. Use [the AWS Gateway trust and Lambda permission reference](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-prerequisites-permissions.html).

Derive the target configuration from the checked-in tool schema. Supply the already authorized Lambda ARN and Gateway ID in the shell.

```bash
jq --arg arn "$LAMBDA_ARN" '{mcp: {lambda: {lambdaArn: $arn, toolSchema: .}}}' \
  services/context-tools/tools.json > /tmp/promptlock-context-target.json
aws bedrock-agentcore-control create-gateway-target \
  --profile showcase --region us-east-1 \
  --gateway-identifier "$GATEWAY_ID" --name PromptlockContext \
  --target-configuration file:///tmp/promptlock-context-target.json \
  --credential-provider-configurations '[{"credentialProviderType":"GATEWAY_IAM_ROLE"}]' \
  --query status --output text
```

When the target reaches `READY`, run the signed read check with `boto3` installed and the authorized Gateway MCP URL in `AGENTCORE_GATEWAY_URL`.

```bash
AWS_PROFILE=showcase AWS_REGION=us-east-1 python3 services/context-tools/gateway.py --verify-denials
```

The check verifies the negotiated version, the three prefixed tools, exact fixture provenance and content, and wrong-scope rejection. The result labels the transport `agentcore-gateway` and the underlying release provider `synthetic-fixture`. Configure BMA with the validated Gateway ARN as its MCP `connector_id` when the preview session and Runtime are available.

## Related

- [Context contract](../../docs/architecture/context-contract.md)
- [Integration contract](../../docs/engineering/demo-contract.md)
- [AgentCore Lambda targets](https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/gateway-add-target-lambda.html)
