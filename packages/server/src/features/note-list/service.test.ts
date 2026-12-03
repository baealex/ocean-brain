import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graphql } from 'graphql';
import { createNotePropertyDefinition, setNotePropertyValues } from '~/features/note/services/properties.js';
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

const plain = (value: unknown) => JSON.parse(JSON.stringify(value));
const titles = (result: { notes: { title: string }[] }) => result.notes.map((note) => note.title).sort();

const due = { key: 'due', name: 'Due date', valueType: 'date' } as const;
const cost = { key: 'cost', name: 'Cost', valueType: 'number' } as const;

const createComparisonNotes = async () => {
    const workspace = await createWorkspace('Tasks');
    await createNotePropertyDefinition({ ...due, workspaceId: workspace.id });
    await createNotePropertyDefinition({ ...cost, workspaceId: workspace.id });
    for (const [title, date, number] of [
        ['Early', '2026-01-01', '-3.5'],
        ['Boundary', '2026-02-01', '2'],
        ['Late', '2026-03-01', '10'],
    ]) {
        const note = await createNote({ title, workspaceId: workspace.id });
        await models.$transaction((tx) =>
            setNotePropertyValues(tx, note.id, {
                set: [
                    { ...due, value: date },
                    { ...cost, value: number },
                ],
            }),
        );
    }
    await createNote({ title: 'Missing fields', workspaceId: workspace.id });
    return workspace.id;
};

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

test('the note list applies strict date and number comparisons from GraphQL variables', async () => {
    const workspaceId = String(await createComparisonNotes());

    for (const [{ key, valueType }, operator, value, title] of [
        [due, 'before', '2026-02-01', 'Early'],
        [due, 'after', '2026-02-01', 'Late'],
        [cost, 'before', '2', 'Early'],
        [cost, 'after', '2', 'Late'],
    ] as const) {
        const list = await graphql({
            schema,
            source: `query FetchNoteList($filter: NoteListFilterInput) {
                noteList(filter: $filter) { totalCount notes { title } }
            }`,
            variableValues: { filter: { workspaceId, propertyFilters: [{ key, valueType, operator, value }] } },
        });

        assert.equal(list.errors, undefined);
        assert.deepEqual(plain(list.data), { noteList: { totalCount: 1, notes: [{ title }] } });
    }
});

test('a saved view preserves both comparison filters and uses them when reading its notes', async () => {
    const workspaceId = await createComparisonNotes();
    const group = await createViewGroup('Saved lists', workspaceId);
    const propertyFilters = [
        { key: due.key, valueType: due.valueType, operator: 'before', value: '2026-03-01' },
        { key: cost.key, valueType: cost.valueType, operator: 'after', value: '-3.5' },
    ];

    const created = await graphql({
        schema,
        source: `mutation CreateView($groupId: ID!, $input: ViewInput!) {
            createView(groupId: $groupId, input: $input) { id }
        }`,
        variableValues: { groupId: group.id, input: { title: 'Matching notes', propertyFilters } },
    });
    assert.equal(created.errors, undefined);
    const view = created.data?.createView;
    assert.ok(view && typeof view === 'object' && 'id' in view && typeof view.id === 'string');
    const result = await graphql({
        schema,
        source: `query($id: ID!) {
            view(id: $id) { propertyFilters { key name valueType operator value } }
            viewNotes(id: $id) { totalCount notes { title } }
        }`,
        variableValues: { id: view.id },
    });

    assert.equal(result.errors, undefined);
    assert.deepEqual(plain(result.data), {
        view: {
            propertyFilters: [
                { ...propertyFilters[0], name: due.name },
                { ...propertyFilters[1], name: cost.name },
            ],
        },
        viewNotes: { totalCount: 1, notes: [{ title: 'Boundary' }] },
    });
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
