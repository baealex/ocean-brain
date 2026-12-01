import assert from 'node:assert/strict';
import test from 'node:test';
import { findE2eTestViolations } from './check-e2e-tests.mjs';

test('detects fixed browser sleeps in specs and shared helpers', () => {
    const source = 'await page.waitForTimeout(500);\nawait frame?.["waitForTimeout"](500);';

    assert.deepEqual(
        findE2eTestViolations('tests/e2e/helpers/wait.ts', source).map(({ line }) => line),
        [1, 2],
    );
});

test('detects imports and re-exports of the unisolated test fixture', () => {
    const source = [
        "import { test as base } from '@playwright/test';",
        "import * as playwright from '@playwright/test';",
        "import { test as alternate } from 'playwright/test';",
        "import defaultTest from 'playwright/test';",
        "export { test as fixture } from '@playwright/test';",
        "export * from 'playwright/test';",
        "export * as browserTests from '@playwright/test';",
    ].join('\n');

    assert.deepEqual(
        findE2eTestViolations('tests/e2e/helpers/note.ts', source).map(({ line }) => line),
        [1, 2, 3, 4, 5, 6, 7],
    );
    assert.deepEqual(findE2eTestViolations('tests/e2e/fixtures.ts', source), []);
});

test('accepts the local fixture, Playwright types, and waiting on observable events', () => {
    const source = [
        "import type { Page } from '@playwright/test';",
        "import { expect, type test as Test } from '@playwright/test';",
        "export type { Page as BrowserPage } from 'playwright/test';",
        "export { expect as browserExpect } from 'playwright/test';",
        "import { test } from './fixtures';",
        "const example = 'page.waitForTimeout(500)';",
        "const identity = <T>(value: T) => value;",
        "await page.waitForResponse('**/graphql');",
    ].join('\n');

    assert.deepEqual(findE2eTestViolations('tests/e2e/note.spec.ts', source), []);
});
