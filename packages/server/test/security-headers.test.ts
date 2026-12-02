import assert from 'node:assert/strict';
import test from 'node:test';
import { createApp } from '../src/app.js';

const assertBaselineHeaders = (headers: Record<string, unknown>) => {
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.equal(headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(headers['referrer-policy'], 'same-origin');
};

test('serves API responses with baseline security headers', async (t) => {
    const app = createApp({ mode: 'open' });
    t.after(() => app.close());

    const response = await app.inject({ url: '/api/auth/session' });

    assert.equal(response.statusCode, 200);
    assertBaselineHeaders(response.headers);
});

test('adds baseline security headers to client responses written directly by the content middleware', async (t) => {
    const app = createApp(
        { mode: 'open' },
        {
            clientContentHandler: (_request, reply) => {
                reply.hijack();
                reply.raw.end('Development client');
            },
        },
    );
    t.after(() => app.close());

    const response = await app.inject({ url: '/notes', headers: { Accept: 'text/html' } });

    assert.equal(response.statusCode, 200);
    assert.equal(response.body, 'Development client');
    assertBaselineHeaders(response.headers);
    assert.equal(response.headers['content-security-policy'], undefined);
});
