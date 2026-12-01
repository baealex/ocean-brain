# Ocean Brain Deployment and Release Strategy

Updated: 2026-12-01

## 1. Current Deployment Channels
1. npm distribution
- Published package: `ocean-brain` (`packages/cli`)
- Run via: `npx ocean-brain` or `npx ocean-brain@<version>`

2. Docker distribution
- Image: `baealex/ocean-brain`
- Tags: `latest`, `<version>`
- Multi-arch targets: `linux/amd64`, `linux/arm64`
- Installation and final distroless runtime images are pinned to Node.js 24.22.3. Runtime checks require at least 24.22.1 for the CVE-2026-111497 fix. Update both pinned image digests when upgrading the runtime.

3. Source-based run
- `pnpm install && pnpm build && pnpm start`

## 2. Versioned Install and Run Rules
1. Production
- npx: `npx ocean-brain@<exact-version>`
- Docker: `baealex/ocean-brain:<exact-version>`
- Do not use floating `latest` in production.

2. Fast trial/development
- npx: `npx ocean-brain` or `npx ocean-brain@latest`
- Docker: `baealex/ocean-brain:latest`

3. Rollback target
- npx: `npx ocean-brain@<previous-version>`
- Docker: `baealex/ocean-brain:<previous-version>`

## 3. Release Trigger
- GitHub Actions `RELEASE` runs only on an explicit `v*` tag push.
- Example: `v0.3.1`
- Official release trigger:

```bash
git tag v0.3.1
git push origin v0.3.1
```

- Do not rely on automatic tag creation as the release trigger.
- Every tagged release must include a written GitHub Release note at:
  `https://github.com/baealex/ocean-brain/releases/tag/vX.Y.Z`

## 4. Release Pipeline Details
1. `build-package`
- Installs Node 22 and pnpm
- Confirms that the tag matches the CLI package version before preparing or publishing artifacts.
- Runs `node scripts/release/prepublish.mjs`
- Packs the CLI with `pnpm pack` so workspace `catalog:` dependencies are resolved in the tarball.
- Audits an isolated installation of the packed tarball before either publishing channel starts.
- Shares the tarball as a workflow artifact with both publishing channels. It is retained for seven days to allow failed jobs to be retried without rebuilding.

2. `publish-npm`
- Runs after successful `build-package`, in parallel with `publish-docker`.
- Downloads and publishes the shared tarball with `npm publish --provenance --access public`.
- Uses npm trusted publishing (OIDC) via GitHub Actions

3. `verify-npm`
- Runs after successful `publish-npm`
- Polls for `ocean-brain@<version>` with a 30-minute step timeout, allowing for npm's publish-time scanning. Each metadata request has a 10-second timeout with no internal retry.
- Checks that the published package's integrity matches the shared tarball before executing it.
- Runs `npx ocean-brain@<version>` smoke verification against the actually published package.

4. `publish-docker`
- Runs after successful `build-package`, independently of npm publishing and verification.
- Installs the shared tarball directly inside each architecture's image; it does not wait for this package version to be published on npm.
- Uses the tarball directory as the Docker build context and passes its mounted path as `PACKAGE_SPEC`. Local builds can still use `VERSION` to install an existing npm release.
- Removes installed files the server never loads, such as Prisma engines for other databases. A missing target is skipped, so a dependency layout change only increases image size.
- Before the runtime stage, runs `prisma migrate deploy` and a Prisma Client query without network access or the install-time Prisma cache. The build fails before any push if the trimmed installation cannot migrate or query SQLite.
- Extracts version from tag (`vX.Y.Z` -> `X.Y.Z`)
- Builds and pushes per architecture via DockerHub
- Requires `DOCKERHUB_USERNAME`, `DOCKERHUB_TOKEN`

