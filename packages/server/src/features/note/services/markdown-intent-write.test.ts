import assert from 'node:assert/strict';
import test from 'node:test';

import { blocksToMarkdown, extractTagIdsFromContentJson, markdownToBlocksJson } from '~/modules/blocknote.js';
import { createMarkdownIntentWriteService } from './markdown-intent-write.js';
import { createNoteVersionConflictError } from './write-conflict.js';

const createNote = (input?: { content?: string; updatedAt?: Date }) => ({
    id: 7,
    title: 'Existing',
    content: input?.content ?? 'Original sentence.',
    layout: 'wide' as const,
    updatedAt: input?.updatedAt ?? new Date('2026-05-28T00:00:00.000Z'),
});

test('markdown append preserves the hard break in an untouched quote', async () => {
    const quoteContent = [{ type: 'text', text: 'Quote line one\nQuote line two', styles: {} }];
    const note = createNote({ content: JSON.stringify([{ type: 'quote', content: quoteContent }]) });
    let savedContent: string | undefined;
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => note,
        renderMarkdown: blocksToMarkdown,
        parseMarkdownToContentJson: markdownToBlocksJson,
        extractTagIds: extractTagIdsFromContentJson,
        updateNote: async ({ data }) => {
            savedContent = data.content;
            return {
                note: { ...note, content: data.content ?? '', pinned: false, order: 0, createdAt: note.updatedAt },
                snapshot: { id: '1', createdAt: note.updatedAt.toISOString() },
            };
        },
    });

    const result = await service.appendNoteMarkdown({
        id: note.id,
        expectedUpdatedAt: note.updatedAt.toISOString(),
        intent: 'Add a paragraph after the quote',
        insertion: 'Appended paragraph.',
    });

    assert.equal(result.status, 'applied');
    assert.ok(savedContent);
    const [quote, appended] = JSON.parse(savedContent);
    assert.equal(quote.type, 'quote');
    assert.deepEqual(quote.content, quoteContent);
    assert.equal(appended.content[0].text, 'Appended paragraph.');
});

test('applied writes return preservation warnings to the caller', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: '[@old] [[Related]](note:2) Original' }),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async (markdown) => markdown,
        extractTagIds: () => [],
        updateNote: async (input) => ({
            note: {
                ...createNote(),
                content: input.data.content ?? '',
                pinned: false,
                order: 0,
                createdAt: new Date('2026-05-28T00:00:00Z'),
            },
            snapshot: { id: '1', createdAt: '2026-05-28T00:00:00Z' },
        }),
    });
    const result = await service.replaceNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00Z',
        intent: 'Remove old classification',
        replacement: 'Original',
        policy: { preserveTags: 'warn', preserveReferences: 'warn' },
    });
    assert.equal(result.status, 'applied');
    if (result.status !== 'applied') throw new Error('Expected applied write');
    assert.deepEqual(result.warnings, ['TAG_TOKEN_COUNT_DECREASED', 'REFERENCE_TOKEN_COUNT_DECREASED']);
});

test('markdown intent write applies an exact text patch through guarded update and snapshot', async () => {
    const updates: unknown[] = [];
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: 'Original sentence.' }),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async (markdown) => `json:${markdown}`,
        extractTagIds: () => ['3'],
        updateNote: async (input) => {
            updates.push(input);
            return {
                note: {
                    id: input.id,
                    title: 'Existing',
                    content: input.data.content ?? '',
                    layout: 'wide',
                    pinned: false,
                    order: 0,
                    createdAt: new Date('2026-05-28T00:00:00.000Z'),
                    updatedAt: new Date('2026-05-28T00:00:01.000Z'),
                },
                snapshot: {
                    id: '11',
                    createdAt: '2026-05-28T00:00:00.500Z',
                    meta: { label: 'MCP' },
                },
            };
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace one sentence',
        selector: {
            type: 'exact_text',
            text: 'Original sentence.',
        },
        operation: {
            type: 'replace',
            replacement: 'Updated sentence. [@MCP]',
        },
    });

    assert.equal(result.status, 'applied');

    if (result.status !== 'applied') {
        throw new Error('expected applied result');
    }

    assert.deepEqual(updates, [
        {
            id: 7,
            data: {
                content: 'json:Updated sentence. [@MCP]',
                tagIds: [3],
            },
            expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
            snapshotMeta: '{"entrypoint":"mcp","label":"MCP"}',
        },
    ]);
    assert.deepEqual(result.snapshot, {
        id: '11',
        label: 'MCP',
        createdAt: '2026-05-28T00:00:00.500Z',
    });
});

