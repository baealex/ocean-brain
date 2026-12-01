import type { FetchImagesParams } from '~/apis/image.api';
import type {
    FetchNotePropertyKeysParams,
    FetchNotesByTagNamesParams,
    FetchNotesParams,
    FetchTagNotesParams,
} from '~/apis/note.api';
import type { FetchNoteListParams } from '~/apis/note-list.api';
import type { FetchPlaceholdersParams } from '~/apis/placeholder.api';
import type {
    FetchOpenReminderOverviewParams,
    FetchRemindersParams,
    ReminderPaginationParams,
} from '~/apis/reminder.api';
import type { FetchSearchNotesParams } from '~/apis/search.api';
import type { FetchTagsParams } from '~/apis/tag.api';
import type { ViewCalendarDateField } from '~/models/view.model';
import type { WorkspaceScope } from '~/models/workspace.model';

const normalizeFields = (fields?: FetchNotesParams['fields']) => {
    if (!fields || fields.length === 0) {
        return null;
    }

    return [...new Set(fields)].sort();
};

const normalizeTagNames = (tagNames?: FetchNotesByTagNamesParams['tagNames']) => {
    if (!tagNames || tagNames.length === 0) {
        return [];
    }

    return [...new Set(tagNames.map((tagName) => tagName.trim()).filter(Boolean))].sort();
};

const normalizePlaceholderFields = (fields?: FetchPlaceholdersParams['fields']) => {
    if (!fields || fields.length === 0) {
        return null;
    }

    return [...new Set(fields)].sort();
};

