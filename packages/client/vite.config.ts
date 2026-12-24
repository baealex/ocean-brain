import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import type { ViteDevServer } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';

import {
    createClientRollupOptions,
    createProductionBuildEnvironmentPlugin,
    createRoutePreloadPlugin,
} from './build/client-bundling';
import { createDevAuthGateMiddleware } from './src/dev-auth-gate';

const backendOrigin = process.env.OCEAN_BRAIN_DEV_SERVER_URL || 'http://localhost:6683';
const isEmbeddedMiddlewareMode = process.env.OCEAN_BRAIN_VITE_MIDDLEWARE_MODE === 'true';
const isLocalOnlyDemoBuild = process.env.VITE_DEMO_MODE === 'local-only';
const demoSidebarPromoSlotPath = isLocalOnlyDemoBuild
    ? './src/components/demo/DemoSidebarPromoSlot.tsx'
    : './src/components/demo/DemoSidebarPromoSlot.noop.tsx';
const mcpAdminAdapterPath = isLocalOnlyDemoBuild
    ? './src/apis/mcp-admin-adapter.local.ts'
    : './src/apis/mcp-admin-adapter.ts';
const imageUploadAdapterPath = isLocalOnlyDemoBuild
    ? './src/apis/image-upload-adapter.local.ts'
    : './src/apis/image-upload-adapter.ts';
const searchAdminAdapterPath = isLocalOnlyDemoBuild
    ? './src/apis/search-admin-adapter.local.ts'
    : './src/apis/search-admin-adapter.ts';
const nodeTestFiles = ['**/*.node.spec.{ts,tsx}'];

export default defineConfig({
    plugins: [
        createProductionBuildEnvironmentPlugin(),
        createRoutePreloadPlugin(),
        react(),
        tailwindcss(),
        ...(!isEmbeddedMiddlewareMode
            ? [
                  {
                      name: 'ocean-brain-dev-auth-gate',
                      configureServer(server: ViteDevServer) {
                          server.middlewares.use(createDevAuthGateMiddleware({ backendOrigin }));
                      },
                  },
              ]
            : []),
    ],
    resolve: {
        alias: [
            {
                find: '~/apis/navigation-settings-adapter',
                replacement: path.resolve(
                    __dirname,
                    isLocalOnlyDemoBuild
                        ? './src/apis/navigation-settings-adapter.local.ts'
                        : './src/apis/navigation-settings-adapter.ts',
                ),
            },
            {
                find: '~/apis/integration-adapter',
                replacement: path.resolve(
                    __dirname,
                    isLocalOnlyDemoBuild
                        ? './src/apis/integration-adapter.local.ts'
                        : './src/apis/integration-adapter.ts',
                ),
            },
            {
                find: '~/components/demo/DemoSidebarPromoSlot',
                replacement: path.resolve(__dirname, demoSidebarPromoSlotPath),
            },
            {
                find: '~/apis/mcp-admin-adapter',
                replacement: path.resolve(__dirname, mcpAdminAdapterPath),
            },
            {
                find: '~/apis/image-upload-adapter',
                replacement: path.resolve(__dirname, imageUploadAdapterPath),
            },
            {
                find: '~/apis/search-admin-adapter',
                replacement: path.resolve(__dirname, searchAdminAdapterPath),
            },
            { find: '~', replacement: path.resolve(__dirname, './src') },
        ],
    },
    build: {
        sourcemap: false,
        rollupOptions: createClientRollupOptions(__dirname),
    },
    server: {
        host: process.env.HOST || '127.0.0.1',
        ...(!isEmbeddedMiddlewareMode
            ? {
                  proxy: {
                      '/api': { target: backendOrigin },
                      '/login': { target: backendOrigin },
                      '/logout': { target: backendOrigin },
                      '/graphql': { target: backendOrigin },
                      '/assets/images': { target: backendOrigin },
                  },
              }
            : {}),
    },
    test: {
        globals: true,
        pool: 'threads',
        css: true,
        projects: [
            {
                extends: true,
                test: {
                    name: 'node',
                    environment: 'node',
                    include: nodeTestFiles,
                    setupFiles: './src/test/setup-test-state.ts',
                },
            },
            {
                extends: true,
                test: {
                    name: 'jsdom',
                    environment: 'jsdom',
                    exclude: [...configDefaults.exclude, ...nodeTestFiles],
                    setupFiles: './src/test/setup.ts',
                },
            },
        ],
        coverage: {
            provider: 'v8',
            reporter: ['text', 'lcov'],
            include: ['src/**/*.{ts,tsx}'],
            exclude: ['src/**/*.d.ts', 'src/**/*.spec.ts', 'src/**/*.spec.tsx', 'src/test/**'],
        },
    },
});
