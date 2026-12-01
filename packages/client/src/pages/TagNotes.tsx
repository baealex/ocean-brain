import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type FetchTagNotesParams, fetchTagNotes } from '~/apis/note.api';
import { QueryBoundary } from '~/components/app';
import { NoteListCard } from '~/components/note';
import useNoteGridScrollAnchor from '~/components/note-list/useNoteGridScrollAnchor';
import { Empty, PageLayout, Skeleton } from '~/components/shared';
import InfiniteListFooter from '~/components/shared/InfiniteListFooter';
import PageBackLink from '~/components/shared/PageBackLink';
import { Text } from '~/components/ui';
import useNoteMutate from '~/hooks/resource/useNoteMutate';
import { useWorkspaceScope } from '~/hooks/useWorkspaceScope';
import { queryKeys } from '~/modules/query-key-factory';
import { TAG_NOTES_ROUTE, TAG_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

const Route = getRouteApi(TAG_NOTES_ROUTE);

function TaggedNoteResults({ params }: { params: FetchTagNotesParams }) {
    const { workspaces, isAll } = useWorkspace();
    const { onDelete, onPinned, deleteWarningDialog } = useNoteMutate();
    const gridRef = useRef<HTMLElement>(null);
    const { data, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } =
        useSuspenseInfiniteQuery({
            queryKey: queryKeys.notes.tagListPages(params),
            initialPageParam: params.offset ?? 0,
            async queryFn({ pageParam }) {
                const response = await fetchTagNotes({ ...params, offset: pageParam });
                if (response.type === 'error') throw response;
                return response.tagNotes;
            },
            getNextPageParam(lastPage, _, offset) {
                const nextOffset = offset + lastPage.notes.length;
                return nextOffset > offset && nextOffset < lastPage.totalCount ? nextOffset : undefined;
            },
        });
    const notes = Array.from(
        new Map(data.pages.flatMap((page) => page.notes.map((note) => [note.id, note] as const))).values(),
    );
    const totalCount = data.pages.at(-1)?.totalCount ?? 0;
    const tagName = notes.flatMap((note) => note.tags).find((tag) => tag.id === params.query)?.name;
    const [lastTagName, setLastTagName] = useState(tagName);
    const title = tagName ?? lastTagName ?? 'Tagged Notes';
    const workspaceNameById = new Map(workspaces.map((workspace) => [workspace.id, workspace.name]));
    useNoteGridScrollAnchor(gridRef, notes.length > 0);

    useEffect(() => {
        if (tagName) setLastTagName(tagName);
    }, [tagName]);

    return (
        <PageLayout title={title} variant="none">
            <div className="flex flex-col gap-4">
                <header className="mb-1 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                    <Text as="h1" variant="display" weight="bold" tracking="tighter">
                        {title}
                    </Text>
                    <Text as="p" variant="meta" tone="secondary" role="status">
                        {totalCount.toLocaleString()} {totalCount === 1 ? 'note' : 'notes'}
                    </Text>
                </header>
                {notes.length > 0 ? (
                    <section ref={gridRef} aria-label="Note results" className="notes-grid">
                        {notes.map((note) => (
                            <NoteListCard
                                key={note.id}
                                {...note}
                                workspaceName={
                                    isAll && note.workspaceId ? workspaceNameById.get(note.workspaceId) : undefined
                                }
                                onPinned={() => onPinned(note.id, note.pinned)}
                                onDelete={() => onDelete(note.id)}
                            />
                        ))}
                    </section>
                ) : (
                    <Empty title="No tagged notes yet" description="Notes tagged with this label will appear here" />
                )}
                <InfiniteListFooter
                    itemName="notes"
                    listRef={gridRef}
                    loadedCount={notes.length}
                    totalCount={totalCount}
                    hasNextPage={hasNextPage}
                    isFetching={isFetching}
                    isFetchingNextPage={isFetchingNextPage}
                    isFetchNextPageError={isFetchNextPageError}
                    onLoadMore={() => void fetchNextPage({ cancelRefetch: false })}
                />
            </div>
            {deleteWarningDialog}
        </PageLayout>
    );
}

export default function TagNotes() {
    const scope = useWorkspaceScope();
    const { scopeSearch } = useWorkspace();
    const { id } = Route.useParams();
    const limit = 25;
    const params = { scope, query: id, offset: 0, limit };
    const listKey = JSON.stringify(params);
    const pageRef = useRef<HTMLDivElement>(null);
    const previousListKey = useRef(listKey);

    useLayoutEffect(() => {
        if (previousListKey.current === listKey) return;
        previousListKey.current = listKey;
        const scrollContainer = pageRef.current?.closest('main');
        if (scrollContainer) scrollContainer.scrollTop = 0;
    }, [listKey]);

    return (
        <div ref={pageRef}>
            <div className="mb-3">
                <PageBackLink to={TAG_ROUTE} search={scopeSearch}>
                    Tags
                </PageBackLink>
            </div>
            <QueryBoundary
                fallback={
                    <PageLayout title="Tagged Notes" variant="none">
                        <div className="flex flex-col gap-4">
                            <Skeleton width="148px" height="34px" />
                            <div className="notes-grid">
                                <Skeleton height="192px" />
                                <Skeleton height="192px" />
                                <Skeleton height="192px" />
                            </div>
                        </div>
                    </PageLayout>
                }
                errorTitle="Failed to load tagged notes"
                errorDescription="Retry loading notes for this tag"
                resetKeys={[listKey]}
            >
                <TaggedNoteResults key={listKey} params={params} />
            </QueryBoundary>
        </div>
    );
}
