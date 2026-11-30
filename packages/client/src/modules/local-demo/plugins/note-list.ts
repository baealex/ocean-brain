import type { Note } from '~/models/note.model';
import type { NoteListFilter } from '~/models/note-list.model';
import { toNoteListFilter, validateNoteListRouteFilter } from '~/modules/note-list-filter';
import { success } from '../response';
import type { LocalDemoPlugin, LocalDemoState } from '../types';
import { applyPropertyFilters, listNotesByTags, paginate, withContentPreview } from '../utils';
import { localCombinedWorkspaceIds, localNoteMatchesConditions, localWorkspace } from '../workspace';

const SORT_FIELDS = ['updatedAt', 'createdAt', 'title'] as const;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const readFilter = (state: LocalDemoState, value: unknown): NoteListFilter => {
    const input = isRecord(value) ? value : {};
    const workspace = input.workspaceId == null ? undefined : localWorkspace(state, input.workspaceId);
    const fields = Array.isArray(input.propertyFilters) ? input.propertyFilters : [];
    if (fields.length > 0 && !workspace) throw new Error('Choose one workspace before filtering by its fields.');

    return toNoteListFilter({
        ...validateNoteListRouteFilter({
            q: input.query,
            tags: input.tagNames,
            tagMode: input.mode,
            pinned: input.pinned,
            updated: input.updatedWithinDays,
            fields: fields.map((filter) => {
                const definition = state.propertyDefinitions.find(
                    (item) => isRecord(filter) && item.key === filter.key,
                );
                return isRecord(filter) ? { ...filter, name: definition?.name ?? filter.key } : filter;
            }),
        }),
        workspace,
        sortBy: SORT_FIELDS.find((field) => field === input.sortBy) ?? 'updatedAt',
        sortOrder: input.sortOrder === 'asc' ? 'asc' : 'desc',
        pinnedFirst: input.pinnedFirst === true,
    });
};

const listNotes = (state: LocalDemoState, filter: NoteListFilter): Note[] => {
    const combined = localCombinedWorkspaceIds(state);
    const scoped = state.notes.filter(
        (note) =>
            (filter.workspaceId
                ? (note.workspaceId ?? '1') === filter.workspaceId
                : combined.has(note.workspaceId ?? '1')) && localNoteMatchesConditions(note, filter),
    );
    const direction = filter.sortOrder === 'asc' ? 1 : -1;

    return applyPropertyFilters(
        listNotesByTags({ ...state, notes: scoped }, filter.tagNames, filter.mode),
        filter.propertyFilters,
    ).sort((a, b) => {
        if (filter.pinnedFirst && a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return a[filter.sortBy].localeCompare(b[filter.sortBy]) * direction;
    });
};

export const noteListLocalPlugin: LocalDemoPlugin = {
    name: 'note-list',
    graphHandlers: {
        FetchNoteList: ({ state, variables }) => {
            const notes = listNotes(state, readFilter(state, variables.filter));
            return success({
                noteList: { totalCount: notes.length, notes: withContentPreview(paginate(notes, variables)) },
            });
        },
    },
};
