# Dependency and release pilot

The workflow changes are inactive until merged to `main`. The existing live
`release.yml` workflow was manually disabled as an immediate safeguard. Do not
re-enable it until the changes are merged and the requirements below are met.
Automatic Dependabot merging is not enabled by these changes.

## Dependencies and security

Dependabot PRs already run `CI`. Repository auto-merge remains disabled:
the owner reviews and merges dependency updates manually after the required
checks pass. Copilot review is optional and is not an enforced merge gate.
The branch protections require zero approvals, so owner approval for PRs from
other actors is a manual policy, **not an enforced gate**. A repository-wide
required-review rule would also block owner-authored PRs because GitHub does
not allow authors to approve their own PRs.

Dependabot alerts and security updates are enabled. GitHub's native Dependabot
alert notifications are the supported notification path: each responsible
maintainer must enable security-alert notifications in their GitHub
notification settings and choose an inbox/email delivery method; repository
administrators can also configure security managers and notification access.
Delivery timing and severity-only filtering are not guaranteed. A reliable
immediate high/critical event integration is not configured: Dependabot alert
events require an appropriately authorized GitHub App webhook receiver and a
delivery destination, and GitHub Actions cannot directly subscribe to this
event. For a high/critical alert, review it immediately, test a fix and prepare
an out-of-cycle release using the same human approval and candidate gates.
Verify the built wheel's `Requires-Dist` actually requires the fixed runtime
version; changing `backend/requirements.txt` or a lockfile alone does not fix
the package metadata.

## Weekly proposal

At **09:00 UTC every Monday**, `Weekly release proposal` compares package paths
on `main` against the commit that introduced the current PyPI version. If
changes exist and no automated release PR is already open, it proposes an
unused patch version in a PR updating all three version declarations. The
comparison point is conservative, not verified PyPI provenance; review the
diff before deciding to release. It checks both indexes, but availability is
not a reservation. The workflow fails visibly if source and PyPI versions
disagree, either index is unavailable, or a proposed branch already exists.
If a branch was pushed but PR creation failed, inspect it and create the PR
manually or delete that exact orphan branch after review; reruns never overwrite
it. Scheduled Actions can be delayed or disabled by GitHub.

The PR is visible in this repository's Pull requests and can notify you through
GitHub's watch settings. Production approval appears in the Actions run's
deployment review prompt; email delivery depends on the reviewer's settings.

### GitHub App setup

The app and `release-proposals` environment must be provisioned before
enabling the proposal workflow. The app must never be a ruleset bypass actor.

1. In GitHub **Settings → Developer settings → GitHub Apps**, register a
   private app with its webhook disabled. Grant repository **Contents: read and
   write** and **Pull requests: read and write** only; metadata read is
   automatic. Do not grant workflow, checks, statuses, administration, secrets,
   deployments, or other write permissions.
2. Install it on **only** `erdcpatel/kvlens`, not all repositories. Do not add
   it to a branch-protection or ruleset bypass list. These permissions also
   permit merge-related operations; their scope does not itself enforce the
   owner's approval policy.
3. In repository **Settings → Environments**, create `release-proposals`.
   Set **Deployment branches and tags** to **Selected branches and tags**,
   add the branch `main`, and disable administrator bypass. Add the app ID as
   the environment variable `RELEASE_APP_ID` and the private key as the
   environment secret `RELEASE_APP_PRIVATE_KEY`. Never
   paste the private key into an issue, PR, chat, or source file. Review any
   workflow that can use this environment, including `pull_request_target`
   and `workflow_run` workflows, before storing credentials.
4. The workflow mints a short-lived installation token scoped to this repository
   and the two permissions above. It creates a version branch and PR, but never
   merges, approves, tags, or publishes. The token is revoked at job end.

After merging the workflow, run `Weekly release proposal` on `main` with
`verify_app` selected to verify app authentication and token scope without
creating a branch or PR. This verification does not publish a package.

Do not enable the combined Actions setting that allows workflows to create or
approve PRs. The app's write permissions can also permit merges if its
credentials are misused. The current ruleset does **not** enforce owner approval
for every actor, so protect the key and limit repository write access.

1. Review the proposed release PR and decide whether a release is warranted.
   Confirm its version remains unused on both indexes.
2. The owner reviews and personally merges the release PR through the protected
   branch after its required checks pass. Wait for the full CI run on the
   resulting `main` commit to pass. The candidate workflow checks the owner
   merge and all nine CI jobs against that exact commit. Owner merge attribution
   is not an independent review and cannot prove that the owner reviewed the
   changes.
3. Manually run `Publish to PyPI` on `main`. It builds once and publishes only
   to TestPyPI, verifies both uploaded hashes and installs the downloaded wheel
   in a fresh virtual environment. Preserve the run and its candidate artifact
   (90-day retention). Do not rerun with the same version after a partial upload:
   TestPyPI files are immutable; investigate and use a new version.
4. After the candidate succeeds, manually dispatch the same workflow on
   `main` with target `pypi` and the successful candidate run ID. It validates
   source, CI, review, candidate run and TestPyPI hashes before requesting
   owner environment approval, then rechecks them before promoting the exact original
   distributions. A fresh PyPI download and install is verified afterward.
   The workflow fails closed if production approval settings cannot be verified.
   A partially uploaded production version is immutable: investigate and use a
   new version rather than retrying the upload. A failed post-publish smoke test
   means publication may already have succeeded; investigate before any retry.

The `pypi` environment now requires the repository owner as a reviewer and
disables administrator bypass. Self-review is allowed, so the owner can
explicitly approve a deployment they initiated; this is not an independent
second-person review. The workflow checks both the environment settings and the
owner's approval record. Keep the existing `.github/workflows/release.yml`
path and `pypi` environment because they identify the trusted publisher.
Never tag or publish as a verification step.
