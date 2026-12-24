import { startServer } from '../src/server.js';

startServer({ defaultHost: '127.0.0.1' }).catch((error) => {
    const message = error instanceof Error ? error.message : 'Unknown auth configuration error';
    process.stderr.write(`[auth] Startup failed: ${message}\n`);
    process.exit(1);
});
