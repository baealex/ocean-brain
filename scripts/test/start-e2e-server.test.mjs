import assert from 'node:assert/strict';
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createE2eServerEnvironment } from './start-e2e-server.mjs';

test('each browser server gets fresh database, search, and upload paths despite inherited state', (t) => {
    const inherited = {
        DATABASE_URL: 'file:existing.db',
        OCEAN_BRAIN_DATA_DIR: 'existing-data',
        OCEAN_BRAIN_IMAGE_DIR: 'existing-images',
        OCEAN_BRAIN_SEARCH_INDEX_PATH: 'existing-search.db',
    };
    const prepare = () => {
        const server = createE2eServerEnvironment('client-dist', inherited);
        t.after(server.cleanup);
        const { env } = server;
        const data = env.OCEAN_BRAIN_DATA_DIR;
        assert.ok(data.startsWith(path.join(os.tmpdir(), 'ocean-brain-e2e-')));
        assert.equal(env.OCEAN_BRAIN_IMAGE_DIR, path.join(data, 'assets', 'images'));
        assert.equal(env.DATABASE_URL, 'file:' + path.join(data, 'db.sqlite3'));
        assert.equal(env.OCEAN_BRAIN_SEARCH_INDEX_PATH, path.join(data, 'search.sqlite3'));
        return server;
    };
    const persistentFiles = (env) => [
        env.DATABASE_URL.slice('file:'.length),
        env.OCEAN_BRAIN_SEARCH_INDEX_PATH,
        path.join(env.OCEAN_BRAIN_IMAGE_DIR, 'image.png'),
    ];

    const first = prepare();
    const firstFiles = persistentFiles(first.env);
    for (const file of firstFiles) writeFileSync(file, 'test state');
    const second = prepare();

    for (const key of Object.keys(inherited)) {
        assert.notEqual(first.env[key], inherited[key]);
        assert.notEqual(second.env[key], first.env[key]);
    }
    assert.equal(second.env.HOST, '127.0.0.1');
    assert.equal(second.env.PORT, '0');
    assert.deepEqual(readdirSync(second.env.OCEAN_BRAIN_IMAGE_DIR), []);
    assert.ok(persistentFiles(second.env).every((file) => !existsSync(file)));

    second.cleanup();
    assert.equal(existsSync(path.dirname(second.env.OCEAN_BRAIN_DATA_DIR)), false);
    assert.ok(firstFiles.every((file) => existsSync(file)));
    first.cleanup();
    assert.equal(existsSync(path.dirname(first.env.OCEAN_BRAIN_DATA_DIR)), false);
});
