import { fetchNoteList } from '~/apis/note-list.api';
import { createView, fetchView, fetchViewNotes, fetchViewWorkspace } from '~/apis/view.api';
import type { Note } from '~/models/note.model';
import { toNoteListFilter, validateNoteListRouteFilter } from '~/modules/note-list-filter';
import { createLocalDemoState } from '~/test/local-demo-state';
import { localDemoStore } from '../store';
import { noteListLocalPlugin } from './note-list';

vi.mock('~/modules/demo-mode', () => ({ isLocalOnlyDemoMode: () => true }));

const note = (id: string, workspaceId: string, extra: Partial<Note> = {}): Note => ({
    id,
    workspaceId,
    title: `Note ${id}`,
    content: '[]',
    createdAt: '1',
    updatedAt: String(Date.now()),
    pinned: false,
    order: 0,
    layout: 'wide',
    tags: [],
    ...extra,
});

const createState = () => {
    const state = createLocalDemoState();
    state.workspaces.push({ ...state.workspaces[0], id: '2', name: 'Purchases', includedInAll: false });
    state.notes = [
        note('a', '1', { tags: [{ id: 't', name: '@dev' }], pinned: true }),
        note('b', '1', { updatedAt: String(Date.now() - 40 * 24 * 60 * 60 * 1000) }),
        note('c', '2'),
    ];
    return state;
};

const run = (state: ReturnType<typeof createState>, name: string, variables: Record<string, unknown>) => {
    const save = vi.fn();
    const response = noteListLocalPlugin.graphHandlers?.[name]({ state, variables, save });
    return { response: JSON.parse(JSON.stringify(response)), save };
};

const listIds = (state: ReturnType<typeof createState>, filter?: Record<string, unknown>) =>
    run(state, 'FetchNoteList', { filter, pagination: { limit: 10, offset: 0 } }).response.noteList.notes.map(
        (item: Note) => item.id,
    );

const dueDate = { key: 'due', name: 'Due date', valueType: 'date' } as const;
const cost = { key: 'cost', name: 'Cost', valueType: 'number' } as const;

const createComparisonState = () => {
    const state = createLocalDemoState();
    state.viewWorkspace.groups = [{ id: 'saved', title: 'Saved lists', order: 0, views: [] }];
    state.propertyDefinitions = [dueDate, cost].map((field) => ({ ...field, options: [], updatedAt: '0' }));
    state.notes = [
        ['early', '2026-01-01', '-3.5'],
        ['boundary', '2026-02-01', '2'],
        ['late', '2026-03-01', '10'],
    ].map(([id, date, number]) =>
        note(id, '1', {
            properties: [
                { ...dueDate, value: date, createdAt: '0', updatedAt: '0' },
                { ...cost, value: number, createdAt: '0', updatedAt: '0' },
            ],
        }),
    );
    state.notes.push(note('missing', '1'));
    vi.spyOn(localDemoStore, 'read').mockReturnValue(state);
};

describe('noteListLocalPlugin', () => {
    afterEach(() => vi.restoreAllMocks());

    it('hides opted-out workspaces from the combined list but opens them directly', () => {
        const state = createState();

        expect(listIds(state).sort()).toEqual(['a', 'b']);
        expect(listIds(state, { workspaceId: '2' })).toEqual(['c']);
    });

    it('applies tag, pinned, and update period filters', () => {
        const state = createState();

        expect(listIds(state, { tagNames: ['@dev'] })).toEqual(['a']);
        expect(listIds(state, { pinned: true })).toEqual(['a']);
        expect(listIds(state, { updatedWithinDays: 30 })).toEqual(['a']);
    });

    it('rejects field filters without a workspace', () => {
        const state = createState();
        const filter = { propertyFilters: [{ key: 'status', valueType: 'select', operator: 'exists' }] };

        expect(() => run(state, 'FetchNoteList', { filter })).toThrow('Choose one workspace');
    });

    it.each([
        [dueDate, 'before', '2026-02-01', 'early'],
        [dueDate, 'after', '2026-02-01', 'late'],
        [cost, 'before', '2', 'early'],
        [cost, 'after', '2', 'late'],
    ] as const)('applies a strict %s %s comparison from the Notes URL', async (field, operator, value, id) => {
        createComparisonState();
        const filter = toNoteListFilter({
            ...validateNoteListRouteFilter({ fields: [{ ...field, operator, value }] }),
            workspace: '1',
            sortBy: 'title',
            sortOrder: 'asc',
            pinnedFirst: false,
        });

        const response = await fetchNoteList({ filter, limit: 10, offset: 0 });

        expect(response).toMatchObject({ type: 'success', noteList: { totalCount: 1, notes: [{ id }] } });
    });

    it('reads the comparison filters and matching notes from a saved view', async () => {
        createComparisonState();
        const propertyFilters = [
            { key: dueDate.key, valueType: dueDate.valueType, operator: 'before', value: '2026-03-01' },
            { key: cost.key, valueType: cost.valueType, operator: 'after', value: '-3.5' },
        ] as const;

        const created = await createView('saved', { title: 'Matching notes', propertyFilters: [...propertyFilters] });
        if (created.type === 'error') throw new Error(created.errors[0].message);
        const id = created.createView.id;
        const savedView = {
            id,
            propertyFilters: [
                { ...propertyFilters[0], name: dueDate.name },
                { ...propertyFilters[1], name: cost.name },
            ],
        };

        expect(await fetchView(id)).toMatchObject({ type: 'success', view: savedView });
        expect(await fetchViewWorkspace('1')).toMatchObject({
            type: 'success',
            viewWorkspace: { groups: [{ id: 'saved', views: [savedView] }] },
        });
        expect(await fetchViewNotes(id)).toMatchObject({
            type: 'success',
            viewNotes: { totalCount: 1, notes: [{ id: 'boundary' }] },
        });
    });
});
