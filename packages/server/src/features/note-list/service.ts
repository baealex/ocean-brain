import { InvalidNotePropertyInputError } from '~/features/note/services/properties.js';
import {
    buildNoteConditionsWhere,
    buildViewNotesWhere,
    combinedWorkspaceWhere,
    hydratePropertyFilters,
    normalizeViewPropertyFilters,
    normalizeViewTagFilterNames,
    type ViewPropertyFilterInput,
    type ViewPropertyFilterRecord,
    type ViewSortBy,
    type ViewSortOrder,
    type ViewTagFilterMatchMode,
} from '~/features/view/services/workspace.js';
import { parseWorkspaceId, requireWorkspace, type WorkspaceDb } from '~/features/workspace/scope.js';
import models, { type Prisma } from '~/models.js';
import { AppError } from '~/modules/error-handler.js';

export interface NoteListFilterInput {
    workspaceId?: string | number | null;
    query?: string | null;
    tagNames?: string[] | null;
    mode?: ViewTagFilterMatchMode | null;
    propertyFilters?: ViewPropertyFilterInput[] | null;
    pinned?: boolean | null;
    updatedWithinDays?: number | null;
    sortBy?: ViewSortBy | null;
    sortOrder?: ViewSortOrder | null;
    pinnedFirst?: boolean | null;
}

export interface NoteListFilterRecord {
    workspaceId: string | null;
    query: string;
    tagNames: string[];
    mode: ViewTagFilterMatchMode;
    propertyFilters: ViewPropertyFilterRecord[];
    pinned: boolean;
    updatedWithinDays: number | null;
    sortBy: ViewSortBy;
    sortOrder: ViewSortOrder;
    pinnedFirst: boolean;
}

export const DEFAULT_NOTE_LIST_LIMIT = 25;
export const MAX_NOTE_LIST_LIMIT = 100;
const MAX_NOTE_LIST_QUERY_LENGTH = 200;
const MAX_UPDATED_WITHIN_DAYS = 3650;
const SORT_FIELDS: readonly ViewSortBy[] = ['updatedAt', 'createdAt', 'title'];

export class NoteListError extends AppError {
    extensions: { code: string };
    constructor(code: string, message: string) {
        super(400, code, message);
        this.extensions = { code };
    }
}

const normalizeUpdatedWithinDays = (value: number | null | undefined) => {
    if (value === null || value === undefined) return null;
    if (!Number.isInteger(value) || value < 1 || value > MAX_UPDATED_WITHIN_DAYS) {
        throw new NoteListError('INVALID_NOTE_LIST_FILTER', 'Choose an update period between 1 day and 10 years.');
    }
    return value;
};

export const normalizeNoteListFilter = (input: NoteListFilterInput = {}): NoteListFilterRecord => {
    const workspaceId = input.workspaceId == null ? null : String(parseWorkspaceId(input.workspaceId));
    const propertyFilters = normalizeViewPropertyFilters(input.propertyFilters);

    if (propertyFilters.length > 0 && workspaceId === null) {
        throw new InvalidNotePropertyInputError('Choose one workspace before filtering by its fields.');
    }

    return {
        workspaceId,
        query: (input.query ?? '').trim().slice(0, MAX_NOTE_LIST_QUERY_LENGTH),
        tagNames: normalizeViewTagFilterNames(input.tagNames ?? []),
        mode: input.mode === 'or' ? 'or' : 'and',
        propertyFilters,
        pinned: input.pinned === true,
        updatedWithinDays: normalizeUpdatedWithinDays(input.updatedWithinDays),
        sortBy: input.sortBy && SORT_FIELDS.includes(input.sortBy) ? input.sortBy : 'updatedAt',
        sortOrder: input.sortOrder === 'asc' ? 'asc' : 'desc',
        pinnedFirst: input.pinnedFirst === true,
    };
};

export const buildNoteListWhere = (filter: NoteListFilterRecord, now = Date.now()): Prisma.NoteWhereInput => {
    const viewWhere = buildViewNotesWhere(filter);

    return {
        AND: [
            filter.workspaceId === null ? combinedWorkspaceWhere : { workspaceId: Number(filter.workspaceId) },
            ...(Object.keys(viewWhere).length > 0 ? [viewWhere] : []),
            ...buildNoteConditionsWhere(filter, now),
        ],
    };
};

const buildNoteListOrderBy = (filter: NoteListFilterRecord): Prisma.NoteOrderByWithRelationInput[] => [
    ...(filter.pinnedFirst ? [{ pinned: 'desc' as const }] : []),
    { [filter.sortBy]: filter.sortOrder },
    { id: 'asc' },
];

const normalizePagination = (pagination?: { limit?: number; offset?: number }) => {
    const limit = Number(pagination?.limit ?? DEFAULT_NOTE_LIST_LIMIT);
    const offset = Number(pagination?.offset ?? 0);

    return {
        limit: Number.isInteger(limit) ? Math.min(MAX_NOTE_LIST_LIMIT, Math.max(1, limit)) : DEFAULT_NOTE_LIST_LIMIT,
        offset: Number.isInteger(offset) ? Math.max(0, offset) : 0,
    };
};

const resolveFilter = async (input: NoteListFilterInput | null | undefined, db: WorkspaceDb) => {
    const filter = normalizeNoteListFilter(input ?? {});

    if (filter.workspaceId !== null) await requireWorkspace(filter.workspaceId, db);

    return {
        ...filter,
        propertyFilters: await hydratePropertyFilters(db, filter.propertyFilters, { validateSelectOptions: true }),
    };
};

export const getNoteList = async (
    input?: NoteListFilterInput | null,
    pagination?: { limit?: number; offset?: number },
    db: WorkspaceDb = models,
) => {
    const filter = await resolveFilter(input, db);
    const where = buildNoteListWhere(filter);
    const { limit, offset } = normalizePagination(pagination);
    const [totalCount, notes] = await Promise.all([
        db.note.count({ where }),
        db.note.findMany({ where, orderBy: buildNoteListOrderBy(filter), take: limit, skip: offset }),
    ]);

    return { totalCount, notes };
};
