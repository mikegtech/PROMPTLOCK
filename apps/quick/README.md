# Amazon Quick investigation

The `showcase` preflight did not find an Amazon Quick account subscription in the checked Regions. Connector access did not verify. The [TanStack Start console](../web/README.md) is the available demo experience.

## Configure read-only evidence

An Amazon Quick Enterprise workspace and an approved remote MCP endpoint are required. Quick's MCP connector supports user OAuth or service authentication. Use an authorized OAuth connector path for Quick and keep the Gateway's IAM authorization for AWS callers. The Quick MCP setup does not list SigV4 as a connector authentication method. [Amazon Quick MCP integration](https://docs.aws.amazon.com/quick/latest/userguide/mcp-integration.html)

1. Open Quick **Connectors** and select **Model Context Protocol (MCP)** under **Create for your team**. Enter the authorized remote endpoint and configure its OAuth credentials in Quick.
2. Review discovered actions. Enable only `context_search`, `runbook_resolve`, and `release_inspect`. Gateway tool names may include a target prefix.
3. Ask Quick to resolve the runbook for `showcase-approval` on `hackathon-v1`. Show the source revision and release in the answer. Verify that a different application produces a denial.
4. Open the recovery console for operator approval and recovery. Keep the operator token out of Quick prompts and connector inputs.

Do not publish the console's approval or execution endpoints as Quick actions. The operator approval is bound to the exact plan displayed in the console.

## Related

- [Context contract](../../docs/architecture/context-contract.md)
- [Gateway target schema](../../services/context-tools/tools.json)
- [Recovery console](../web/README.md)
