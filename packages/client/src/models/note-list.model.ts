import type { ViewPropertyFilter, ViewSortBy, ViewSortOrder, ViewTagFilterMatchMode } from './view.model';

export interface NoteListFilter {
    /** `null` lists every workspace that is included in the combined list. */
    workspaceId: string | null;
    query: string;
    tagNames: string[];
    mode: ViewTagFilterMatchMode;
    propertyFilters: ViewPropertyFilter[];
    pinned: boolean;
    updatedWithinDays: number | null;
    sortBy: ViewSortBy;
    sortOrder: ViewSortOrder;
    pinnedFirst: boolean;
}