5. `scan-docker`
- Scans each final architecture image by its immutable digest before version and `latest` tags are published. The existing build is reused.
- Uses a pinned Trivy release with verified binary checksums to inventory OS packages and application libraries.
- Publishes all severities, including findings without fixes, to GitHub Security, the Actions job summary, and JSON/SARIF artifacts retained for 30 days.
- Blocks tag publication for HIGH/CRITICAL findings with a published fix. Scanner errors and missing OS/library coverage also fail the job.

6. `publish-docker-manifest`
- Requires both architecture scans to pass.
- Combines architecture digests into one manifest
- Pushes final tags: `<version>`, `latest`

7. `verify-docker`
- Runs after successful `publish-docker-manifest`
- Runs on native amd64 and arm64 runners; both must pass.
- Pulls `baealex/ocean-brain:<version>` with retry to tolerate registry propagation delay.
- Runs the published Docker image and verifies the web shell, auth session endpoint, and GraphQL endpoint.
- Starts the image without network access and requires it to become ready without writing files into the installed application.
- Creates a note through GraphQL and reads it back as Markdown.
- Checks the final image's Node.js version and Brotli security fix before startup, and verifies the native SQLite vector extension.

8. `create-release`
- Runs only after both `verify-npm` and `verify-docker` pass.
- Creates the GitHub Release with auto-generated notes (`generate_release_notes: true`).

`IMAGE SECURITY` scans both architectures of the published `latest` image daily using one immutable manifest digest. Scheduled runs compare each architecture with its latest available completed scheduled report. They fail on new HIGH or CRITICAL findings, severity increases to HIGH or CRITICAL, and fixes that become available for previously reported findings. When no previous report is available, the current HIGH and CRITICAL findings are reported as newly observed. Each scan retains the full reports in GitHub Security and as artifacts. Manual tag scans use the release gate and report under the selected tag. Scanner errors and missing inventory fail either scan. Runtime version and Brotli checks cover embedded binaries separately.

## 5. Prepublish Build Strategy
- `scripts/release/prepublish.mjs` standardizes release artifacts.
1. Builds `@ocean-brain/client`
2. Builds `@ocean-brain/server`
3. Builds `ocean-brain` (CLI)
4. Copies artifacts into `packages/cli/server/**`
- Result: only CLI is published to npm, with bundled server/client artifacts and registry-compatible dependency ranges.
- Prepublish bundles the runtime dependency trees listed in the CLI's `bundleDependencies`, using their installed workspace versions and the workspace security overrides. Prisma CLI/client, `@fastify/static` and Mercurius are included so npm/npx installations retain patched transitive dependencies, including `glob` and `minimatch`. Mercurius also depends on `@fastify/static`; bundling both prevents npm from installing a second, unpatched dependency tree. GraphQL and the GraphQL Tools packages are bundled with Mercurius so local and global npm installations use one shared GraphQL instance. Keeping both Prisma packages together also keeps generated client resolution within the bundled tree. Native engines are downloaded/generated for the installation platform by the existing Prisma postinstall.
- `CLI_SMOKE` audits an isolated installation of the packed tarball before testing it across platforms.

## 6. Release Preparation Runbook
1. Verify release package
- Required: latest `E2E` and `CLI_SMOKE` workflows are green for the release target PR or commit.
- Required before tagging: confirm the release commit on `main` has already passed the required PR CI (`lint`, `type-check`, `build`) plus release-only `E2E` and `CLI_SMOKE`. The tag-triggered `RELEASE` workflow publishes artifacts; it is not a replacement for main-branch quality validation.

2. Collect unreleased changes before version bump
- Commit list:
  `git log v<previous-version>..HEAD --pretty=format:"%h %s"`
- PR merge list:
  `git log v<previous-version>..HEAD --merges --pretty=format:"%s"`

