# Run and validate PROMPTLOCK

## Local rehearsal

Use Node.js 24 and pnpm 12.25.1. From a checkout of the demo branch run `pnpm install --frozen-lockfile && pnpm dev`. Corepack can supply the pinned package manager with `corepack pnpm`.

Open the loopback URL printed by Vite. Enter the local operator token from the launch terminal when prompted. The default uses a synthetic local context fixture, deterministic recommendation, and a SQLite health row. To repeat the workflow with a fresh row, stop the server and launch with `PROMPTLOCK_APPROVAL_DB=.promptlock/rehearsal-2.sqlite pnpm dev`. The key and database live under the ignored `.promptlock/` directory by default.

## Showcase mode

Use the `showcase` SSO profile and `us-east-1`. Sign in locally with `aws sso login --profile showcase` if your session has expired. Use Python 3.12 with `boto3` for live investigation and Gateway reads. An isolated environment can be set up with `uv venv --python 3.12 .venv` and `uv pip install --python .venv/bin/python 'boto3>=1.39.0'`. Put the absolute interpreter path in `PROMPTLOCK_PYTHON`.

The live target is one on-demand DynamoDB table with string key `pk`, the `incident#showcase-health` synthetic item, and `state` of `degraded` or `healthy`. The existing showcase table carries the `Project=PROMPTLOCK`, `Environment=showcase`, `Purpose=synthetic-recovery`, and `Disposable=true` tags. Check it before enabling live execution:

```bash
.venv/bin/python operations/showcase-state.py
```

In an ignored `.env` or server environment, use `AWS_PROFILE=showcase`, `AWS_REGION=us-east-1`, `PROMPTLOCK_MODEL_MODE=converse`, and the exact `PROMPTLOCK_TARGET_ARN` for the checked table. Set `AGENTCORE_GATEWAY_URL` to the verified IAM-authenticated Gateway endpoint to retrieve synthetic context through AWS. The [context tools guide](services/context-tools/README.md) describes the Lambda and signed MCP verification. The [BMA guide](services/bma/README.md) covers the preview Runtime and separate session role.

Launch `pnpm dev`, enter the operator token to investigate with live AWS providers, and follow the [90-second script](docs/product/demo-story.md). For a second live rehearsal, first use `.venv/bin/python operations/showcase-state.py --reset` from the authenticated operator terminal. This explicitly re-arms just the tagged synthetic row for the demo.

In live use, keep `PROMPTLOCK_OPERATOR_TOKEN` separate from `PROMPTLOCK_APPROVAL_SECRET`. The demo server binds to loopback. Keep both values, the AWS resource ARN, and the Gateway URL in server-side configuration.

## Validation and review

```bash
pnpm check:scaffold
pnpm test
pnpm typecheck
pnpm build
```

Use the designated lane branch and worktree. Keep shared contracts and lockfiles with the integration PR, and use reviewed PRs to deliver changes to `main`.

## Related

- [PROMPTLOCK](README.md)
- [Documentation](docs/README.md)
