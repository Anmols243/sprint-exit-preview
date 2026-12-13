# Contributing to Sprint Exit

Use a topic branch for a proposed change and start with the [architecture](docs/architecture.md) and [supported scope](README.md#supported-scope). Match the existing commit subjects such as `fix:` and `docs:`. Follow the TypeScript conventions in the touched module and keep scoped examples and tests beside the existing ones.

Before opening a pull request:

- Run the [development commands](docs/development.md). CI runs `npm ci`, `npm run typecheck`, `npm test` and `npm run build:status`.
- Run `git diff --check`. For a Forge-facing change, build the Frame before `forge lint --environment production`.
- Describe the behavior, test evidence and remaining limits. Update the [permissions](docs/permissions.md) if the manifest scopes change. Keep historical results and new observations distinguishable.
- Use disposable Jira data for live trials. Keep credentials, signed links and private Jira material out of the PR.
