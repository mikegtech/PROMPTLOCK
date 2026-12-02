# PROMPTLOCK recovery console

The TanStack Start console runs the six-step incident demonstration through the coordinator's server API. It shows the current execution mode, the investigation provider, the release context, the exact approved action, and the result of submitting a changed request.

## Run the console

See the repository's [demo](../../README.md) for setup. The app listens on `http://127.0.0.1:3000` in development and preview. Enter the server-configured demo operator token when reviewing the exact plan. It is held in memory until the changed request is checked or the page is closed.

The official TanStack CLI generated the blank React/Vite scaffold with pnpm and without ESLint. Start's server route delegates GET and POST to `integration/demo-api.ts` using the shared browser contract. The app receives the exact plan's display target and digest from the server, while the server owns authorization and execution.

## Related

- [Demo integration contract](../../docs/engineering/demo-contract.md)
- [Quick integration](../quick/README.md)
