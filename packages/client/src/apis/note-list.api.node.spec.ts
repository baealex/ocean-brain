import type { NoteListFilter } from '~/models/note-list.model';
import { graphQuery } from '~/modules/graph-query';
import { fetchNoteList } from './note-list.api';

vi.mock('~/modules/graph-query', () => ({ graphQuery: vi.fn() }));

it('sends comparison thresholds as GraphQL strings and omits field display names', async () => {
    const filter: NoteListFilter = {
        workspaceId: '1',
        query: '',
        tagNames: [],
        mode: 'and',
        propertyFilters: [
            { key: 'due', name: 'Due date', valueType: 'date', operator: 'before', value: '2026-01-01' },
            { key: 'cost', name: 'Cost', valueType: 'number', operator: 'after', value: '-3.5' },
        ],
        pinned: false,
        updatedWithinDays: null,
        sortBy: 'updatedAt',
        sortOrder: 'desc',
        pinnedFirst: false,
    };

    await fetchNoteList({ filter, limit: 10, offset: 0 });

    expect(graphQuery).toHaveBeenCalledWith(expect.stringContaining('$filter: NoteListFilterInput'), {
        filter: {
            ...filter,
            propertyFilters: [
                { key: 'due', valueType: 'date', operator: 'before', value: '2026-01-01' },
                { key: 'cost', valueType: 'number', operator: 'after', value: '-3.5' },
            ],
        },
        pagination: { limit: 10, offset: 0 },
    });
});
