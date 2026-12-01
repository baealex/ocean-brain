import { type SearchSchemaInput, stripSearchParams } from '@tanstack/react-router';
import dayjs from 'dayjs';

import type { SearchMode } from '~/apis/search.api';
import type { SortBy, SortOrder } from '~/components/shared/NoteFilters';
import type { ReminderPriority } from '~/models/reminder.model';
import { HOME_DEFAULT_LIMIT, HOME_LIMIT_OPTIONS, type HomeLimit } from '~/modules/home-pagination';
import { normalizeIntegrationAppLocation } from '~/modules/integration-app-bridge';
import { type NoteListRouteFilter, validateNoteListRouteFilter } from '~/modules/note-list-filter';
import { TAG_DEFAULT_LIMIT, TAG_LIMIT_OPTIONS, type TagLimit } from '~/modules/tag-pagination';
import { normalizeViewRouteState, type ViewRouteState } from '~/modules/view-route-state';

type SearchRecord = Record<string, unknown>;

const HOME_SORT_BY = ['updatedAt', 'createdAt', 'title'] as const satisfies readonly SortBy[];
const TAG_SORT_BY = ['referenceCount', 'name'] as const;
const SORT_ORDER = ['asc', 'desc'] as const satisfies readonly SortOrder[];
const CALENDAR_TYPES = ['create', 'update'] as const;
const SEARCH_MODES = ['hybrid', 'lexical', 'semantic'] as const satisfies readonly SearchMode[];
const REMINDER_STATUSES = ['open', 'completed'] as const;
const REMINDER_SCOPES = ['all', 'overdue', 'today', 'upcoming'] as const;
const REMINDER_PRIORITIES = ['all', 'high', 'medium', 'low'] as const satisfies readonly ('all' | ReminderPriority)[];

const getFirstValue = (value: unknown) => (Array.isArray(value) ? value[0] : value);

const parsePositiveInt = (
    value: unknown,
    fallback: number,
    { min = 1, max = Number.MAX_SAFE_INTEGER }: { min?: number; max?: number } = {},
) => {
    const normalized = getFirstValue(value);
    const parsed =
        typeof normalized === 'number' ? normalized : typeof normalized === 'string' ? Number(normalized) : Number.NaN;

    if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
        return fallback;
    }

    return parsed;
};

const parseNumberEnum = <TValue extends number>(
    value: unknown,
    allowedValues: readonly TValue[],
    fallback: TValue,
): TValue => {
    const parsed = parsePositiveInt(value, Number.NaN);

    return allowedValues.includes(parsed as TValue) ? (parsed as TValue) : fallback;
};

const parseBoolean = (value: unknown, fallback = false) => {
    const normalized = getFirstValue(value);

    if (normalized === true || normalized === 'true') {
        return true;
    }

    if (normalized === false || normalized === 'false') {
        return false;
    }

    return fallback;
};

const parseString = (value: unknown, fallback = '') => {
    const normalized = getFirstValue(value);
    return typeof normalized === 'string' ? normalized : fallback;
};

const parseEnum = <TValue extends string>(value: unknown, allowedValues: readonly TValue[], fallback: TValue) => {
    const normalized = getFirstValue(value);

    if (typeof normalized !== 'string') {
        return fallback;
    }

    return allowedValues.includes(normalized as TValue) ? (normalized as TValue) : fallback;
};

export interface HomeRouteSearch extends NoteListRouteFilter {
    page: number;
    limit: HomeLimit;
    sortBy: SortBy;
    sortOrder: SortOrder;
    pinnedFirst: boolean;
}

export interface PaginationRouteSearch {
    page: number;
}

export interface ReminderRouteSearch extends PaginationRouteSearch {
    status: (typeof REMINDER_STATUSES)[number];
    scope: (typeof REMINDER_SCOPES)[number];
    priority: (typeof REMINDER_PRIORITIES)[number];
}

export interface SearchRouteSearch extends PaginationRouteSearch {
    query: string;
    mode: SearchMode;
}

export interface TagRouteSearch extends PaginationRouteSearch {
    query: string;
    limit: TagLimit;
    sortBy: (typeof TAG_SORT_BY)[number];
    sortOrder: SortOrder;
}

export const stripDefaultPagination = stripSearchParams<PaginationRouteSearch>({ page: 1 });
export const stripDefaultTagPagination = stripSearchParams<TagRouteSearch>({ page: 1, limit: TAG_DEFAULT_LIMIT });

export interface CalendarRouteSearch {
    year: number;
    month: number;
    type: 'create' | 'update';
}

export interface GraphRouteSearch {
    selected?: string;
}

export interface IntegrationsRouteSearch {
    connection?: string;
}

export interface IntegrationSettingsSearch {
    section?: 'access' | 'advanced';
    setup?: boolean;
}

export interface IntegrationRouteSearch {
    app?: string;
}