3. Confirm MCP compatibility impact
- The source of truth is `oceanBrain.mcpCompatibilityVersion` in `packages/cli/package.json`. Both the server and bundled MCP adapter read this metadata. The package's `version` identifies the app release; the MCP compatibility value identifies its tool/API contract, not a minimum installable package version.
- Check whether the change breaks an existing MCP client contract: removed or renamed tools/fields, incompatible input/output shapes, changed authentication/header requirements, or incompatible read/write behavior. Additive tools or optional fields that preserve existing contracts do not by themselves require a bump.
- If compatibility is preserved, keep the value unchanged, even when the app receives a minor or major release.
- Before the app reaches `1.0.0`, align an incompatible MCP contract with the target app minor release so support and migration guidance use one version, for example app `0.13.3` → `0.14.0` and MCP compatibility `0.11.0` → `0.14.0`. Compatible app patch releases keep the existing MCP compatibility value. Revisit the compatibility numbering policy as part of the `1.0.0` release contract.
- The current guard requires matching compatibility major and minor numbers and ignores the patch number. Increasing only the patch does not block incompatible clients. A numerically newer compatibility version is not automatically compatible either.
- Make the compatibility change in the feature PR that changes the contract. Update metadata assertions, affected fixtures, migration documentation, and tool replacements together. The separate release PR bumps only the app package version and retains the compatibility value already reviewed on `main`.
- Document the old and new compatibility values and the required client/server upgrade in both the feature PR and release PR. If the tool catalog changes, tell users to reconnect their MCP client so it reloads the catalog. Classify release impact using `GIT_CONVENTION.md`.

4. Create the release PR from GitHub Actions
- Go to **Actions → RELEASE PR → Run workflow**.
- Select the semver release type:
  - `patch`: `0.7.3` → `0.7.4`
  - `minor`: `0.7.3` → `0.8.0`
  - `major`: `0.7.3` → `1.0.0`
- The workflow runs `npm version <release-type> --no-git-tag-version` in `packages/cli`.
- The workflow creates a dedicated release branch named `chore/release-v<version>`.
- The workflow commits only the version bump in `packages/cli/package.json`.
- The workflow opens a release PR titled `🔖 Bump version to <version>`.
- Do not create the release branch or release bump commit from a local checkout in the normal release flow.

5. Review the release PR
- Confirm the expected tag is `v<version>`.
- Confirm exactly one release impact label is applied: `release: patch`, `release: minor`, or `release: major`.
- Do not use `release: no-impact` for release PRs because release PRs intentionally publish artifacts.
- Confirm the release PR contains the verification plan.
- Confirm `oceanBrain.mcpCompatibilityVersion` changed only when MCP compatibility is intentionally broken.

6. Verify and merge the release PR to `main`
- Required PR CI (`lint`, `type-check`, `build`) must pass.
- `E2E` must pass on the `chore/release-v<version>` release PR branch.
- `CLI_SMOKE` must pass on the `chore/release-v<version>` release PR branch.
- Version bump must remain a separate PR. Direct release bumps on `main` are not allowed.

7. Trigger release explicitly from merged `main`

```bash
git checkout main
git pull --ff-only origin main
git tag v<version>
git push origin v<version>
```

- This tag push is the supported release trigger.
- Do not treat PR merge itself as deployment.

8. Monitor the `RELEASE` workflow
- Example:

```bash
gh run list --workflow RELEASE.yml --limit 5
```

- Wait for `build-package`, both publishing channels, all verification jobs, and `create-release` to finish.

9. Finalize GitHub Release note
- Open the created release page after `create-release` finishes.
- For patch releases, start from GitHub generated notes and preserve the PR-linked bullet format.
- For minor and major releases, treat auto-generated notes as a draft and replace the body with the final note before sharing the release externally.

## 6-1. No-Impact PRs
No-impact PRs are allowed for repository operations that should not be included in a versioned npm or Docker release.

Use `release: no-impact` when the change has no effect on released artifacts, runtime behavior, user-visible product behavior, public APIs, CLI/MCP contracts, or release notes.

