# Ocean Brain Dev Convention

Updated: 2026-12-18

## 1. Base Environment
- Node.js: `22.13+`
- Package manager: `pnpm@10.25.0`
- Workspace: `packages/*` (pnpm workspace)

## 2. Local Development Commands
- Full dev mode: `pnpm dev`
- Client only: `pnpm dev:client`
- Server only: `pnpm dev:server`
- Full build: `pnpm build`
- Full pre-PR validation: `pnpm validate`
- Server start: `pnpm start`
- Core user-flow integration: `pnpm test:integration`
- Full browser E2E: `pnpm test:e2e`

The server requires an explicit authentication mode. For local-only development, start it in open mode:

```bash
OCEAN_BRAIN_ALLOW_INSECURE_NO_AUTH=true pnpm dev
```

Dev servers (`pnpm dev`, `pnpm dev:server`, and `pnpm dev:client`) bind to `127.0.0.1` by default. Set `HOST` (for example, `HOST=0.0.0.0`) only when another device must reach a dev server. When the server must be reachable beyond the local machine, use `OCEAN_BRAIN_PASSWORD` together with `OCEAN_BRAIN_SESSION_SECRET` instead of open mode.

Both browser test commands build the production app before starting Playwright.
Install the local browser once with `pnpm exec playwright install chromium` after Playwright is installed or updated.

Full dev mode exposes Fastify APIs, the Vite client, and HMR through the server port (`6683` by default). Client-only mode keeps the standalone Vite server and development proxy for isolated frontend work. Server-only mode runs Fastify with the existing built client fallback and does not start Vite.

### UI Action Hierarchy
- Standalone actions must have a visible button boundary or background. Use `subtle` for an outlined action and `primary` for the main action.
- Reserve transparent `ghost` text actions for secondary actions next to a visible button. Menu items and selectable result rows follow their own interaction patterns.
- Content embedded in a note uses document structure, spacing, and dividers. Reserve surface cards for tools and independent panels.

## 3. Standard Quality Checks

Run `pnpm validate` before opening a PR. It executes the standard validation checks in this order:

- `pnpm check:encoding`
- `pnpm check:comments`
- `pnpm check:e2e`
- `pnpm lint`
- `pnpm type-check`
- `pnpm test:ci`
- `pnpm build`

The individual commands remain available for validating a changed scope while developing. The pull request CI uses `pnpm validate` so local and CI validation cannot drift silently.

Keep source and tests free of comments. Use names, types, and test cases to explain behavior, and put rationale in documentation or the PR description. `pnpm check:comments` checks JavaScript, TypeScript, CSS, SCSS, HTML, JSON, JSONC, Prisma, and SQL across the repository, including untracked files Git would add.

The check exempts the comments in specific published Prisma migration files to preserve their checksums. It also recognizes the two existing CodeQL directives on embedding requests. The workspace operator configures those request destinations, and both requests reject redirects.

`pnpm validate` does not run browser E2E. Complete the [required local E2E validation](TESTING_CONVENTION.md#local-e2e-before-push-required) before pushing changes that affect runtime behavior, dependencies, production build/startup, or E2E tests and configuration.

Run `pnpm check:security` to audit all workspace dependencies, including development tools. Pull request CI runs this separately from `pnpm validate` because the advisory database requires network access. Resolve every reported vulnerability; do not suppress advisories to make the audit pass.

## 4. Minimum Rules Before PR
1. Complete local validation for changed scope, including required local E2E before push, and record the command and result in the PR's Verification Guide.
2. Push only when CI is expected to pass.
3. Document script/env/doc changes in PR body.
4. Validate PR metadata against template before sharing PR link:
   - Title: `<emoji> <subject>` (Unicode emoji only)
   - Body sections: write each section as a Markdown H2 heading using the exact shortcode labels, for example `## :dart: Goal`
   - Required section labels: `:dart: Goal`, `:hammer_and_wrench: Core Changes`, `:brain: Key Decisions`, `:test_tube: Verification Guide`, `:white_check_mark: Checklist` (shortcode only)
   - Commit format: `<emoji> <subject>` (Unicode emoji only)
   - Release impact label: exactly one of `release: major`, `release: minor`, `release: patch`, or `release: no-impact`

## 5. Server and Release Linked Rules
- Server start script includes `prisma migrate deploy`.
- Use `node scripts/release/prepublish.mjs` for release artifact preparation.
- CLI publish validation is covered by `CLI_SMOKE` CI.
- Browser E2E CI runs in the `E2E` workflow for release PRs or manual verification. Development PRs still require local E2E before push when applicable under `TESTING_CONVENTION.md`.

## 6. Related Documents
- Git rules: `docs/process/GIT_CONVENTION.md`
- Documentation rules: `docs/process/DOCUMENTATION_CONVENTION.md`
- Encoding rules: `docs/process/ENCODING_CONVENTION.md`
- Testing rules: `docs/process/TESTING_CONVENTION.md`
- Query key rules: `docs/process/QUERY_KEY_CONVENTION.md`
- Deployment/release: `docs/process/DEPLOYMENT_RELEASE_STRATEGY.md`