test('markdown intent write patches displayed text when stored Markdown contains hidden spaces', async () => {
    const updates: unknown[] = [];
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: '* [[Example]](note:1) — **Search\u00a0result&#x20;line**' }),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async (markdown) => `json:${markdown}`,
        extractTagIds: () => [],
        updateNote: async (input) => {
            updates.push(input);
            return {
                note: {
                    id: input.id,
                    title: 'Existing',
                    content: input.data.content ?? '',
                    layout: 'wide',
                    pinned: false,
                    order: 0,
                    createdAt: new Date('2026-05-28T00:00:00.000Z'),
                    updatedAt: new Date('2026-05-28T00:00:01.000Z'),
                },
                snapshot: {
                    id: '12',
                    createdAt: new Date('2026-05-28T00:00:00.500Z'),
                    meta: { label: 'MCP' },
                },
            };
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace displayed text',
        selector: {
            type: 'exact_text',
            text: '**Search result line**',
        },
        operation: {
            type: 'replace',
            replacement: '**Updated result line**',
        },
    });

    assert.equal(result.status, 'applied');
    assert.deepEqual(updates, [
        {
            id: 7,
            data: {
                content: 'json:* [[Example]](note:1) — **Updated result line**',
                tagIds: [],
            },
            expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
            snapshotMeta: '{"entrypoint":"mcp","label":"MCP"}',
        },
    ]);
});

test('markdown intent write refuses apply when the note changed after the expected baseline', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ updatedAt: new Date('2026-05-28T00:00:02.000Z') }),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async () => {
            throw new Error('should not parse');
        },
        extractTagIds: () => [],
        updateNote: async () => {
            throw new Error('should not update');
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace one sentence',
        selector: {
            type: 'exact_text',
            text: 'Original sentence.',
        },
        operation: {
            type: 'replace',
            replacement: 'Updated sentence.',
        },
    });

    assert.deepEqual(result, {
        status: 'failed',
        reason: 'BASELINE_MISMATCH',
        message:
            'The markdown write baseline does not match the current note. expectedUpdatedAt accepts an ISO datetime string or epoch milliseconds string.',
    });
});

test('markdown intent write refuses markdown writes for unsupported BlockNote-only structures', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: 'blocknote-json' }),
        renderMarkdown: async () => {
            throw new Error('should not render unsafe source');
        },
        parseMarkdownToContentJson: async () => {
            throw new Error('should not parse');
        },
        extractTagIds: () => [],
        hasUnsupportedMarkdownBlocks: () => true,
        updateNote: async () => {
            throw new Error('should not update');
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace one sentence',
        selector: {
            type: 'exact_text',
            text: 'Original sentence.',
        },
        operation: {
            type: 'replace',
            replacement: 'Updated sentence.',
        },
    });

    assert.deepEqual(result, {
        status: 'failed',
        reason: 'UNSUPPORTED_MARKDOWN_STRUCTURE',
        message: 'This note contains BlockNote content that cannot be safely represented as Markdown.',
    });
});

test('markdown intent write refuses apply when structured references would be lost', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: 'before-content' }),
        renderMarkdown: async () => 'See [[Shared Title]]\n\nOriginal sentence.',
        parseMarkdownToContentJson: async () => 'after-content',
        extractTagIds: () => [],
        countReferenceInlines: (content) => (content === 'before-content' ? 1 : 0),
        updateNote: async () => {
            throw new Error('should not update');
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace one sentence',
        selector: {
            type: 'exact_text',
            text: 'Original sentence.',
        },
        operation: {
            type: 'replace',
            replacement: 'Updated sentence.',
        },
        policy: {
            preserveReferences: true,
        },
    });

    assert.deepEqual(result, {
        status: 'failed',
        reason: 'REFERENCE_STRUCTURE_DECREASED',
        message: 'The markdown write would reduce structured note reference links.',
    });
});

