# Development

Use Node.js 24 with npm 11 as declared in [package.json](../package.json). Run the following from the app checkout.

```sh
node --version
npm --version
npm ci
npm run typecheck
npm test
npm run build:status
```

The [CI workflow](../.github/workflows/ci.yml) runs installation and the last three checks on pushes and pull requests. The status build packages the Forge Frame under `dist/status-frame`. The rest of the app uses the source entry points declared in [manifest.yml](../manifest.yml).

Start with the [architecture overview](architecture.md) for source paths. To debug a fixture or outcome locally, start with the [test guide](testing.md). For a live reproduction on a disposable Jira site, use the [quick start](quick-start.md) and keep the observed results separate from mocked evidence.
