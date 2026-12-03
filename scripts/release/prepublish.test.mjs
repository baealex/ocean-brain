import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..');
const cliPackageJsonPath = path.join(rootDir, 'packages', 'cli', 'package.json');
const cliPostinstallScriptPath = path.join(
    rootDir,
    'packages',
    'cli',
    'scripts',
    'postinstall-prisma.mjs'
);

test('CLI package uses a portable Prisma postinstall script', () => {
    const cliPackageJson = JSON.parse(readFileSync(cliPackageJsonPath, 'utf8'));

    assert.equal(cliPackageJson.scripts?.postinstall, 'node ./scripts/postinstall-prisma.mjs');
    assert.equal(cliPackageJson.files.includes('scripts/postinstall-prisma.mjs'), true);
});

test('Prisma postinstall script resolves packaged and workspace schema locations', async () => {
    const { resolveSchemaPath } = await import(pathToFileURL(cliPostinstallScriptPath).href);

    assert.equal(
        resolveSchemaPath('/tmp/ocean-brain', (candidate) => candidate === '/tmp/ocean-brain/server/prisma/schema.prisma'),
        '/tmp/ocean-brain/server/prisma/schema.prisma'
    );
    assert.equal(
        resolveSchemaPath('/tmp/repo/packages/cli', (candidate) => candidate === '/tmp/repo/packages/server/prisma/schema.prisma'),
        '/tmp/repo/packages/server/prisma/schema.prisma'
    );
});

test('Prisma postinstall retries a failed generate before giving up', async () => {
    const { runWithRetry } = await import(pathToFileURL(cliPostinstallScriptPath).href);
    const waits = [];
    const logs = [];
    let calls = 0;

    const result = runWithRetry(
        () => {
            calls += 1;
            if (calls < 3) {
                throw new Error('EPERM: operation not permitted, rename');
            }
            return 'generated';
        },
        { delays: [10, 20], wait: (milliseconds) => waits.push(milliseconds), log: (message) => logs.push(message) }
    );

    assert.equal(result, 'generated');
    assert.equal(calls, 3);
    assert.deepEqual(waits, [10, 20]);
    assert.equal(logs.length, 2);
});

test('Prisma postinstall rethrows the last error after the final retry', async () => {
    const { runWithRetry } = await import(pathToFileURL(cliPostinstallScriptPath).href);
    let calls = 0;

    assert.throws(
        () =>
            runWithRetry(
                () => {
                    calls += 1;
                    throw new Error(`failure ${calls}`);
                },
                { delays: [1, 1], wait: () => {}, log: () => {} }
            ),
        /failure 3/
    );
    assert.equal(calls, 3);
});

test('Prisma postinstall does not wait when generate succeeds first time', async () => {
    const { runWithRetry } = await import(pathToFileURL(cliPostinstallScriptPath).href);
    const waits = [];

    assert.equal(
        runWithRetry(() => 'generated', { wait: (milliseconds) => waits.push(milliseconds), log: () => {} }),
        'generated'
    );
    assert.deepEqual(waits, []);
});