test('markdown intent write refuses apply when Markdown import loses literal text markers', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: 'before-content' }),
        renderMarkdown: async (content) =>
            content === 'before-content' ? 'Original sentence.' : '<MARKER> Updated sentence.',
        parseMarkdownToContentJson: async () => 'after-content',
        extractTagIds: () => [],
        updateNote: async () => {
            throw new Error('should not update');
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace one sentence',
        selector: {
            type: 'exact_text',
            text: 'Original sentence.',
        },
        operation: {
            type: 'replace',
            replacement: '<MARKER> <MARKER> Updated sentence.',
        },
    });

    assert.deepEqual(result, {
        status: 'failed',
        reason: 'MARKDOWN_IMPORT_LOSSY',
        message: 'The markdown write would lose literal text during Markdown import.',
    });
});

test('markdown intent write refuses apply when Markdown import loses numeric tilde ranges', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: 'before-content' }),
        renderMarkdown: async (content) =>
            content === 'before-content' ? 'Original sentence.' : 'Range is 1~~3 and 4~~5.',
        parseMarkdownToContentJson: async () => 'after-content',
        extractTagIds: () => [],
        updateNote: async () => {
            throw new Error('should not update');
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace one sentence',
        selector: {
            type: 'exact_text',
            text: 'Original sentence.',
        },
        operation: {
            type: 'replace',
            replacement: 'Range is 1~3 and 4~5.',
        },
    });

    assert.deepEqual(result, {
        status: 'failed',
        reason: 'MARKDOWN_IMPORT_LOSSY',
        message: 'The markdown write would lose literal text during Markdown import.',
    });
});

test('markdown intent write maps guarded update conflicts to baseline mismatch failures', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote(),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async (markdown) => `json:${markdown}`,
        extractTagIds: () => [],
        updateNote: async () => {
            throw createNoteVersionConflictError({
                expectedUpdatedAt: Date.parse('2026-05-28T00:00:00.000Z'),
                currentUpdatedAt: Date.parse('2026-05-28T00:00:01.000Z'),
            });
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Replace one sentence',
        selector: {
            type: 'exact_text',
            text: 'Original sentence.',
        },
        operation: {
            type: 'replace',
            replacement: 'Updated sentence.',
        },
    });

    assert.deepEqual(result, {
        status: 'failed',
        reason: 'BASELINE_MISMATCH',
        message:
            'The markdown write baseline does not match the current note. expectedUpdatedAt accepts an ISO datetime string or epoch milliseconds string.',
    });
});

test('markdown intent write allows intentional reference loss when preserveReferences is false', async () => {
    const updates: unknown[] = [];
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote({ content: 'before-content' }),
        renderMarkdown: async () => 'See [[Shared Title]]\n\nOriginal sentence.',
        parseMarkdownToContentJson: async () => 'after-content',
        extractTagIds: () => [],
        countReferenceInlines: (content) => (content === 'before-content' ? 1 : 0),
        updateNote: async (input) => {
            updates.push(input);
            return {
                note: {
                    id: input.id,
                    title: 'Existing',
                    content: input.data.content ?? '',
                    layout: 'wide',
                    pinned: false,
                    order: 0,
                    createdAt: new Date('2026-05-28T00:00:00.000Z'),
                    updatedAt: new Date('2026-05-28T00:00:01.000Z'),
                },
                snapshot: {
                    id: '14',
                    createdAt: '2026-05-28T00:00:00.500Z',
                    meta: { label: 'MCP' },
                },
            };
        },
    });

    const result = await service.patchNoteMarkdown({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        intent: 'Remove reference intentionally',
        selector: {
            type: 'exact_text',
            text: 'See [[Shared Title]]\n\n',
        },
        operation: {
            type: 'replace',
            replacement: '',
        },
        policy: {
            preserveReferences: false,
        },
    });

    assert.equal(result.status, 'applied');
    assert.equal(updates.length, 1);
});

