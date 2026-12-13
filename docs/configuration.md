# Configuration

| Setting | Source | Current value or behavior |
| --- | --- | --- |
| Local Node and npm | [.nvmrc](../.nvmrc), [package.json](../package.json) | Node 24 and npm 11. |
| Forge runtime and app identity | [manifest.yml](../manifest.yml) | Node.js 24, ARM64, 256 MB. Keep the existing app ID for this app. |
| Resources | [manifest.yml](../manifest.yml), [package.json](../package.json) | The Jira project page uses the native UI Kit entry point. Run the status build to produce the Frame resource at `dist/status-frame`. |
| Capture limits | [capture.ts](../src/jira/capture.ts) | The capture defines a 100-request budget and a 200-visible-issue limit. |
| Preview write locks | [write-lock.ts](../src/previews/write-lock.ts), [manifest.yml](../manifest.yml) | Custom Entity `preview-write-lock`: random token and ISO acquisition time; reclaim only after 60 seconds using conditional replacement; token-conditional release. No TTL. The production index was active at the v3.5.0 deployment. |
| Saved preview limits | [snapshots.ts](../src/previews/snapshots.ts) | The snapshot guard is 240 KiB. |
| Local browser check | [status-frame-browser.mjs](../tests/status-frame-browser.mjs) | Set `CHROMIUM_PATH` to an installed Chromium or Edge executable. |
| Optional development fixture | [Site B validation](../src/site-b-validation.ts) | `SITE_B_SECOND_FIXTURE` registers a second fixture in the development validation resolver. The production resolver does not read it. |

See the [optional variable reference](../.env.example). The app and browser test read process environment values, so set them in the invoking shell or the appropriate development environment.

The manifest declares no Forge remotes or external egress permissions. See [permissions](permissions.md) for the rationale for each granted scope and the [quick start](quick-start.md) for Jira fixture configuration.
