import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

export const resolveSchemaPath = (packageRoot, doesExist = existsSync) => {
    const candidates = [
        path.resolve(packageRoot, '..', 'server', 'prisma', 'schema.prisma'),
        path.join(packageRoot, 'server', 'prisma', 'schema.prisma')
    ];

    const match = candidates.find((candidate) => doesExist(candidate));
    if (!match) {
        throw new Error(
            `Unable to locate Prisma schema for CLI postinstall. Tried: ${candidates.join(', ')}`
        );
    }

    return match;
};

const waitSync = (milliseconds) => {
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
};

export const retryDelaysMs = [2000, 5000];

const logToStderr = (message) => {
    process.stderr.write(`${message}\n`);
};

export const runWithRetry = (task, { delays = retryDelaysMs, wait = waitSync, log = logToStderr } = {}) => {
    for (let attempt = 0; ; attempt += 1) {
        try {
            return task();
        } catch (error) {
            if (attempt >= delays.length) {
                throw error;
            }

            const seconds = delays[attempt] / 1000;
            log(`prisma generate failed (attempt ${attempt + 1} of ${delays.length + 1}); retrying in ${seconds}s`);
            wait(delays[attempt]);
        }
    }
};

const runPrismaGenerate = () => {
    const packageRoot = process.cwd();
    const schemaPath = resolveSchemaPath(packageRoot);
    const require = createRequire(import.meta.url);
    const prismaCliEntry = require.resolve('prisma/build/index.js');

    runWithRetry(() =>
        execFileSync(
            process.execPath,
            [prismaCliEntry, 'generate', `--schema=${schemaPath}`],
            {
                stdio: 'inherit',
                env: process.env
            }
        )
    );
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    runPrismaGenerate();
}