export interface ViewNotesRouteSearch extends PaginationRouteSearch {
    viewId: string;
}

export interface ViewsRouteSearch {
    tab?: never;
    sectionId?: never;
    group?: string;
    state?: ViewRouteState;
}

export const validateHomeSearch = (search: SearchRecord): HomeRouteSearch => ({
    page: parsePositiveInt(search.page, 1),
    limit: parseNumberEnum(search.limit, HOME_LIMIT_OPTIONS, HOME_DEFAULT_LIMIT),
    sortBy: parseEnum(search.sortBy, HOME_SORT_BY, 'updatedAt'),
    sortOrder: parseEnum(search.sortOrder, SORT_ORDER, 'desc'),
    pinnedFirst: parseBoolean(search.pinnedFirst, false),
    ...validateNoteListRouteFilter(search),
});

export function validatePaginationSearch(search: SearchRecord): PaginationRouteSearch;
export function validatePaginationSearch(search: SearchRecord & SearchSchemaInput): PaginationRouteSearch;
export function validatePaginationSearch(search: SearchRecord): PaginationRouteSearch {
    return { page: parsePositiveInt(search.page, 1) };
}

export const validateReminderSearch = (search: SearchRecord): ReminderRouteSearch => {
    const status = parseEnum(search.status, REMINDER_STATUSES, 'open');
    const scope = parseEnum(search.scope, REMINDER_SCOPES, 'all');

    return {
        page: parsePositiveInt(search.page, 1),
        status,
        scope: status === 'completed' ? 'all' : scope,
        priority: parseEnum(search.priority, REMINDER_PRIORITIES, 'all'),
    };
};

export const validateSearchPageSearch = (search: SearchRecord): SearchRouteSearch => ({
    page: parsePositiveInt(search.page, 1),
    query: parseString(search.query, ''),
    mode: parseEnum(search.mode, SEARCH_MODES, 'hybrid'),
});

export function validateTagSearch(search: SearchRecord): TagRouteSearch;
export function validateTagSearch(search: SearchRecord & SearchSchemaInput): TagRouteSearch;
export function validateTagSearch(search: SearchRecord): TagRouteSearch {
    return {
        page: parsePositiveInt(search.page, 1),
        query: parseString(search.query, ''),
        limit: parseNumberEnum(search.limit, TAG_LIMIT_OPTIONS, TAG_DEFAULT_LIMIT),
        sortBy: parseEnum(search.sortBy, TAG_SORT_BY, 'referenceCount'),
        sortOrder: parseEnum(search.sortOrder, SORT_ORDER, 'desc'),
    };
}

export const validateCalendarSearch = (search: SearchRecord): CalendarRouteSearch => ({
    year: parsePositiveInt(search.year, dayjs().year(), {
        min: 1970,
        max: 9999,
    }),
    month: parsePositiveInt(search.month, dayjs().month() + 1, {
        min: 1,
        max: 12,
    }),
    type: parseEnum(search.type, CALENDAR_TYPES, 'create'),
});

export const validateGraphSearch = (search: SearchRecord): GraphRouteSearch => {
    const selected = parseString(search.selected, '').trim();
    return selected ? { selected } : {};
};

export const validateIntegrationsSearch = (search: SearchRecord): IntegrationsRouteSearch => {
    const connection = parseString(search.connection).trim();
    return connection ? { connection } : {};
};

export const validateIntegrationSettingsSearch = (search: SearchRecord): IntegrationSettingsSearch => {
    const section = getFirstValue(search.section);
    return {
        ...(section === 'access' || section === 'advanced' ? { section } : {}),
        ...(parseBoolean(search.setup) ? { setup: true } : {}),
    };
};

export const validateIntegrationSearch = (search: SearchRecord): IntegrationRouteSearch => {
    const app = normalizeIntegrationAppLocation(getFirstValue(search.app));
    return app && app !== '/' ? { app } : {};
};

export const validateViewsSearch = (search: SearchRecord): ViewsRouteSearch => {
    const group = parseString(search.group ?? search.tab, '').trim();
    const state = normalizeViewRouteState(search.state);

    return {
        tab: undefined,
        sectionId: undefined,
        ...(group ? { group } : {}),
        ...(state ? { state } : {}),
    };
};

export const validateViewNotesSearch = (search: SearchRecord): ViewNotesRouteSearch => {
    const id = getFirstValue(search.viewId ?? search.sectionId);
    return {
        page: parsePositiveInt(search.page, 1),
        viewId: typeof id === 'number' && Number.isSafeInteger(id) && id > 0 ? String(id) : parseString(id),
    };
};

export const validateNoteSearch = (search: SearchRecord): { block?: string } => ({
    block:
        typeof search.block === 'string' && search.block.trim().length > 0 && search.block.length <= 256
            ? search.block.trim()
            : undefined,
});
