import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graphql } from 'graphql';
import { createNotePropertyDefinition } from '~/features/note/services/properties.js';
import {
    createView,
    createViewGroup,
    getViewNotes,
    getViewWorkspace,
    updateView,
} from '~/features/view/services/workspace.js';
import { createWorkspace, updateWorkspace } from '~/features/workspace/service.js';
import models from '~/models.js';
import schema from '~/schema/index.js';
import { getNoteList } from './service.js';

const DAY_MS = 24 * 60 * 60 * 1000;

const createNote = (data: {
    title: string;
    workspaceId?: number;
    pinned?: boolean;
    tags?: string[];
    updatedAt?: Date;
}) =>
    models.note.create({
        data: {
            title: data.title,
            content: '[]',
            searchableText: data.title.toLowerCase(),
            searchableTextVersion: 1,
            workspaceId: data.workspaceId ?? 1,
            pinned: data.pinned ?? false,
            ...(data.updatedAt ? { updatedAt: data.updatedAt } : {}),
            ...(data.tags
                ? { tags: { connectOrCreate: data.tags.map((name) => ({ where: { name }, create: { name } })) } }
                : {}),
        },
    });

// GraphQL returns null-prototype objects, which never deep-equal object literals.
const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
const titles = (result: { notes: { title: string }[] }) => result.notes.map((note) => note.title).sort();

test('the combined list leaves out workspaces that opted out or are archived, and still opens them directly', async () => {
    const tasks = await createWorkspace('Task');
    const purchases = await createWorkspace('Purchases');
    const archive = await createWorkspace('Old');
    await createNote({ title: 'Guide' });
    await createNote({ title: 'Fix bug', workspaceId: tasks.id });
    await createNote({ title: 'Order 1', workspaceId: purchases.id });
    await createNote({ title: 'Old memo', workspaceId: archive.id });
    await updateWorkspace(String(purchases.id), { includedInAll: false });
    await updateWorkspace(String(archive.id), { archived: true });

    const all = await getNoteList();
    assert.deepEqual(titles(all), ['Fix bug', 'Guide']);
    assert.equal(all.totalCount, 2);
    assert.deepEqual(titles(await getNoteList({ workspaceId: String(purchases.id) })), ['Order 1']);
    assert.deepEqual(titles(await getNoteList({ workspaceId: String(archive.id) })), ['Old memo']);
});

test('the note list combines search words, tags, pinned state, and update period', async () => {
    const tasks = await createWorkspace('Task');
    await createNote({ title: 'Blex roadmap', tags: ['@dev', '@plan'], pinned: true });
    await createNote({ title: 'Blex cleanup', tags: ['@dev'], workspaceId: tasks.id });
    await createNote({ title: 'Blex archive', tags: ['@dev'], updatedAt: new Date(Date.now() - 40 * DAY_MS) });
    await createNote({ title: 'Grocery list', tags: ['@life'] });

    assert.deepEqual(titles(await getNoteList({ query: 'blex' })), ['Blex archive', 'Blex cleanup', 'Blex roadmap']);
    assert.deepEqual(titles(await getNoteList({ query: 'blex -archive' })), ['Blex cleanup', 'Blex roadmap']);
    assert.deepEqual(titles(await getNoteList({ tagNames: ['@dev', '@plan'] })), ['Blex roadmap']);
    assert.deepEqual(titles(await getNoteList({ tagNames: ['@plan', '@life'], mode: 'or' })), [
        'Blex roadmap',
        'Grocery list',
    ]);
    assert.deepEqual(titles(await getNoteList({ pinned: true })), ['Blex roadmap']);
    assert.deepEqual(titles(await getNoteList({ tagNames: ['@dev'], updatedWithinDays: 30 })), [
        'Blex cleanup',
        'Blex roadmap',
    ]);
    assert.deepEqual(
        (await getNoteList({ query: 'blex', sortBy: 'title', sortOrder: 'asc', pinnedFirst: true })).notes.map(
            (note) => note.title,
        ),
        ['Blex roadmap', 'Blex archive', 'Blex cleanup'],
    );
    const page = await getNoteList({ query: 'blex', sortBy: 'title', sortOrder: 'asc' }, { limit: 1, offset: 1 });
    assert.deepEqual(titles(page), ['Blex cleanup']);
    assert.equal(page.totalCount, 3);
});

test('field filters need one workspace because fields belong to a workspace', async () => {
    const tasks = await createWorkspace('Task');
    await createNotePropertyDefinition({
        workspaceId: tasks.id,
        key: 'list-status',
        name: 'Status',
        valueType: 'select',
        options: [{ value: 'todo', label: 'Todo' }],
    });
    await createNote({ title: 'Unsorted task', workspaceId: tasks.id });
    const filter = { key: 'list-status', valueType: 'select', operator: 'notExists' } as const;

    await assert.rejects(getNoteList({ propertyFilters: [filter] }), /Choose one workspace/);
    assert.deepEqual(titles(await getNoteList({ workspaceId: String(tasks.id), propertyFilters: [filter] })), [
        'Unsorted task',
    ]);
    await assert.rejects(
        getNoteList({
            workspaceId: String(tasks.id),
            propertyFilters: [{ ...filter, operator: 'equals', value: 'missing' }],
        }),
        /option missing is not defined/,
    );
});

