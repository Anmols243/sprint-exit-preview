# Project Documentation Index

Sprint Exit is an existing Forge app. The manifest, source, tests, CI, and release evidence establish current behavior. The judge protocol records the evaluation intent and thresholds.

| PDI item | State | Document or reason |
| --- | --- | --- |
| README | ✓ | [README](../README.md) |
| Contributing | ✓ | [Contributing](../CONTRIBUTING.md) and [development commands](development.md) |
| Environment example | ✓ | [Optional variable reference](../.env.example) and [configuration](configuration.md) |
| License | N/A | No license has been selected in the repo or supplied for this audit. |
| PRD | ✓ | [Product requirements](planning/PRD.md) |
| Roadmap | ✓ | [Implementation and evidence sequence](planning/ROADMAP.md) |
| Test plan | ✓ | [Existing test guide and release test plan](testing.md) |
| System design RFC | ✓ | [Existing architecture guide with system design](architecture.md) |
| HTTP API spec | N/A | This app has Forge Bridge resolver functions and consumes Jira REST. It exposes no app-owned HTTP API. |
| Database schema | N/A | No separate database or database migrations. [Storage layout](architecture.md#system-design) documents Forge KVS and the Custom Entity. |
| Threat model | ✓ | [Threat model](architecture/THREAT_MODEL.md) |
| ADR template | ✓ | [Decision template](adr/000-template.md) |
| Stack ADR | ✓ | [Forge stack decision](adr/001-tech-stack-selection.md) |
| Runbook | ✓ | [Release and troubleshooting runbook](ops/RUNBOOK.md) |
| Documentation index | ✓ | [Project index](PROJECT_DOCUMENTATION_INDEX.md) and [reader guide](README.md) |

## Existing user and evidence guides

- [Quick start](quick-start.md) and [judge setup](judge-setup.md) cover installation, supported fixtures and the reproducibility trial.
- [Permissions](permissions.md) maps each manifest scope to evidence.
- [Native results](native-results.md) preserves observed outcomes, exclusions and open trials.
- [Release evidence](release-evidence.md) records the deployment and distinguishes development deletion evidence from production availability.

## Open questions

Which open [live checks](testing.md#open-questions) will get an operator and a disposable fixture? Who will approve the pending public [privacy wording](release-evidence.md#production-v350--2026-12-13) and validate the [operational recovery path](ops/RUNBOOK.md#open-questions)?
