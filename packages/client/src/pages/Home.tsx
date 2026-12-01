import { useMutation, useQuery, useQueryClient, useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { type FetchNoteListParams, fetchNoteList } from '~/apis/note-list.api';
import { createView, createViewGroup, fetchViewWorkspace } from '~/apis/view.api';
import { QueryBoundary } from '~/components/app';
import * as Icon from '~/components/icon';
import NoteListCard from '~/components/note/NoteListCard';
import { NoteListFilterBar, SaveViewForm } from '~/components/note-list';
import useNoteGridScrollAnchor from '~/components/note-list/useNoteGridScrollAnchor';
import { Button, Empty, NoteFilters, PageLayout, Skeleton } from '~/components/shared';
import { Text, useToast } from '~/components/ui';
import useNoteMutate from '~/hooks/resource/useNoteMutate';
import type { Note } from '~/models/note.model';
import type { NoteListFilter } from '~/models/note-list.model';
import type { Workspace } from '~/models/workspace.model';
import { IS_LOCAL_ONLY_DEMO_MODE } from '~/modules/demo-mode';
import { HOME_COMPACT_BATCH_SIZE, HOME_DEFAULT_LIMIT } from '~/modules/home-pagination';
import {
    hasNoteListConditions,
    toNoteListFilter,
    toNoteListRouteState,
    validateNoteListRouteFilter,
} from '~/modules/note-list-filter';
import { queryKeys } from '~/modules/query-key-factory';
import { validateHomeSearch } from '~/modules/route-search';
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
    render: (data: {
        notes: Note[];
        totalCount: number;
        gridRef: React.RefObject<HTMLElement | null>;
    }) => React.ReactNode;
}) => {
    const footerRef = useRef<HTMLDivElement>(null);
    const gridRef = useRef<HTMLElement>(null);
    const useCompactBatch =
        params.offset === 0 &&
        params.limit === HOME_DEFAULT_LIMIT &&
        typeof window !== 'undefined' &&
        window.innerWidth < 640;
    const { data, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } =
        useSuspenseInfiniteQuery({
            queryKey: queryKeys.notes.filteredListPages(params),
            initialPageParam: {
                offset: params.offset,
                limit: useCompactBatch ? HOME_COMPACT_BATCH_SIZE : params.limit,
            },
            async queryFn({ pageParam }) {
                const response = await fetchNoteList({ filter: params.filter, ...pageParam });
                if (response.type === 'error') throw response;
                return response.noteList;
            },
            getNextPageParam(lastPage, _, { offset, limit }) {
                const nextOffset = offset + lastPage.notes.length;
                return nextOffset > offset && nextOffset < lastPage.totalCount
                    ? { offset: nextOffset, limit }
                    : undefined;
            },
        });

    useEffect(() => {
        const footer = footerRef.current;
        if (
            !hasNextPage ||
            isFetching ||
            isFetchNextPageError ||
            !footer ||
            typeof IntersectionObserver === 'undefined'
        ) {
            return;
        }

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    observer.disconnect();
                    void fetchNextPage({ cancelRefetch: false });
                }
            },
            { root: footer.closest('main'), rootMargin: '0px 0px 200px 0px' },
        );
        observer.observe(footer);
        return () => observer.disconnect();
    }, [data.pages.length, fetchNextPage, hasNextPage, isFetching, isFetchNextPageError]);

    const notes = useMemo(
        () =>
            Array.from(
                new Map(data.pages.flatMap((page) => page.notes.map((note) => [note.id, note] as const))).values(),
            ),
        [data.pages],
    );
    const totalCount = data.pages.at(-1)?.totalCount ?? 0;
    useNoteGridScrollAnchor(gridRef, notes.length > 0);

    return (
        <>
            {render({ notes, totalCount, gridRef })}
            <span className="sr-only" role="status">{`${notes.length} of ${totalCount} notes loaded`}</span>
            {hasNextPage && (
                <div ref={footerRef} className="flex flex-col items-center gap-2">
                    {isFetchNextPageError && (
                        <Text as="p" variant="meta" tone="secondary" role="status">
                            Could not load more notes.
                        </Text>
                    )}
                    <Button
                        type="button"
                        variant="subtle"
                        size="sm"
                        aria-disabled={isFetching}
                        onClick={() => {
                            if (!isFetching) void fetchNextPage({ cancelRefetch: false });
                        }}
                    >
                        {isFetchingNextPage
                            ? 'Loading more notes…'
                            : isFetchNextPageError
                              ? 'Retry loading more notes'
                              : 'Load more notes'}
                    </Button>
                </div>
            )}
        </>
    );
};