Typical examples:
- CI speedups, CI-only workflow tuning, and test runner configuration.
- Local development environment changes, editor/tooling setup, and contributor-only scripts.
- Local demo-only changes that are not shipped as the default product behavior.
- Documentation/process updates that do not describe a released product change.
- Test-only refactors that do not change product code or release artifacts.

Do not use `release: no-impact` when a change affects packaged CLI files, server/client runtime behavior, Docker/npm artifacts, public contracts, migrations, or user-visible behavior. Pick `release: patch`, `release: minor`, or `release: major` instead.

## 7. Recovery Guide
Use this section when the version bump PR is merged but the release did not start cleanly.

1. Confirm the merged `main` commit

```bash
git checkout main
git pull --ff-only origin main
git rev-parse HEAD
```

2. Confirm whether the tag exists remotely

```bash
git ls-remote --tags origin v<version>
```

3. Confirm whether `RELEASE` started

```bash
gh run list --workflow RELEASE.yml --limit 10
```

4. If a `RELEASE` run failed, retry only its failed jobs

```bash
gh run rerun <run-id> --failed
```

- npm can acknowledge publication while the package is still being scanned. If availability verification times out, confirm that the version is visible with `npm view ocean-brain@<version> version`, then retry the failed jobs.
- Preserve successful publication jobs. Do not republish the package or recreate the tag to retry verification.
- Shared package and Docker digest artifacts are retained for seven days. Retry within this window to reuse them.

5. If the tag exists and no `RELEASE` run was ever created, recreate the tag explicitly

```bash
git checkout main
git pull --ff-only origin main
git push origin :refs/tags/v<version>
git tag -d v<version> 2>/dev/null || true
git tag v<version>
git push origin v<version>
```

6. Re-check release creation

```bash
gh run list --workflow RELEASE.yml --limit 10
gh release view v<version> --json tagName,url,publishedAt
```

## 8. GitHub Release Note Policy
1. Scope
- Applies to every release created from a `v*` tag.

2. Mandatory rule
- Release notes are required for every release.
- Auto-generated notes are not the final version by default.
- The maintainer who pushes the release tag is responsible for the final note.

3. Format by semver type
- Patch release (`X.Y.Z` where only `Z` changes):
  use `What's Changed`
- Minor release (`X.Y.0` where `Y` changes):
  use `What's New`

4. Patch release rule
- Use GitHub generated notes as the default final format so each change keeps its PR link and author.
- Keep the generated `What's Changed` heading and `Full Changelog` link.
- Keep the bullet format consistent:
  `* <PR title> by @<author> in <PR URL>`
- Only rewrite generated bullets when the original PR title is unclear or the patch requires user action.
- Do not add migration/setup guidance unless the patch requires user action.

5. Minor release rule
- `What's New` must explain:
  what changed, how to use it, and whether the user must take any extra action.
- When configuration, auth, runtime, or startup behavior changes, include exact commands and environment variables.
- When the release changes how users run the product, include concrete examples for the affected distribution methods such as `npx`, `docker run`, and `docker-compose`.
- Use fenced code blocks for commands, `.env` examples, and compose snippets.

6. Investigation rule before writing the note
- Range baseline: previous release tag to current release tag.
- Example: `v0.3.0..v0.3.1` or `v0.2.2..v0.3.0`
- Commit source command:
  `git log v<previous>..v<current-or-HEAD> --pretty=format:"%h %s"`
- PR source command:
  `git log v<previous>..v<current-or-HEAD> --merges --pretty=format:"%s"`
- Investigate the range before writing the note even if the final note is short.

## 9. Release Note Reference
Use the published release page as the source of truth for the final note content.

1. Patch release example
- `gh release view v0.3.1`

2. Minor release example
- `gh release view v0.3.0`

3. Browser links
- `https://github.com/baealex/ocean-brain/releases/tag/v0.3.1`
- `https://github.com/baealex/ocean-brain/releases/tag/v0.3.0`

## 10. Required Secrets
- `DOCKERHUB_USERNAME`
- `DOCKERHUB_TOKEN`
