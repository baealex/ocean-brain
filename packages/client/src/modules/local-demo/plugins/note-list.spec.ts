import type { Note } from '~/models/note.model';
import { createLocalDemoState } from '~/test/local-demo-state';

import { noteListLocalPlugin } from './note-list';

const note = (id: string, workspaceId: string, extra: Partial<Note> = {}): Note => ({
    id,
    workspaceId,
    title: `Note ${id}`,
    content: '[]',
    createdAt: '1',
    updatedAt: String(Date.now()),
    pinned: false,
    order: 0,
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

describe('noteListLocalPlugin', () => {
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
});