const describeScope = (workspaces: Workspace[], isAll: boolean, activeWorkspace?: Workspace) => {
    if (!isAll) {
        return activeWorkspace?.archivedAt ? 'Archived · read only' : null;
    }

    const hidden = workspaces.filter((workspace) => !workspace.includedInAll && !workspace.archivedAt);
    if (!hidden.length) return null;
    const allHidden = workspaces.every((workspace) => workspace.archivedAt || !workspace.includedInAll);

    return (
        <Text as="p" variant="meta" weight="medium" tone="tertiary">
            {allHidden
                ? 'Every workspace is hidden from this list. '
                : `${hidden.length} ${hidden.length === 1 ? 'workspace is' : 'workspaces are'} hidden. `}
            <Link
                to={SETTINGS_WORKSPACES_ROUTE}
                className="font-semibold text-fg-secondary underline decoration-border-secondary underline-offset-2 hover:text-fg-default"
            >
                Change
            </Link>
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
    const [panel, setPanel] = useState<'filters' | 'sort' | 'save' | null>(null);
    const { onDelete, onPinned, deleteWarningDialog } = useNoteMutate();
    const pageRef = useRef<HTMLDivElement>(null);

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
    const listParams = { filter, limit, offset: (page - 1) * limit };
    const listKey = JSON.stringify(listParams);
    const previousListKey = useRef(listKey);

    useLayoutEffect(() => {
        if (previousListKey.current === listKey) return;
        previousListKey.current = listKey;
        const scrollContainer = pageRef.current?.closest('main');
        if (scrollContainer) scrollContainer.scrollTop = 0;
    }, [listKey]);

    const workspaceNameById = new Map(workspaces.map((workspace) => [workspace.id, workspace.name]));
    const workspaceName = multiple && !isAll ? activeWorkspace?.name : undefined;
    const viewWorkspaceName = activeWorkspace?.name ?? 'Notes';

    const { data: viewGroups = [], isPending: isViewGroupsPending } = useQuery({
        queryKey: queryKeys.views.workspace(workspaceId),
        enabled: panel === 'save',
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
            setPanel(null);
            toast(`Saved to Views in ${viewWorkspaceName}.`);
            await navigate({
                to: VIEWS_ROUTE,
                search: { group: groupId, ...(multiple ? { workspace: workspaceId } : {}) },
            });
        },
        onError: (error) => toast(error.message),
    });

    return (
        <PageLayout title={workspaceName || 'Notes'} variant={workspaceName ? 'subtle' : 'none'}>
            <div ref={pageRef} className="flex flex-col gap-4">
                {!workspaceName && <h1 className="sr-only">Notes</h1>}
                {multiple && describeScope(workspaces, isAll, activeWorkspace)}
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
                    panel={panel}
                    onPanelChange={setPanel}
                    saveForm={
                        <SaveViewForm
                            workspaceName={viewWorkspaceName}
                            groups={viewGroups}
                            groupsLoading={isViewGroupsPending}
                            busy={saveView.isPending}
                            onClose={() => setPanel(null)}
                            onSubmit={(input) => saveView.mutate(input)}
                        />
                    }
                    displaySettings={
                        <NoteFilters
                            sortBy={filter.sortBy}
                            onSortByChange={(sortBy) => updateFilter({ sortBy })}
                            sortOrder={filter.sortOrder}
                            onSortOrderChange={(sortOrder) => updateFilter({ sortOrder })}
                            pinnedFirst={filter.pinnedFirst}
                            onPinnedFirstChange={(pinnedFirst) => updateFilter({ pinnedFirst })}
                        />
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
                    resetKeys={[listKey, ready]}
                >
                    {ready ? (
                        <NoteListResults
                            key={listKey}
                            params={listParams}
                            render={({ notes, totalCount, gridRef }) => (
                                <>
                                    <Text as="p" variant="label" weight="medium" tone="secondary" role="status">
                                        {formatNoteCount(totalCount)}
                                    </Text>
                                    {notes.length > 0 ? (
                                        <section
                                            ref={gridRef}
                                            aria-label="Note results"
                                            className="grid-auto-cards grid gap-5"
                                        >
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
                                        </section>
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
            {deleteWarningDialog}
        </PageLayout>
    );
}
