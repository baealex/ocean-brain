# Ocean Brain Testing Convention

Updated: 2026-12-01

## Choose the smallest test that proves the risk

| Layer | What it should prove |
| --- | --- |
| Unit in Node | Deterministic rules such as route state, pagination, parsing, serialization, and conflict/version decisions. |
| Component in jsdom | Accessible rendering, user interactions, and visible loading, empty, error, and recovery states. |
| Integration | A real boundary such as GraphQL and SQLite, route-driven queries, save and recovery coordination, or an import. Keep the dependencies that determine the result real. |
| Browser E2E | A representative production workflow or a regression that needs browser navigation, focus, layout, pointer behavior, cookies, or downloads. Cover variations in the smallest layer that can reproduce them. |

- Before adding a test, name the observable failure it should catch and check whether an existing test would already fail. For a regression, reproduce the failure before fixing it.
- Cover one behavior or user workflow per test. Share setup when several assertions prove the same outcome from one action. Use separate cases for distinct failure paths and table-driven cases for variants of a pure rule.
- Merge or remove a duplicate only after identifying the surviving assertion. Replace smoke renders, private-state checks, and cosmetic snapshots when they provide no unique regression signal. Keep the cases that protect data safety, permissions, and recovery.
- Prefer small explicit fixtures, one mock boundary where practical, and Arrange–Act–Assert with a blank line between phases. Assert what the user or caller can observe.
- Use `userEvent.setup()` and await user interactions in jsdom. Use `fireEvent` for low-level events such as scroll, resize, or composition details that `userEvent` cannot produce. Use fake timers when time is part of the behavior.
- Wait on a visible state, response, or event. `pnpm check:e2e` runs in `pnpm validate` and checks for `waitForTimeout` and direct imports or re-exports that bypass the isolated Playwright fixture. The Playwright config also rejects focused tests.
- When restructuring a suite, record the surviving coverage and compare counts and elapsed time with the same commands, worker settings, and machine.

## Files and commands

- Client tests live with the feature as `*.spec.ts` or `*.spec.tsx`. Use `*.node.spec.ts` or `*.node.spec.tsx` when the test does not need a DOM.
- Server and CLI tests use `*.test.ts` in their existing test directories. E2E specs use `tests/e2e/**/*.spec.ts` and the local `fixtures` module.
- Use `pnpm --filter @ocean-brain/client exec vitest run --maxWorkers 1` with an optional test path for focused client work. Run `pnpm validate` for the full non-browser checks.

### Local E2E before push (required)

Run the full `pnpm test:e2e` before pushing changes to client or server runtime code, dependencies, production build or startup, or the E2E suite and configuration. This includes UI copy and layout that can affect browser flows. Validate the final changes being pushed.

Install Chromium with `pnpm exec playwright install chromium` on first setup or after a Playwright update. Both browser test commands build the production app. `pnpm test:integration` runs the core note flow for focused development. The full E2E CI workflow remains required for release PRs and available for manual verification.

Record the command and passing count in the PR Verification Guide. Changes limited to docs, comments, unit tests, or metadata may record `Not run: <reason>` if they cannot affect runtime behavior, dependencies, browser flows, or the production build. Mark the PR checklist item after a passing run or a documented exemption.

### Persistent test state

Run server tests through the package `test` or `test:ci` script. The runner migrates a temporary SQLite template and restores isolated database, search, image, and data paths before each test.

Each Playwright test starts a production server with its own temporary database and data directory. The launcher removes the directory on exit. The OS assigns a loopback port by default. Use `E2E_PORT` only for a single test or a `--workers=1` debugging run.