test('a view saved from the note list keeps its extra conditions and appears in its workspace views', async () => {
    const tasks = await createWorkspace('Task');
    const purchases = await createWorkspace('Purchases');
    await updateWorkspace(String(purchases.id), { includedInAll: false });
    await createNote({ title: 'Blex pinned', pinned: true });
    await createNote({ title: 'Blex task', workspaceId: tasks.id, pinned: true });
    await createNote({ title: 'Blex old', pinned: true, updatedAt: new Date(Date.now() - 40 * DAY_MS) });
    await createNote({ title: 'Blex order', workspaceId: purchases.id, pinned: true });
    await createNote({ title: 'Other', pinned: true });
    const group = await createViewGroup('Saved', tasks.id);

    const view = await createView(group.id, {
        title: 'Blex everywhere',
        allWorkspaces: true,
        query: 'blex',
        pinned: true,
        updatedWithinDays: 30,
    });
    assert.deepEqual(
        {
            workspaceId: view.workspaceId,
            allWorkspaces: view.allWorkspaces,
            query: view.query,
            pinned: view.pinned,
            updatedWithinDays: view.updatedWithinDays,
        },
        { workspaceId: String(tasks.id), allWorkspaces: true, query: 'blex', pinned: true, updatedWithinDays: 30 },
    );
    assert.deepEqual(titles((await getViewNotes(view.id, { limit: 20, offset: 0 })) ?? { notes: [] }), [
        'Blex pinned',
        'Blex task',
    ]);
    assert.deepEqual(
        (await getViewWorkspace(tasks.id)).groups[0]?.views.map((item) => item.title),
        ['Blex everywhere'],
    );

    // Editing the view elsewhere without mentioning these conditions keeps them.
    const renamed = await updateView(view.id, { title: 'Renamed' });
    assert.equal(renamed.query, 'blex');
    assert.equal(renamed.allWorkspaces, true);
    const narrowed = await updateView(view.id, { title: 'Renamed', allWorkspaces: false, updatedWithinDays: null });
    assert.equal(narrowed.updatedWithinDays, null);
    assert.deepEqual(titles((await getViewNotes(view.id, { limit: 20, offset: 0 })) ?? { notes: [] }), ['Blex task']);

    await createNotePropertyDefinition({
        workspaceId: tasks.id,
        key: 'saved-status',
        name: 'Status',
        valueType: 'select',
        options: [{ value: 'todo', label: 'Todo' }],
    });
    await assert.rejects(
        createView(group.id, {
            allWorkspaces: true,
            propertyFilters: [{ key: 'saved-status', valueType: 'select', operator: 'exists' }],
        }),
        /cannot filter by fields/,
    );
});

test('GraphQL exposes the note list and the workspace opt-out', async () => {
    const purchases = await createWorkspace('Purchases');
    await createNote({ title: 'Visible' });
    await createNote({ title: 'Order', workspaceId: purchases.id });

    const updated = await graphql({
        schema,
        source: `mutation($id: ID!) { updateWorkspace(id: $id, input: { includedInAll: false }) { id includedInAll } }`,
        variableValues: { id: String(purchases.id) },
    });
    assert.deepEqual(plain(updated.data?.updateWorkspace), { id: String(purchases.id), includedInAll: false });

    const list = await graphql({
        schema,
        source: `query {
            noteList(pagination: { limit: 10, offset: 0 }) { totalCount notes { title workspace { name } } }
        }`,
    });
    assert.equal(list.errors, undefined);
    assert.deepEqual(plain(list.data), {
        noteList: { totalCount: 1, notes: [{ title: 'Visible', workspace: { name: 'Notes' } }] },
    });

    const rejected = await graphql({
        schema,
        source: `query { noteList(filter: { propertyFilters: [{ key: "x", valueType: text, operator: exists }] }) { totalCount } }`,
    });
    assert.equal(rejected.errors?.[0]?.extensions?.code, 'INVALID_NOTE_PROPERTY_INPUT');
});

test('pages reading every workspace can leave out hidden and archived ones, while tools still read all', async () => {
    const purchases = await createWorkspace('Purchases');
    const archive = await createWorkspace('Old');
    await createNote({ title: 'Shared visible', tags: ['@scope'] });
    await createNote({ title: 'Shared order', workspaceId: purchases.id, tags: ['@scope'] });
    await createNote({ title: 'Shared old', workspaceId: archive.id, tags: ['@scope'] });
    await updateWorkspace(String(purchases.id), { includedInAll: false });
    await updateWorkspace(String(archive.id), { archived: true });

    const run = async (scope: string) => {
        const result = await graphql({
            schema,
            source: `query {
                searchNotes(query: "shared", pagination: { limit: 10, offset: 0 }, mode: LEXICAL, scope: ${scope}) { totalCount notes { title } }
                notesByTagNames(tagNames: ["@scope"], mode: and, pagination: { limit: 10, offset: 0 }, scope: ${scope}) { totalCount }
                allTags(searchFilter: { query: "@scope" }, pagination: { limit: 10, offset: 0 }, scope: ${scope}) { tags { name referenceCount } }
            }`,
        });
        assert.equal(result.errors, undefined);
        return plain(result.data);
    };

    assert.deepEqual(await run('{ kind: all, listedOnly: true }'), {
        searchNotes: { totalCount: 1, notes: [{ title: 'Shared visible' }] },
        notesByTagNames: { totalCount: 1 },
        allTags: { tags: [{ name: '@scope', referenceCount: 1 }] },
    });
    const everything = await run('{ kind: all }');
    assert.equal(everything.searchNotes.totalCount, 3);
    assert.equal(everything.notesByTagNames.totalCount, 3);
    assert.equal(everything.allTags.tags[0].referenceCount, 3);
});
