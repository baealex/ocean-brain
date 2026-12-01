import type { ViewPropertyFilter, ViewSortBy, ViewSortOrder, ViewTagFilterMatchMode } from './view.model';

export interface NoteListFilter {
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
