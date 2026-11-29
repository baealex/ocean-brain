import type { NoteListFilter } from '~/models/note-list.model';
import type {
    ViewPropertyFilter,
    ViewPropertyFilterOperator,
    ViewSortBy,
    ViewSortOrder,
    ViewTagFilterMatchMode,
} from '~/models/view.model';

export const UPDATED_PERIODS = [
    { days: 7, label: 'Last 7 days' },
    { days: 30, label: 'Last 30 days' },
    { days: 90, label: 'Last 90 days' },
    { days: 365, label: 'Last year' },
] as const;

const MAX_TAG_FILTERS = 20;
const MAX_FIELD_FILTERS = 10;
const VALUE_TYPES: readonly ViewPropertyFilter['valueType'][] = ['text', 'url', 'number', 'date', 'boolean', 'select'];
const OPERATORS: readonly ViewPropertyFilterOperator[] = [
    'equals',
    'notEquals',
    'contains',
    'notContains',
    'before',
    'after',
    'exists',
    'notExists',
];

/** The part of the note list filter that lives in the page address. */
export interface NoteListRouteFilter {
    q?: string;
    tags?: string[];
    tagMode?: 'or';
    pinned?: true;
    updated?: number;
    fields?: ViewPropertyFilter[];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

const parseFieldFilter = (value: unknown): ViewPropertyFilter | null => {
    if (!isRecord(value) || typeof value.key !== 'string' || !value.key.trim()) return null;
    const valueType = VALUE_TYPES.find((type) => type === value.valueType);
    const operator = OPERATORS.find((item) => item === value.operator);
    if (!valueType || !operator) return null;

    return {
        key: value.key.trim(),
        name: typeof value.name === 'string' && value.name.trim() ? value.name.trim() : value.key.trim(),
        valueType,
        operator,
        value: typeof value.value === 'string' ? value.value : null,
    };
};

export const validateNoteListRouteFilter = (search: Record<string, unknown>): NoteListRouteFilter => {
    const q = typeof search.q === 'string' ? search.q.trim().slice(0, 200) : '';
    const tags = Array.isArray(search.tags)
        ? [
              ...new Set(
                  search.tags
                      .filter((tag): tag is string => typeof tag === 'string')
                      .map((tag) => tag.trim())
                      .filter(Boolean),
              ),
          ].slice(0, MAX_TAG_FILTERS)
        : [];
    const updated = UPDATED_PERIODS.find((period) => period.days === Number(search.updated))?.days;
    const fields = Array.isArray(search.fields)
        ? search.fields
              .map(parseFieldFilter)
              .filter((filter): filter is ViewPropertyFilter => filter !== null)
              .slice(0, MAX_FIELD_FILTERS)
        : [];

    return {
        ...(q ? { q } : {}),
        ...(tags.length ? { tags } : {}),
        ...(tags.length > 1 && search.tagMode === 'or' ? { tagMode: 'or' as const } : {}),
        ...(search.pinned === true || search.pinned === 'true' ? { pinned: true as const } : {}),
        ...(updated ? { updated } : {}),
        ...(fields.length ? { fields } : {}),
    };
};

export interface NoteListRouteState extends NoteListRouteFilter {
    workspace?: string;
    sortBy: ViewSortBy;
    sortOrder: ViewSortOrder;
    pinnedFirst: boolean;
}

export const toNoteListFilter = (search: NoteListRouteState): NoteListFilter => {
    const workspaceId = search.workspace ?? null;
    const mode: ViewTagFilterMatchMode = search.tagMode === 'or' ? 'or' : 'and';

    return {
        workspaceId,
        query: search.q ?? '',
        tagNames: search.tags ?? [],
        mode,
        // Fields belong to one workspace, so they only apply while one is selected.
        propertyFilters: workspaceId ? (search.fields ?? []) : [],
        pinned: search.pinned === true,
        updatedWithinDays: search.updated ?? null,
        sortBy: search.sortBy,
        sortOrder: search.sortOrder,
        pinnedFirst: search.pinnedFirst,
    };
};

export const toNoteListRouteState = (filter: NoteListFilter): NoteListRouteState => ({
    ...(filter.workspaceId ? { workspace: filter.workspaceId } : {}),
    ...(filter.query ? { q: filter.query } : {}),
    ...(filter.tagNames.length ? { tags: filter.tagNames } : {}),
    ...(filter.tagNames.length > 1 && filter.mode === 'or' ? { tagMode: 'or' as const } : {}),
    ...(filter.pinned ? { pinned: true as const } : {}),
    ...(filter.updatedWithinDays ? { updated: filter.updatedWithinDays } : {}),
    ...(filter.propertyFilters.length ? { fields: filter.propertyFilters } : {}),
    sortBy: filter.sortBy,
    sortOrder: filter.sortOrder,
    pinnedFirst: filter.pinnedFirst,
});

/** Conditions that narrow the list. Sorting only reorders it, and the workspace is shown as the page scope. */
export const hasNoteListConditions = (filter: NoteListFilter) =>
    Boolean(filter.query) ||
    filter.tagNames.length > 0 ||
    filter.propertyFilters.length > 0 ||
    filter.pinned ||
    filter.updatedWithinDays !== null;

export const describeFieldFilter = (filter: ViewPropertyFilter, optionLabel?: string) => {
    const value = optionLabel ?? filter.value ?? '';

    switch (filter.operator) {
        case 'exists':
            return `${filter.name}: has a value`;
        case 'notExists':
            return `${filter.name}: is empty`;
        case 'notEquals':
            return `${filter.name}: not ${value}`;
        case 'contains':
            return `${filter.name}: contains ${value}`;
        case 'notContains':
            return `${filter.name}: does not contain ${value}`;
        case 'before':
            return `${filter.name}: before ${value}`;
        case 'after':
            return `${filter.name}: after ${value}`;
        default:
            return `${filter.name}: ${value}`;
    }
};
