import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { parse, visit } from 'graphql';

import {
    createMcpRequestHeaders,
    OCEAN_BRAIN_MCP_CLIENT_VERSION_HEADER,
    OCEAN_BRAIN_MCP_COMPATIBILITY_VERSION,
    OCEAN_BRAIN_MCP_COMPATIBILITY_VERSION_HEADER,
    OCEAN_BRAIN_MCP_TOOLS,
    OCEAN_BRAIN_MCP_VERSION_HEADER,
    registerMcpTools,
} from '../src/mcp.js';

test('MCP view tools request and return saved note-list conditions', async () => {
    const view = {
        id: '3',
        groupId: '1',
        title: 'Reef plans',
        displayType: 'list',
        limit: 5,
        order: 0,
        tagNames: [],
        mode: 'and',
        propertyFilters: [],
        sortBy: 'updatedAt',
        sortOrder: 'desc',
        displayOptions: {
            tableColumns: ['title'],
            tablePropertyKeys: [],
            boardGroupByPropertyKey: null,
            calendarDateField: 'createdAt',
            calendarDatePropertyKey: null,
        },
    };
    const filteredView = { ...view, allWorkspaces: true, query: 'reef', pinned: true, updatedWithinDays: 14 };
    const allNotesView = { ...view, id: '4', allWorkspaces: false, query: '', pinned: false, updatedWithinDays: null };
    const listedViews = [filteredView, allNotesView].map((view) => ({ groupTitle: 'Plans', view }));
    const viewSelections: Set<string>[] = [];
    const server = new McpServer({ name: 'view-conditions-test', version: '1' });
    const client = new Client({ name: 'view-conditions-test', version: '1' });
    registerMcpTools(server, 'http://localhost:6683', 'token', {
        graphqlRequest: async (_url, _token, query) => {
            visit(parse(query), {
                Field(field) {
                    if (field.name.value === 'view') {
                        const names = field.selectionSet?.selections.flatMap((selection) =>
                            selection.kind === 'Field' ? [selection.name.value] : [],
                        );
                        viewSelections.push(new Set(names));
                    }
                },
            });
            return query.includes('readView(')
                ? { readView: { view: filteredView, totalCount: 0, rows: [], groupProperty: null } }
                : { views: { totalCount: listedViews.length, views: listedViews } };
        },
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    try {
        await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
        const list = await client.callTool({ name: OCEAN_BRAIN_MCP_TOOLS.listViews, arguments: {} });
        const read = await client.callTool({ name: OCEAN_BRAIN_MCP_TOOLS.readView, arguments: { viewId: '3' } });

        assert.deepEqual(
            list.structuredContent?.views,
            listedViews.map((item) => ({ ...item, viewId: item.view.id })),
        );
        assert.deepEqual(read.structuredContent?.view, filteredView);
        assert.equal(viewSelections.length, 2);
        for (const fields of viewSelections) {
            for (const field of ['allWorkspaces', 'query', 'pinned', 'updatedWithinDays']) {
                assert.ok(fields.has(field), `The GraphQL view selection should include ${field}`);
            }
        }
    } finally {
        await client.close();
        await server.close();
    }
});

test('MCP workspace discovery and scoped search retain explicit request ownership', async () => {
    const requests: Array<{ query: string; variables?: Record<string, unknown> }> = [];
    const scope = { kind: 'workspace', workspaceId: '2' };
    const workspace = { id: '2', name: 'Diet', archivedAt: null, createdAt: '2026-10-29T00:00:00Z', updatedAt: '2026-10-29T00:00:00Z' };
    const server = new McpServer({ name: 'workspace-test', version: '1' });
    const client = new Client({ name: 'workspace-test', version: '1' });
    registerMcpTools(server, 'http://localhost:6683', 'token', {
        graphqlRequest: async (_url, _token, query, variables) => {
            requests.push({ query, variables });
            return query.includes('searchNotes(')
                ? { searchNotes: { resolvedScope: scope, totalCount: 0, notes: [], matches: [], semanticAvailable: false, semanticUsed: false, semanticError: null } }
                : { workspaces: [workspace] };
        },
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    try {
        await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
        const discovery = await client.callTool({ name: OCEAN_BRAIN_MCP_TOOLS.listWorkspaces, arguments: {} });
        assert.deepEqual(discovery.structuredContent, { workspaces: [workspace] });
        const result = await client.callTool({ name: OCEAN_BRAIN_MCP_TOOLS.searchNotes, arguments: { query: 'record', scope } });
        assert.deepEqual(result.structuredContent?.resolvedScope, scope);
        assert.deepEqual(requests[1].variables?.scope, scope);
        const invalid = await client.callTool({ name: OCEAN_BRAIN_MCP_TOOLS.searchNotes, arguments: { query: 'record', scope: { kind: 'workspace' } } });
        assert.equal(invalid.isError, true);
        assert.equal(requests.length, 2);
    } finally {
        await client.close();
        await server.close();
    }
});

test('createMcpRequestHeaders includes MCP compatibility and client version headers', () => {
    const headers = createMcpRequestHeaders('token-a');

    assert.equal(headers['Content-Type'], 'application/json');
    assert.equal(headers.Authorization, 'Bearer token-a');
    assert.equal(OCEAN_BRAIN_MCP_COMPATIBILITY_VERSION, '0.17.0');
    assert.equal(headers[OCEAN_BRAIN_MCP_VERSION_HEADER], OCEAN_BRAIN_MCP_COMPATIBILITY_VERSION);
    assert.equal(headers[OCEAN_BRAIN_MCP_COMPATIBILITY_VERSION_HEADER], OCEAN_BRAIN_MCP_COMPATIBILITY_VERSION);
    assert.match(headers[OCEAN_BRAIN_MCP_CLIENT_VERSION_HEADER], /^\d+\.\d+\.\d+/);
});

test('MCP note search gives every explicit mode one result contract with pagination', async () => {
    const requests: Array<{
        query: string;
        variables?: Record<string, unknown>;
    }> = [];
    const graphqlRequest = async (
        _serverUrl: string,
        _token: string | undefined,
        query: string,
        variables?: Record<string, unknown>,
    ) => {
        requests.push({ query, variables });

        return {
            searchNotes: {
                totalCount: 1,
                semanticAvailable: true,
                semanticUsed: true,
                semanticError: null,
                matches: [{ noteId: '17', lexical: false, semantic: true }],
                notes: [
                    {
                        id: '17',
                        title: 'Deployment decision',
                        updatedAt: '2026-07-26T00:00:00.000Z',
                        tags: [{ id: '1', name: '@project' }],
                        contentPreview: 'Use the hybrid search path.',
                    },
                ],
            },
        };
    };

    const server = new McpServer({ name: 'ocean-brain-test', version: '0.0.0' });
    const client = new Client({
        name: 'ocean-brain-test-client',
        version: '0.0.0',
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    try {
        registerMcpTools(server, 'http://localhost:6683', 'test-token', {
            graphqlRequest,
        });
        await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

        for (const mode of ['hybrid', 'lexical', 'semantic'] as const) {
            const result = await client.callTool({
                name: OCEAN_BRAIN_MCP_TOOLS.searchNotes,
                arguments: {
                    query: 'deployment decision',
                    mode,
                    limit: 20,
                    offset: 5,
                },
            });

            const content = result.content[0];
            assert.equal(content?.type, 'text');
            if (content?.type !== 'text') {
                throw new Error('Expected a text MCP result.');
            }

            assert.deepEqual(JSON.parse(content.text), {
                page: { limit: 20, offset: 5, hasMore: false, nextOffset: null },
                totalCount: 1,
                semanticAvailable: true,
                semanticUsed: true,
                semanticError: null,
                matches: [{ noteId: '17', lexical: false, semantic: true }],
                notes: [
                    {
                        id: '17',
                        title: 'Deployment decision',
                        updatedAt: '2026-07-26T00:00:00.000Z',
                        tags: ['@project'],
                        preview: 'Use the hybrid search path.',
                    },
                ],
            });
        }

        assert.equal(requests.length, 3);
        assert.deepEqual(
            requests.map((request) => request.variables),
            ['HYBRID', 'LEXICAL', 'SEMANTIC'].map((mode) => ({
                query: 'deployment decision',
                mode,
                pagination: { limit: 20, offset: 5 },
            })),
        );
        for (const request of requests) {
            assert.match(request.query, /searchNotes\(query: \$query, mode: \$mode, pagination: \$pagination, scope: \$scope\)/);
            assert.match(request.query, /contentPreview/);
            assert.doesNotMatch(request.query, /contentAsMarkdown/);
        }
    } finally {
        await client.close();
        await server.close();
    }
});

test('MCP note search defaults to hybrid mode when mode is omitted', async () => {
    const requests: Array<{
        query: string;
        variables?: Record<string, unknown>;
    }> = [];
    const graphqlRequest = async (
        _serverUrl: string,
        _token: string | undefined,
        query: string,
        variables?: Record<string, unknown>,
    ) => {
        requests.push({ query, variables });

        return {
            searchNotes: {
                totalCount: 1,
                semanticAvailable: true,
                semanticUsed: true,
                semanticError: null,
                matches: [{ noteId: '23', lexical: true, semantic: true }],
                notes: [
                    {
                        id: '23',
                        title: 'Hybrid search',
                        updatedAt: '2026-07-26T00:00:00.000Z',
                        tags: [{ id: '2', name: '@search' }],
                        contentPreview: 'Use the new hybrid search contract.',
                    },
                ],
            },
        };
    };

    const server = new McpServer({ name: 'ocean-brain-test', version: '0.0.0' });
    const client = new Client({
        name: 'ocean-brain-test-client',
        version: '0.0.0',
    });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

    try {
        registerMcpTools(server, 'http://localhost:6683', 'test-token', {
            graphqlRequest,
        });
        await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

        const result = await client.callTool({
            name: OCEAN_BRAIN_MCP_TOOLS.searchNotes,
            arguments: { query: 'hybrid search' },
        });

        assert.equal(requests.length, 1);
        assert.match(requests[0].query, /searchNotes\(query: \$query, mode: \$mode, pagination: \$pagination, scope: \$scope\)/);
        assert.match(requests[0].query, /contentPreview/);
        assert.doesNotMatch(requests[0].query, /contentAsMarkdown/);
        assert.deepEqual(requests[0].variables, {
            query: 'hybrid search',
            mode: 'HYBRID',
            pagination: { limit: 10, offset: 0 },
        });

        const content = result.content[0];
        assert.equal(content?.type, 'text');
        if (content?.type !== 'text') {
            throw new Error('Expected a text MCP result.');
        }

        assert.deepEqual(JSON.parse(content.text), {
            page: { limit: 10, offset: 0, hasMore: false, nextOffset: null },
            totalCount: 1,
            semanticAvailable: true,
            semanticUsed: true,
            semanticError: null,
            matches: [{ noteId: '23', lexical: true, semantic: true }],
            notes: [
                {
                    id: '23',
                    title: 'Hybrid search',
                    updatedAt: '2026-07-26T00:00:00.000Z',
                    tags: ['@search'],
                    preview: 'Use the new hybrid search contract.',
                },
            ],
        });
    } finally {
        await client.close();
        await server.close();
    }
});