export const queryKeys = {
    markdownImport: { context: (workspaceId: string) => ['markdown-import', 'context', { workspaceId }] as const },
    workspaces: {
        all: () => ['workspaces'] as const,
        list: () => ['workspaces', 'list'] as const,
        movePreview: (noteId: string, targetWorkspaceId: string) =>
            ['workspaces', 'move-preview', { noteId, targetWorkspaceId }] as const,
        snapshotRestoreContext: (id: string) => ['workspaces', 'snapshot-restore', { id }] as const,
    },
    navigation: { settings: () => ['navigation', 'settings'] as const },
    integrations: { all: () => ['integrations'] as const, list: () => ['integrations', 'list'] as const },
    mcp: { status: () => ['mcp-admin', 'status'] as const },
    notes: {
        all: () => ['notes'] as const,
        listAll: () => ['notes', 'list'] as const,
        list: (params: FetchNotesParams = {}) =>
            [
                'notes',
                'list',
                {
                    ...(params.scope ? { scope: params.scope } : {}),
                    limit: params.limit ?? 25,
                    offset: params.offset ?? 0,
                    query: params.query ?? '',
                    sortBy: params.sortBy ?? null,
                    sortOrder: params.sortOrder ?? null,
                    pinnedFirst: params.pinnedFirst ?? null,
                    fields: normalizeFields(params.fields),
                },
            ] as const,
        filteredListPages: (params: FetchNoteListParams) => ['notes', 'list', 'filtered-pages', params] as const,
        tagListAll: () => ['notes', 'tag-list'] as const,
        tagListPages: (params: FetchTagNotesParams) => ['notes', 'tag-list', 'pages', params] as const,
        tagList: (params: FetchTagNotesParams = {}) =>
            [
                'notes',
                'tag-list',
                {
                    ...(params.scope ? { scope: params.scope } : {}),
                    limit: params.limit ?? 25,
                    offset: params.offset ?? 0,
                    query: params.query ?? '',
                },
            ] as const,
        tagNameListAll: () => ['notes', 'tag-name-list'] as const,
        tagNameList: (params: FetchNotesByTagNamesParams) =>
            [
                'notes',
                'tag-name-list',
                {
                    ...(params.scope ? { scope: params.scope } : {}),
                    limit: params.limit ?? 25,
                    offset: params.offset ?? 0,
                    mode: params.mode ?? 'and',
                    tagNames: normalizeTagNames(params.tagNames),
                },
            ] as const,
        detail: (id: string) => ['notes', 'detail', { id }] as const,
        snapshots: (id: string, limit = 10) =>
            [
                'notes',
                'snapshots',
                {
                    id,
                    limit,
                },
            ] as const,
        snapshotDetail: (id: string) => ['notes', 'snapshot-detail', { id }] as const,
        trashAll: () => ['notes', 'trash'] as const,
        trash: (params: Pick<FetchNotesParams, 'limit' | 'offset' | 'scope'> = {}) =>
            [
                'notes',
                'trash',
                {
                    ...(params.scope ? { scope: params.scope } : {}),
                    limit: params.limit ?? 25,
                    offset: params.offset ?? 0,
                },
            ] as const,
        trashDetail: (id: string) => ['notes', 'trash', 'detail', { id }] as const,
        pinned: (scope?: WorkspaceScope) =>
            scope ? (['notes', 'pinned', { scope }] as const) : (['notes', 'pinned'] as const),
        backReferencesAll: () => ['notes', 'back-references'] as const,
        backReferences: (noteId: string) => ['notes', 'back-references', { noteId }] as const,
        backReferenceDetails: (noteId: string) => ['notes', 'back-references', { noteId }, 'details'] as const,
        graph: (scope?: WorkspaceScope) =>
            scope ? (['notes', 'graph', { scope }] as const) : (['notes', 'graph'] as const),
        propertyKeysAll: () => ['notes', 'property-keys'] as const,
        propertyKeysCatalog: (scope?: WorkspaceScope) =>
            scope
                ? (['notes', 'property-keys', 'catalog', { scope }] as const)
                : (['notes', 'property-keys', 'catalog'] as const),
        propertyKeys: (params: FetchNotePropertyKeysParams = {}) =>
            [
                'notes',
                'property-keys',
                {
                    query: params.query ?? '',
                    ...(params.scope ? { scope: params.scope } : {}),
                    limit: params.limit ?? 50,
                    offset: params.offset ?? 0,
                },
            ] as const,
    },
    tags: {
        all: () => ['tags'] as const,
        listPages: (params: FetchTagsParams) => ['tags', 'list', 'pages', params] as const,
        list: (params: FetchTagsParams = {}) =>
            [
                'tags',
                'list',
                {
                    ...(params.scope ? { scope: params.scope } : {}),
                    limit: params.limit ?? 50,
                    offset: params.offset ?? 0,
                    query: params.query ?? '',
                    sortBy: params.sortBy ?? 'referenceCount',
                    sortOrder: params.sortOrder ?? 'desc',
                },
            ] as const,
    },
    images: {
        all: () => ['images'] as const,
        listAll: () => ['images', 'list'] as const,
        list: (params: FetchImagesParams = {}) =>
            [
                'images',
                'list',
                {
                    limit: params.limit ?? 50,
                    offset: params.offset ?? 0,
                },
            ] as const,
        detail: (id: string) => ['images', 'detail', { id }] as const,
        notes: (id: string) => ['images', 'notes', { id }] as const,
    },
    reminders: {
        all: () => ['reminders'] as const,
        listAll: () => ['reminders', 'list'] as const,
        listPages: (params: FetchRemindersParams) => ['reminders', 'list', 'pages', params] as const,
        list: ({ filter, limit = 25, offset = 0, scope }: FetchRemindersParams) =>
            [
                'reminders',
                'list',
                {
                    ...(scope ? { scope } : {}),
                    filter: {
                        status: filter.status,
                        priority: filter.priority ?? null,
                        start: filter.start ?? null,
                        end: filter.end ?? null,
                        sortBy: filter.sortBy ?? 'reminderDate',
                        sortOrder: filter.sortOrder ?? 'asc',
                    },
                    limit,
                    offset,
                },
            ] as const,
        overview: ({ now, tomorrow, priority, limit = 5, scope }: FetchOpenReminderOverviewParams) =>
            [
                'reminders',
                'overview',
                {
                    ...(scope ? { scope } : {}),
                    now,
                    tomorrow,
                    priority: priority ?? null,
                    limit,
                },
            ] as const,
        note: (noteId: string, params: ReminderPaginationParams = {}) =>
            [
                'reminders',
                'note',
                noteId,
                {
                    limit: params.limit ?? 10,
                    offset: params.offset ?? 0,
                },
            ] as const,
        noteAllPages: (noteId: string) => ['reminders', 'note', noteId] as const,
        upcoming: (params: ReminderPaginationParams = {}) =>
            [
                'reminders',
                'upcoming',
                {
                    limit: params.limit ?? 10,
                    offset: params.offset ?? 0,
                },
            ] as const,
        upcomingAllPages: () => ['reminders', 'upcoming'] as const,
        inDateRangeAll: () => ['reminders', 'in-date-range'] as const,
        inDateRange: (year: number, month: number, scope?: WorkspaceScope) =>
            [
                'reminders',
                'in-date-range',
                {
                    year,
                    month,
                    ...(scope ? { scope } : {}),
                },
            ] as const,
    },
    placeholders: {
        all: () => ['placeholders'] as const,
        listAll: () => ['placeholders', 'list'] as const,
        list: (params: FetchPlaceholdersParams = {}) =>
            [
                'placeholders',
                'list',
                {
                    limit: params.limit ?? 25,
                    offset: params.offset ?? 0,
                    query: params.query ?? '',
                    fields: normalizePlaceholderFields(params.fields),
                },
            ] as const,
    },
    calendar: {
        all: () => ['calendar'] as const,
        notesInDateRange: (year: number, month: number, scope?: WorkspaceScope) =>
            [
                'calendar',
                'notes-in-date-range',
                {
                    year,
                    month,
                    ...(scope ? { scope } : {}),
                },
            ] as const,
    },
    views: {
        all: () => ['views'] as const,
        workspace: (workspaceId?: string) =>
            workspaceId ? (['views', 'workspace', { workspaceId }] as const) : (['views', 'workspace'] as const),
        view: (id: string) => ['views', 'view', { id }] as const,
        noteCreationContext: (viewId: string, groupValue?: string | null) =>
            ['views', 'note-creation-context', { viewId, groupValue }] as const,
        viewNotesAll: () => ['views', 'view-notes'] as const,
        viewNotes: (
            id: string,
            params: {
                limit?: number;
                offset?: number;
                sortBy?: 'updatedAt' | 'createdAt' | 'title';
                sortOrder?: 'asc' | 'desc';
            } = {},
        ) =>
            [
                'views',
                'view-notes',
                {
                    id,
                    limit: params.limit ?? 25,
                    offset: params.offset ?? 0,
                    sortBy: params.sortBy ?? null,
                    sortOrder: params.sortOrder ?? null,
                },
            ] as const,
        viewBoardsAll: () => ['views', 'view-board'] as const,
        viewBoardAll: (id: string) => ['views', 'view-board', id] as const,
        viewBoardColumnPages: (id: string, groupPropertyKey: string, optionValue: string | null, pageSize: number) =>
            [
                'views',
                'view-board',
                id,
                {
                    groupPropertyKey,
                    optionValue,
                    pageSize,
                },
            ] as const,
        viewCalendarsAll: () => ['views', 'view-calendar'] as const,
        viewCalendar: (
            id: string,
            params: {
                year: number;
                month: number;
                dateField: ViewCalendarDateField;
                propertyKey?: string | null;
            },
        ) =>
            [
                'views',
                'view-calendar',
                id,
                {
                    year: params.year,
                    month: params.month,
                    dateField: params.dateField,
                    propertyKey: params.propertyKey ?? null,
                },
            ] as const,
    },
    search: {
        all: () => ['search'] as const,
        resultsAll: () => ['search', 'results'] as const,
        results: (params: FetchSearchNotesParams) =>
            [
                'search',
                'results',
                {
                    ...(params.scope ? { scope: params.scope } : {}),
                    query: params.query.trim(),
                    limit: params.limit ?? 25,
                    offset: params.offset ?? 0,
                    mode: params.mode ?? 'hybrid',
                },
            ] as const,
        relatedAll: () => ['search', 'related'] as const,
        related: (noteId: string, limit = 5, scope?: WorkspaceScope) =>
            ['search', 'related', { noteId, limit, ...(scope ? { scope } : {}) }] as const,
        adminStatus: () => ['search', 'admin-status'] as const,
    },
    ui: { heroBanner: () => ['ui', 'hero-banner'] as const },
} as const;

export const getPinnedNoteQueryKey = () => queryKeys.notes.pinned();
export const getBackReferencesQueryKey = (noteId: string) => queryKeys.notes.backReferences(noteId);