test('metadata update accepts epoch millisecond note versions', async () => {
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote(),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async () => {
            throw new Error('should not parse markdown for metadata');
        },
        extractTagIds: () => [],
        updateNote: async (input) => ({
            note: {
                id: input.id,
                title: input.data.title ?? 'Existing',
                content: 'untouched',
                layout: 'wide',
                pinned: false,
                order: 0,
                createdAt: new Date('2026-05-28T00:00:00.000Z'),
                updatedAt: new Date('2026-05-28T00:00:01.000Z'),
            },
            snapshot: {
                id: '12',
                createdAt: '2026-05-28T00:00:00.500Z',
                meta: { label: 'MCP' },
            },
        }),
    });

    const result = await service.updateNoteMetadata({
        id: 7,
        expectedUpdatedAt: String(Date.parse('2026-05-28T00:00:00.000Z')),
        title: 'Renamed',
    });

    assert.equal(result.status, 'applied');
});

test('metadata update applies title and layout without content data', async () => {
    const updates: unknown[] = [];
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote(),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async () => {
            throw new Error('should not parse markdown for metadata');
        },
        extractTagIds: () => [],
        updateNote: async (input) => {
            updates.push(input);
            return {
                note: {
                    id: input.id,
                    title: input.data.title ?? 'Existing',
                    content: 'untouched',
                    layout: input.data.layout ?? 'wide',
                    pinned: false,
                    order: 0,
                    createdAt: new Date('2026-05-28T00:00:00.000Z'),
                    updatedAt: new Date('2026-05-28T00:00:01.000Z'),
                },
                snapshot: {
                    id: '12',
                    createdAt: '2026-05-28T00:00:00.500Z',
                    meta: { label: 'MCP' },
                },
            };
        },
    });

    const result = await service.updateNoteMetadata({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        title: 'Renamed',
        layout: 'full',
    });

    assert.equal(result.status, 'applied');
    assert.deepEqual(updates, [
        {
            id: 7,
            data: {
                title: 'Renamed',
                layout: 'full',
            },
            expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
            snapshotMeta: '{"entrypoint":"mcp","label":"MCP"}',
        },
    ]);
});

test('metadata update applies property patches through the property write path', async () => {
    const propertyUpdates: unknown[] = [];
    const service = createMarkdownIntentWriteService({
        findNoteById: async () => createNote(),
        renderMarkdown: async (content) => content,
        parseMarkdownToContentJson: async () => {
            throw new Error('should not parse markdown for metadata');
        },
        extractTagIds: () => [],
        updateNote: async () => {
            throw new Error('should not use note update for property metadata');
        },
        resolvePropertyPatch: async (patch) => ({
            set: (patch.set ?? []).map((item) => ({
                key: item.key,
                name: 'State',
                value: item.value,
                valueType: 'select' as const,
            })),
            deleteKeys: patch.deleteKeys ?? [],
        }),
        validatePropertyPatch: async (patch) => patch,
        updateProperties: async (input) => {
            propertyUpdates.push(input);
            return {
                note: {
                    id: input.id,
                    title: input.noteData?.title ?? 'Existing',
                    layout: input.noteData?.layout ?? 'wide',
                    updatedAt: new Date('2026-05-28T00:00:01.000Z'),
                },
                snapshot: {
                    id: '13',
                    createdAt: '2026-05-28T00:00:00.500Z',
                    meta: { label: 'MCP' },
                },
            };
        },
    });

    const result = await service.updateNoteMetadata({
        id: 7,
        expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
        title: 'Renamed',
        properties: {
            set: [{ key: 'state', value: 'todo' }],
            deleteKeys: ['project'],
        },
    });

    assert.equal(result.status, 'applied');
    assert.deepEqual(propertyUpdates, [
        {
            id: 7,
            patch: {
                set: [{ key: 'state', name: 'State', value: 'todo', valueType: 'select' }],
                deleteKeys: ['project'],
            },
            expectedUpdatedAt: '2026-05-28T00:00:00.000Z',
            noteData: {
                title: 'Renamed',
            },
            snapshotMeta: '{"entrypoint":"mcp","label":"MCP"}',
        },
    ]);
});
