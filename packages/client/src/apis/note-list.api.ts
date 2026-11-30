import type { Note } from '~/models/note.model';
import type { NoteListFilter } from '~/models/note-list.model';
import { graphQuery } from '~/modules/graph-query';

export interface FetchNoteListParams {
    filter: NoteListFilter;
    limit: number;
    offset: number;
}

// The server reads field names from its own definitions, so only the condition is sent.
const toFilterInput = (filter: NoteListFilter) => ({
    ...filter,
    propertyFilters: filter.propertyFilters.map(({ key, valueType, operator, value }) => ({
        key,
        valueType,
        operator,
        value: value ?? null,
    })),
});

export const fetchNoteList = ({ filter, limit, offset }: FetchNoteListParams) =>
    graphQuery<{ noteList: { totalCount: number; notes: Note[] } }>(
        `query FetchNoteList($filter: NoteListFilterInput, $pagination: PaginationInput) {
    noteList(filter: $filter, pagination: $pagination) {
        totalCount
        notes { workspaceId id title contentPreview pinned createdAt updatedAt tags { id name } }
    }
}`,
        { filter: toFilterInput(filter), pagination: { limit, offset } },
    );
