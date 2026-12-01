import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { type FetchTagsParams, fetchTags } from '~/apis/tag.api';
import { QueryBoundary } from '~/components/app';
import * as Icon from '~/components/icon';
import NoteListPopover from '~/components/note-list/NoteListPopover';
import { Empty, PageLayout, Skeleton } from '~/components/shared';
import InfiniteListFooter from '~/components/shared/InfiniteListFooter';
import { Button, Input, Text, ToggleGroup, ToggleGroupItem } from '~/components/ui';
import { useWorkspaceScope } from '~/hooks/useWorkspaceScope';
import { queryKeys } from '~/modules/query-key-factory';
import type { TagRouteSearch } from '~/modules/route-search';
import { TAG_NOTES_ROUTE, TAG_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

const Route = getRouteApi(TAG_ROUTE);

function TagResults({
    params,
    onTotalCount,
    onClearSearch,
}: {
    params: FetchTagsParams;
    onTotalCount: (totalCount: number) => void;
    onClearSearch: () => void;
}) {
    const { scopeSearch } = useWorkspace();
    const listRef = useRef<HTMLUListElement>(null);
    const { data, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } =
        useSuspenseInfiniteQuery({
            queryKey: queryKeys.tags.listPages(params),
            initialPageParam: params.offset ?? 0,
            async queryFn({ pageParam }) {
                const response = await fetchTags({ ...params, offset: pageParam });
                if (response.type === 'error') throw response;
                return response.allTags;
            },
            getNextPageParam(lastPage, _, offset) {
                const nextOffset = offset + lastPage.tags.length;
                return nextOffset > offset && nextOffset < lastPage.totalCount ? nextOffset : undefined;
            },
        });
    const tags = Array.from(
        new Map(data.pages.flatMap((page) => page.tags.map((tag) => [tag.id, tag] as const))).values(),
    );
    const totalCount = data.pages.at(-1)?.totalCount ?? 0;

    useEffect(() => onTotalCount(totalCount), [onTotalCount, totalCount]);

    return (
        <>
            {tags.length > 0 ? (
                <ul
                    ref={listRef}
                    aria-label="Tag results"
                    className="surface-base grid gap-x-6 p-2 sm:grid-cols-2 xl:grid-cols-3"
                >
                    {tags.map((tag) => (
                        <li key={tag.id} className="min-w-0">
                            <Link
                                to={TAG_NOTES_ROUTE}
                                params={{ id: tag.id }}
                                search={scopeSearch}
                                className="focus-ring-soft flex min-h-12 min-w-0 items-center justify-between gap-3 rounded-md px-3 py-3 outline-none transition-colors hover:bg-hover-subtle"
                            >
                                <Text as="span" variant="body" className="min-w-0 break-words">
                                    {tag.name}
                                </Text>{' '}
                                <Text as="span" variant="meta" tone="tertiary" className="shrink-0">
                                    {tag.referenceCount.toLocaleString()} {tag.referenceCount === 1 ? 'note' : 'notes'}
                                </Text>
                            </Link>
                        </li>
                    ))}
                </ul>
            ) : (
                <div>
                    <Empty
                        title={params.query ? 'No tags match' : 'No tags yet'}
                        description={params.query ? 'Try another tag name' : 'Add @tags to a note to see them here'}
                    />
                    {params.query && (
                        <div className="mt-4 flex justify-center">
                            <Button onClick={onClearSearch}>Clear search</Button>
                        </div>
                    )}
                </div>
            )}
            <InfiniteListFooter
                itemName="tags"
                listRef={listRef}
                loadedCount={tags.length}
                totalCount={totalCount}
                hasNextPage={hasNextPage}
                isFetching={isFetching}
                isFetchingNextPage={isFetchingNextPage}
                isFetchNextPageError={isFetchNextPageError}
                onLoadMore={() => void fetchNextPage({ cancelRefetch: false })}
            />
        </>
    );
}

export default function Tag() {
    const scope = useWorkspaceScope();
    const navigate = Route.useNavigate();
    const { query, limit, sortBy, sortOrder } = Route.useSearch();
    const [draftQuery, setDraftQuery] = useState(query);
    const [isComposing, setIsComposing] = useState(false);
    const [sortOpen, setSortOpen] = useState(false);
    const normalizedQuery = query.trim();
    const params = { scope, query: normalizedQuery, offset: 0, limit, sortBy, sortOrder };
    const listKey = JSON.stringify(params);
    const pageRef = useRef<HTMLDivElement>(null);
    const previousListKey = useRef(listKey);
    const [listCount, setListCount] = useState<{ listKey: string; totalCount: number } | null>(null);
    const totalCount = listCount?.listKey === listKey ? listCount.totalCount : undefined;
    const handleTotalCount = useCallback(
        (nextTotalCount: number) => setListCount({ listKey, totalCount: nextTotalCount }),
        [listKey],
    );

    useLayoutEffect(() => {
        if (previousListKey.current === listKey) return;
        previousListKey.current = listKey;
        const scrollContainer = pageRef.current?.closest('main');
        if (scrollContainer) scrollContainer.scrollTop = 0;
    }, [listKey]);

    useEffect(() => setDraftQuery(query), [query]);

    useEffect(() => {
        const nextQuery = draftQuery.trim();
        if (isComposing || nextQuery === normalizedQuery) return;
        const timer = setTimeout(() => {
            navigate({ search: (prev) => ({ ...prev, page: undefined, limit: undefined, query: nextQuery }) });
        }, 350);
        return () => clearTimeout(timer);
    }, [draftQuery, isComposing, navigate, normalizedQuery]);

    const updateSearchParams = (updates: Partial<Pick<TagRouteSearch, 'query' | 'sortBy' | 'sortOrder'>>) => {
        navigate({ search: (prev) => ({ ...prev, page: undefined, limit: undefined, ...updates }) });
    };

    const handleClearSearch = () => {
        setDraftQuery('');
        updateSearchParams({ query: '' });
    };

    return (
        <PageLayout title="Tags" variant="none">
            <div ref={pageRef} className="flex flex-col gap-4">
                <header className="mb-1 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                    <Text as="h1" variant="display" weight="bold" tracking="tighter">
                        Tags
                    </Text>
                    <Text as="p" variant="meta" tone="secondary" role="status">
                        {totalCount === undefined
                            ? null
                            : `${totalCount.toLocaleString()} ${totalCount === 1 ? 'tag' : 'tags'}`}
                    </Text>
                </header>
                <section aria-label="Tag filters" className="filter-toolbar">
                    <div className="relative min-w-0 flex-1 max-[540px]:col-span-2">
                        <Icon.Search
                            aria-hidden="true"
                            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary"
                        />
                        <Input
                            type="search"
                            variant="raised"
                            aria-label="Search tags"
                            placeholder="Search tags"
                            value={draftQuery}
                            onChange={(event) => setDraftQuery(event.target.value)}
                            onCompositionStart={() => setIsComposing(true)}
                            onCompositionEnd={() => setIsComposing(false)}
                            className="min-h-11 min-w-0 pl-10 pr-12 max-[540px]:text-base"
                        />
                        {(draftQuery || normalizedQuery) && (
                            <button
                                type="button"
                                aria-label="Clear tag search"
                                className="focus-ring-soft absolute right-0.5 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-md text-fg-tertiary outline-none hover:bg-hover-subtle hover:text-fg-default"
                                onClick={handleClearSearch}
                            >
                                <Icon.Close aria-hidden="true" className="size-3.5" weight="bold" />
                            </button>
                        )}
                    </div>
                    <NoteListPopover
                        label="Sort tags"
                        open={sortOpen}
                        onOpenChange={setSortOpen}
                        trigger={
                            <Button
                                variant="raised"
                                aria-label="Sort"
                                title="Sort"
                                className="group min-h-11 max-[540px]:size-11 max-[540px]:p-0 aria-expanded:bg-accent-soft-primary aria-expanded:text-accent-primary"
                            >
                                <Icon.SortAscending aria-hidden="true" className="size-4 shrink-0" />
                                <span className="max-[540px]:sr-only">Sort</span>
                                <Icon.ChevronDown
                                    aria-hidden="true"
                                    className="size-3 shrink-0 text-fg-tertiary group-aria-expanded:rotate-180 max-[540px]:hidden"
                                />
                            </Button>
                        }
                    >
                        <div className="grid gap-3">
                            <fieldset className="min-w-0">
                                <legend className="mb-1.5 text-sm font-semibold text-fg-default">Sort by</legend>
                                <ToggleGroup
                                    aria-label="Sort field"
                                    variant="quiet"
                                    type="single"
                                    value={sortBy}
                                    onValueChange={(value) => {
                                        if (value === 'referenceCount' || value === 'name')
                                            updateSearchParams({ sortBy: value });
                                    }}
                                    className="w-full"
                                >
                                    <ToggleGroupItem className="flex-1" value="referenceCount">
                                        Usage
                                    </ToggleGroupItem>
                                    <ToggleGroupItem className="flex-1" value="name">
                                        Name
                                    </ToggleGroupItem>
                                </ToggleGroup>
                            </fieldset>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <Text as="span" variant="meta" tone="secondary">
                                    Order
                                </Text>
                                <ToggleGroup
                                    aria-label="Sort order"
                                    variant="quiet"
                                    size="sm"
                                    type="single"
                                    value={sortOrder}
                                    onValueChange={(value) => {
                                        if (value === 'asc' || value === 'desc')
                                            updateSearchParams({ sortOrder: value });
                                    }}
                                >
                                    <ToggleGroupItem value="desc">
                                        {sortBy === 'name' ? 'Z to A' : 'Most used'}
                                    </ToggleGroupItem>
                                    <ToggleGroupItem value="asc">
                                        {sortBy === 'name' ? 'A to Z' : 'Least used'}
                                    </ToggleGroupItem>
                                </ToggleGroup>
                            </div>
                        </div>
                    </NoteListPopover>
                </section>
                <QueryBoundary
                    fallback={<Skeleton height="144px" />}
                    errorTitle="Failed to load tags"
                    errorDescription="Retry loading the tag catalog"
                    resetKeys={[listKey]}
                >
                    <TagResults
                        key={listKey}
                        params={params}
                        onTotalCount={handleTotalCount}
                        onClearSearch={handleClearSearch}
                    />
                </QueryBoundary>
            </div>
        </PageLayout>
    );
}
