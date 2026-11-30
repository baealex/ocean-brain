import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { type FetchNoteListParams, fetchNoteList } from '~/apis/note-list.api';
import { createView, createViewGroup, fetchViewWorkspace } from '~/apis/view.api';
import { QueryBoundary } from '~/components/app';
import * as Icon from '~/components/icon';
import NoteListCard from '~/components/note/NoteListCard';
import { NoteListFilterBar, SaveViewDialog } from '~/components/note-list';
import { Button, Empty, NoteFilters, PageLayout, Pagination, Skeleton } from '~/components/shared';
import { Text, useToast } from '~/components/ui';
import useNoteMutate from '~/hooks/resource/useNoteMutate';
import type { Note } from '~/models/note.model';
import type { NoteListFilter } from '~/models/note-list.model';
import type { Workspace } from '~/models/workspace.model';
import { IS_LOCAL_ONLY_DEMO_MODE } from '~/modules/demo-mode';
import {
    hasNoteListConditions,
    toNoteListFilter,
    toNoteListRouteState,
    validateNoteListRouteFilter,
} from '~/modules/note-list-filter';
import { queryKeys } from '~/modules/query-key-factory';
import { type HomeRouteSearch, validateHomeSearch } from '~/modules/route-search';
import { HOME_ROUTE, SETTINGS_IMPORT_ROUTE, SETTINGS_WORKSPACES_ROUTE, VIEWS_ROUTE } from '~/modules/url';
import { ALL_LISTED_WORKSPACES, workspaceScope } from '~/modules/workspace-scope';
import { useWorkspace } from '~/store/workspace';

const Route = getRouteApi(HOME_ROUTE);

const formatNoteCount = (count: number) => (count === 1 ? '1 note' : `${count.toLocaleString()} notes`);

const NoteListResults = ({
    params,
    render,
}: {
    params: FetchNoteListParams;
    render: (data: { notes: Note[]; totalCount: number }) => React.ReactNode;
}) => {
    const { data } = useSuspenseQuery({
        queryKey: queryKeys.notes.filteredList(params),
        async queryFn() {
            const response = await fetchNoteList(params);
            if (response.type === 'error') throw response;
            return response.noteList;
        },
    });

    return render(data);
};

const describeScope = (workspaces: Workspace[], isAll: boolean, activeWorkspace?: Workspace) => {
    if (!isAll) {
        return activeWorkspace?.archivedAt ? 'Archived · read only' : null;
    }

    const hidden = workspaces.filter((workspace) => !workspace.includedInAll && !workspace.archivedAt);
    const shown = workspaces.filter((workspace) => workspace.includedInAll && !workspace.archivedAt);

    return (
        <Text as="p" variant="meta" weight="medium" tone="tertiary">
            {shown.length === 0
                ? 'Every workspace is hidden from this list.'
                : `Notes from ${shown.map((workspace) => workspace.name).join(', ')}.`}
            {hidden.length > 0 && (
                <>
                    {` ${hidden.map((workspace) => workspace.name).join(', ')} ${hidden.length === 1 ? 'is' : 'are'} hidden here. `}
                    <Link
                        to={SETTINGS_WORKSPACES_ROUTE}
                        className="font-semibold text-fg-secondary underline decoration-border-secondary underline-offset-2 hover:text-fg-default"
                    >
                        Change
                    </Link>
                </>
            )}
        </Text>
    );
};

