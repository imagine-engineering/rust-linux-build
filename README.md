# Rust Linux Build

Rust Linux Build is a public GitHub Pages dashboard for the Kernel, Server, and Desktop workstreams. Its totals describe the approved snapshot. Each workstream can be selected independently, and the URL preserves the active filters.

## Status and sources

| Field | Authority |
| --- | --- |
| Task scope and ownership | Kernel milestone manifests and task specs, the Server task spec, and the Desktop milestone registry and task spec. Roll up distinct task IDs. Milestones are grouping records. |
| Implemented | Reviewed implementation evidence matching the task and its committed deliverable or admitted completion receipt. The claim applies to the task's scope. |
| In progress | A current work order, active assignment, or reviewed checkpoint showing actual work on the task. |
| To do | The task spec records pending work and the evidence review finds no later implementation or activity record. |
| Status unclear | Records disagree, a completion marker lacks corroborating evidence, or the scope or recency cannot be reconciled. |
| Blocked | An explicit, current blocker from the task owner or evidence handoff. It can accompany To do, In progress, or Status unclear. |
| Design | Design readiness decisions recorded independently of implementation stage, formal verification, and checks. |
| Formal verification (Anneal) | Primary verification category backed exclusively by `task.anneal` (tasks with no Anneal record map to `Not run`). Uses `Not run`, `Verified (all scopes)`, `Partially verified`, `Pending evidence`, `Stale evidence`, `Failed`, `Unsupported`, and `Deferred`, plus the `Any verified proof` (`verification=any-verified`) filter and left-rail `Formal proofs (Anneal)` shortcuts to surface tasks with any verified scope immediately. Drives the left-rail stage breakdown so counts under each stage are mutually exclusive and sum to the stage total. Verified scope counts appear inline in the `Formal (Anneal)` column and in the task detail modal alongside open product obligations. |
| Host & runtime checks | Separate engineering checks category covering `verification` (host checks: `Host checks passed`, `Not run`, `Failed`, `Unclear`), `targetVerification`, `buildVerification`, `parityVerification`, and `contractVerification`. Filtered independently via the `checks` URL parameter and styled separately so host checks are never mistaken for formal verification. |

Reconcile evidence against the applicable task, workstream, commit, and verification scope. Exact, corroborated implementation or activity evidence takes precedence over a generic planning summary or an older checkbox. A failed or missing verification record affects verification. Re-open or flag a completion conflict when authoritative evidence shows the implementation itself is absent or its receipt is stale.

## Refresh the public snapshot

The hourly dashboard workflow runs from `main` at minute 17 UTC and verifies the governing task and evidence against the owning repository. It can update implementation stage, Formal verification (Anneal), and Host & runtime checks for approved task IDs. Formal verification (Anneal) and Host & runtime checks (host, target runtime, build, parity, and contract results) are shown in separate task-list columns (`Formal (Anneal)` and `Checks`), filter dropdowns (`verification` and `checks`), and task detail modal sections. Anneal scope, admitted coverage and approved public references appear in the modal's `Formal verification (Anneal)` section. Outstanding Server and Desktop verification is deferred until both full product builds are recorded. The refresh publishes a single compare-and-swap update of `site/data/snapshot.json` using the public schema.

New rows, public wording, links, blocker flags, and design labels require separate review. The approved public task IDs remain stable. The validation job reads the current evidence using separate read-only credentials in the main-only `dashboard-refresh` environment. It checks the configured validator tree identity and runs the private-field rejection control. Its public output is limited to a fixed failure message or the validated snapshot. The publication job checks its base commit, updates only the snapshot when it changes, and verifies the exact deployed bytes on Pages. If a deployment needs a retry, the refresh explicitly dispatches the Pages workflow. Manual dispatch can replay the hourly process.

Maintainers configure the two source repositories, branches, read-only SSH keys and reviewed validator tree in the refresh environment. After reviewing a validator change, update `VALIDATOR_TREE` to the Git tree ID of the approved validator directory. Check the validator in a private checkout when diagnosing a rejected refresh.

For public changes, review the exact snapshot diff, run `node --test` and `node scripts/build.mjs`, and check the Pages workflow and signed-out site after merging. Times are UTC. The snapshot timestamp advances when the private publisher changes an approved field.

## Local development

Use Node.js 24 or newer. Run `node --test`, then `node scripts/build.mjs`. Serve `dist/` using a static HTTP server, for example `python3 -m http.server 8000 --directory dist`, and open `http://localhost:8000/`.

## Contributions

Public intake requires both Issues enabled in repository settings and a reviewed change to set `enabled` in `site/data/intake.json`. Public issues and pull requests relate to dashboard tasks through a standalone `Task: kernel-001` line, or through a PR’s closing reference to a linked issue. The dashboard then shows contributor and label filters, linked issues and PRs, and a New issue link. Implementation progress continues to follow the spec and evidence process above.

Design tokens and component patterns were adapted from the authorized Snippet Manager template. The Geist Mono font and Lucide icons carry their respective [OFL](site/assets/geist-OFL.txt) and [license](site/assets/lucide-LICENSE.txt).