export default function Home() {
    const navigate = Route.useNavigate();
    const search = Route.useSearch();
    const { limit, page } = search;
    const { workspaces, workspaceId, activeWorkspace, multiple, isAll, ready } = useWorkspace();
    const queryClient = useQueryClient();
    const toast = useToast();
    const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false);
    const { onDelete, onPinned, deleteWarningDialog } = useNoteMutate();

    // The router can carry raw URL values past validateSearch, so read the filter keys through the validator again.
    const filter = toNoteListFilter({
        ...search,
        q: undefined,
        tags: undefined,
        tagMode: undefined,
        pinned: undefined,
        updated: undefined,
        fields: undefined,
        ...validateNoteListRouteFilter(search),
        workspace: isAll ? undefined : workspaceId,
    });
    const workspaceNameById = new Map(workspaces.map((workspace) => [workspace.id, workspace.name]));
    const title = multiple ? (isAll ? 'All notes' : (activeWorkspace?.name ?? 'Notes')) : '';
    // A view always lives in one workspace's Views page, even when it lists every workspace.
    const viewWorkspaceName = activeWorkspace?.name ?? 'Notes';

    // Shares its cache entry with the Views page, so it must store the same whole-workspace shape.
    const { data: viewGroups = [], isPending: isViewGroupsPending } = useQuery({
        queryKey: queryKeys.views.workspace(workspaceId),
        enabled: isSaveDialogOpen,
        async queryFn() {
            const response = await fetchViewWorkspace(workspaceId);
            if (response.type === 'error') throw response;
            return response.viewWorkspace;
        },
        select: (viewWorkspace) => viewWorkspace.groups,
    });

    const updateFilter = (changes: Partial<NoteListFilter>) =>
        navigate({
            search: { ...validateHomeSearch({}), limit, ...toNoteListRouteState({ ...filter, ...changes }) },
        });
    const updateSearchParams = (updates: Partial<HomeRouteSearch>) =>
        navigate({ search: (prev) => ({ ...prev, ...updates }) });

    const saveView = useMutation({
        mutationFn: async (input: { title: string; groupId: string | null }) => {
            let groupId = input.groupId;
            if (!groupId) {
                const group = await createViewGroup('Saved lists', workspaceId);
                if (group.type === 'error') throw new Error(group.errors[0].message);
                groupId = group.createViewGroup.id;
            }
            const response = await createView(groupId, {
                title: input.title,
                displayType: 'list',
                tagNames: filter.tagNames,
                mode: filter.mode,
                propertyFilters: filter.propertyFilters.map(({ key, valueType, operator, value }) => ({
                    key,
                    valueType,
                    operator,
                    value,
                })),
                allWorkspaces: filter.workspaceId === null && multiple,
                query: filter.query,
                pinned: filter.pinned,
                updatedWithinDays: filter.updatedWithinDays,
                sortBy: filter.sortBy,
                sortOrder: filter.sortOrder,
                limit: 10,
            });
            if (response.type === 'error') throw new Error(response.errors[0].message);
            return groupId;
        },
        onSuccess: async (groupId) => {
            await queryClient.invalidateQueries({ queryKey: queryKeys.views.all() });
            setIsSaveDialogOpen(false);
            toast(`Saved to Views in ${viewWorkspaceName}.`);
            await navigate({
                to: VIEWS_ROUTE,
                search: { group: groupId, ...(multiple ? { workspace: workspaceId } : {}) },
            });
        },
        onError: (error) => toast(error.message),
    });

    return (
        <PageLayout
            title={title}
            variant={title ? 'default' : 'none'}
            description={multiple ? describeScope(workspaces, isAll, activeWorkspace) : undefined}
        >
            <div className="flex flex-col gap-4">
                <NoteListFilterBar
                    filter={filter}
                    tagScope={filter.workspaceId ? workspaceScope(filter.workspaceId) : ALL_LISTED_WORKSPACES}
                    onChange={updateFilter}
                    onClear={() =>
                        updateFilter({
                            query: '',
                            tagNames: [],
                            mode: 'and',
                            propertyFilters: [],
                            pinned: false,
                            updatedWithinDays: null,
                        })
                    }
                    actions={
                        hasNoteListConditions(filter) && (
                            <Button variant="subtle" size="sm" onClick={() => setIsSaveDialogOpen(true)}>
                                <Icon.Bookmark className="h-4 w-4 shrink-0" />
                                Save as view
                            </Button>
                        )
                    }
                />
                <QueryBoundary
                    fallback={
                        <div className="grid-auto-cards grid gap-5">
                            <Skeleton height="112px" />
                            <Skeleton height="112px" />
                            <Skeleton height="112px" />
                        </div>
                    }
                    errorTitle="Failed to load notes"
                    errorDescription="Retry loading the current note list."
                    resetKeys={[JSON.stringify(filter), page, limit, ready]}
                >
                    {ready ? (
                        <NoteListResults
                            params={{ filter, limit, offset: (page - 1) * limit }}
                            render={({ notes, totalCount }) => (
                                <>
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <Text as="p" variant="body" weight="semibold" tone="secondary">
                                            {formatNoteCount(totalCount)}
                                        </Text>
                                        <NoteFilters
                                            itemsPerPage={limit}
                                            onItemsPerPageChange={(count) =>
                                                updateSearchParams({ limit: count, page: 1 })
                                            }
                                            sortBy={filter.sortBy}
                                            onSortByChange={(sortBy) => updateFilter({ sortBy })}
                                            sortOrder={filter.sortOrder}
                                            onSortOrderChange={(sortOrder) => updateFilter({ sortOrder })}
                                            pinnedFirst={filter.pinnedFirst}
                                            onPinnedFirstChange={(pinnedFirst) => updateFilter({ pinnedFirst })}
                                        />
                                    </div>
                                    {notes.length > 0 ? (
                                        <>
                                            <div className="grid-auto-cards grid gap-5">
                                                {notes.map((note) => (
                                                    <NoteListCard
                                                        key={note.id}
                                                        {...note}
                                                        workspaceName={
                                                            isAll && note.workspaceId
                                                                ? workspaceNameById.get(note.workspaceId)
                                                                : undefined
                                                        }
                                                        onPinned={() => onPinned(note.id, note.pinned)}
                                                        onDelete={() => onDelete(note.id)}
                                                    />
                                                ))}
                                            </div>
                                            {limit < totalCount && (
                                                <Pagination
                                                    page={page}
                                                    last={Math.ceil(totalCount / limit)}
                                                    onChange={(page) => updateSearchParams({ page })}
                                                />
                                            )}
                                        </>
                                    ) : hasNoteListConditions(filter) ? (
                                        <Empty
                                            title="No notes match these filters"
                                            description="Remove a filter or look in another workspace."
                                        />
                                    ) : (
                                        <div>
                                            <Empty
                                                title="Ocean is calm"
                                                description="Capture anything and make waves in the ocean!"
                                            />
                                            {!IS_LOCAL_ONLY_DEMO_MODE && (
                                                <div className="mt-4 flex justify-center">
                                                    <Button asChild variant="subtle">
                                                        <Link to={SETTINGS_IMPORT_ROUTE}>
                                                            <Icon.Upload className="h-4 w-4" />
                                                            Import Markdown
                                                        </Link>
                                                    </Button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            )}
                        />
                    ) : null}
                </QueryBoundary>
            </div>
            <SaveViewDialog
                open={isSaveDialogOpen}
                workspaceName={viewWorkspaceName}
                groups={viewGroups}
                groupsLoading={isViewGroupsPending}
                busy={saveView.isPending}
                onClose={() => setIsSaveDialogOpen(false)}
                onSubmit={(input) => saveView.mutate(input)}
            />
            {deleteWarningDialog}
        </PageLayout>
    );
}
