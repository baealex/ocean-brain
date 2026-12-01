import { useQuery, useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
    type FetchSearchNotesParams,
    fetchSearchNotes,
    fetchSearchRelatedNotes,
    type SearchMode,
    type SearchNote,
    type SearchNoteMatch,
    type SearchNotesResult,
} from '~/apis/search.api';
import { QueryBoundary } from '~/components/app';
import * as Icon from '~/components/icon';
import useNoteGridScrollAnchor from '~/components/note-list/useNoteGridScrollAnchor';
import { SearchInput, SearchMatchBadge } from '~/components/search';
import { Highlight, PageLayout, Skeleton } from '~/components/shared';
import { Button, Text } from '~/components/ui';
import useSemanticSearchCapability from '~/hooks/useSemanticSearchCapability';
import { useWorkspaceScope } from '~/hooks/useWorkspaceScope';
import { queryKeys } from '~/modules/query-key-factory';
import { getSearchPreviewBlocks, type SearchPreviewKind } from '~/modules/search-preview';
import { timeSince } from '~/modules/time';
import { NOTE_ROUTE, SEARCH_ROUTE, SETTINGS_SEARCH_ROUTE, TAG_NOTES_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

const Route = getRouteApi(SEARCH_ROUTE);
const SEARCH_PAGE_LIMIT = 10;
const SEARCH_DEBOUNCE_MS = 400;
const SEARCH_RESULT_STALE_TIME_MS = 30_000;

const formatResultCount = (count: number) => (count === 1 ? '1 result' : `${count} results`);

const formatUpdatedAt = (updatedAt: string) => {
    const numericTimestamp = Number(updatedAt);
    const timestamp = Number.isFinite(numericTimestamp) ? numericTimestamp : Date.parse(updatedAt);

    return Number.isFinite(timestamp) ? `Updated ${timeSince(timestamp)}` : 'Updated recently';
};

interface SearchNotesProps {
    searchParams: FetchSearchNotesParams;
    onTotalCount: (totalCount: number) => void;
    render: (data: SearchNotesResult, listRef: React.RefObject<HTMLElement | null>) => React.ReactNode;
}

const SearchNotes = ({ searchParams, onTotalCount, render }: SearchNotesProps) => {
    const footerRef = useRef<HTMLDivElement>(null);
    const listRef = useRef<HTMLElement>(null);
    const { data, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } =
        useSuspenseInfiniteQuery({
            queryKey: queryKeys.search.results(searchParams),
            initialPageParam: searchParams.offset ?? 0,
            async queryFn({ pageParam }) {
                const response = await fetchSearchNotes({ ...searchParams, offset: pageParam });
                if (response.type === 'error') throw response;
                return response.searchNotes;
            },
            getNextPageParam(lastPage, _, offset) {
                const nextOffset = offset + lastPage.notes.length;
                return nextOffset > offset && nextOffset < lastPage.totalCount ? nextOffset : undefined;
            },
            staleTime: SEARCH_RESULT_STALE_TIME_MS,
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

    const result = useMemo(() => {
        const latest = data.pages[data.pages.length - 1];
        return {
            ...latest,
            notes: Array.from(
                new Map(data.pages.flatMap((page) => page.notes.map((note) => [note.id, note] as const))).values(),
            ),
            matches: Array.from(
                new Map(
                    data.pages.flatMap((page) => page.matches.map((match) => [match.noteId, match] as const)),
                ).values(),
            ),
        };
    }, [data.pages]);
    useNoteGridScrollAnchor(listRef, result.notes.length > 0);
    const focusFromIndexRef = useRef<number | null>(null);

    useEffect(() => {
        const index = focusFromIndexRef.current;
        if (index === null || isFetchingNextPage || isFetchNextPageError) return;
        const links = Array.from(listRef.current?.querySelectorAll('[data-search-result]') ?? []).map((result) =>
            result.querySelector<HTMLElement>('a[href]'),
        );
        if (links.length > index) {
            focusFromIndexRef.current = null;
            links[index]?.focus();
        } else if (!hasNextPage) {
            focusFromIndexRef.current = null;
            links[links.length - 1]?.focus();
        }
    }, [hasNextPage, isFetchNextPageError, isFetchingNextPage, result.notes.length]);

    useEffect(() => {
        onTotalCount(result.totalCount);
    }, [onTotalCount, result.totalCount]);

    return (
        <>
            {render(result, listRef)}
            <span className="sr-only" role="status">{`${formatResultCount(result.notes.length)} loaded`}</span>
            {hasNextPage && (
                <div ref={footerRef} className="flex flex-col items-center gap-2">
                    {isFetchNextPageError && (
                        <Text as="p" variant="meta" tone="secondary" role="status">
                            Could not load more results.
                        </Text>
                    )}
                    <Button
                        type="button"
                        variant="subtle"
                        size="sm"
                        aria-disabled={isFetching}
                        onClick={() => {
                            if (isFetching) return;
                            focusFromIndexRef.current = result.notes.length;
                            void fetchNextPage({ cancelRefetch: false });
                        }}
                    >
                        {isFetchingNextPage
                            ? 'Loading more results…'
                            : isFetchNextPageError
                              ? 'Retry loading more results'
                              : 'Load more results'}
                    </Button>
                </div>
            )}
        </>
    );
};

const SearchResultsSkeleton = () => (
    <div className="flex flex-col gap-4" aria-label="Searching notes">
        {Array.from({ length: 2 }, (_, index) => (
            <div key={index} className="result-item gap-3">
                <Skeleton width="45%" height={24} className="rounded-sm" />
                <Skeleton width="100%" height={20} className="rounded-sm" />
                <Skeleton width="75%" height={20} className="rounded-sm" />
                <Skeleton width="30%" height={18} className="mt-1 rounded-sm" />
            </div>
        ))}
    </div>
);

const SearchNoteMeta = ({
    note,
    showWorkspace,
    match,
    children,
}: {
    note: SearchNote;
    showWorkspace: boolean;
    match?: SearchNoteMatch;
    children: React.ReactNode;
}) => {
    const { scopeSearch, workspaces } = useWorkspace();
    const workspaceName = showWorkspace
        ? workspaces.find((workspace) => workspace.id === note.workspaceId)?.name
        : undefined;
    const visibleTags = note.tags.slice(0, 2);
    const hiddenTagCount = note.tags.length - visibleTags.length;
    const updatedAt = formatUpdatedAt(note.updatedAt);
    const compactUnits: Record<string, string> = {
        second: 's',
        minute: 'm',
        hour: 'h',
        day: 'd',
        month: 'mo',
        year: 'y',
    };
    const compactTime = updatedAt
        .replace(/^Updated /, '')
        .replace(/(\d+) (\w+?)s? ago/, (_, value: string, unit: string) => `${value}${compactUnits[unit] ?? unit}`);

    return (
        <footer className="note-footer relative z-[1] flex-wrap">
            {workspaceName && (
                <span className="max-w-28 truncate" title={workspaceName}>
                    {workspaceName}
                </span>
            )}
            {visibleTags.map((tag) => (
                <Link
                    key={tag.id}
                    to={TAG_NOTES_ROUTE}
                    params={{ id: tag.id }}
                    search={{ page: 1, ...scopeSearch }}
                    className="focus-ring-soft inline-flex min-w-0 max-w-28 items-center rounded-sm outline-none max-[999px]:min-h-10 hover:text-accent-primary"
                >
                    <span className="soft-chip truncate">{tag.name}</span>
                </Link>
            ))}
            {hiddenTagCount > 0 && <span>+{hiddenTagCount}</span>}
            <SearchMatchBadge match={match} />
            {children}
            <span className="ml-auto shrink-0" title={updatedAt} aria-label={updatedAt}>
                {compactTime}
            </span>
        </footer>
    );
};

const getSearchPreviewMarker = (kind: SearchPreviewKind) => {
    if (kind === 'list') return '•';
    if (kind === 'checklist') return '☐';
    return null;
};

const getSearchPreviewBlockClassName = (kind: SearchPreviewKind) => {
    if (kind === 'quote') return 'italic';
    if (kind === 'code') return 'font-mono whitespace-pre-wrap';
    return undefined;
};

const SearchPreview = ({
    blocks,
    query,
}: {
    blocks: Array<{ kind: SearchPreviewKind; text: string }>;
    query: string;
}) => (
    <div className="note-preview space-y-1.5 break-words">
        {blocks.map((block, index) => {
            const marker = getSearchPreviewMarker(block.kind);
            return (
                <div key={`${block.kind}:${index}`} className="flex items-start gap-2">
                    {marker && (
                        <span className="w-4 shrink-0 text-center" aria-hidden="true">
                            {marker}
                        </span>
                    )}
                    <p className={`min-w-0 ${getSearchPreviewBlockClassName(block.kind) ?? ''}`}>
                        {block.kind === 'heading' ? (
                            <strong>
                                <Highlight match={query}>{block.text}</Highlight>
                            </strong>
                        ) : (
                            <Highlight match={query}>{block.text}</Highlight>
                        )}
                    </p>
                </div>
            );
        })}
    </div>
);

const RelatedNotes = ({
    note,
    showWorkspace,
    match,
}: {
    note: SearchNote;
    showWorkspace: boolean;
    match?: SearchNoteMatch;
}) => {
    const noteId = note.id;
    const panelId = useId();
    const scope = useWorkspaceScope();
    const [isOpen, setIsOpen] = useState(false);
    const { data, isError, isLoading } = useQuery({
        queryKey: queryKeys.search.related(noteId, 5, scope),
        queryFn: async () => {
            const response = await fetchSearchRelatedNotes(noteId, 5, scope);
            if (response.type === 'error') {
                throw response;
            }

            return response.searchRelatedNotes;
        },
        enabled: isOpen,
        staleTime: SEARCH_RESULT_STALE_TIME_MS,
    });

    return (
        <>
            <SearchNoteMeta note={note} showWorkspace={showWorkspace} match={match}>
                <button
                    type="button"
                    aria-label="Related notes"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => setIsOpen((open) => !open)}
                    className="focus-ring-soft inline-flex min-h-7 items-center gap-1 rounded-sm px-1 outline-none max-[999px]:min-h-10 hover:bg-hover-subtle hover:text-fg-default"
                >
                    Related
                    <Icon.ChevronDown className={isOpen ? 'size-3 rotate-180' : 'size-3'} aria-hidden="true" />
                </button>
            </SearchNoteMeta>
            <div id={panelId} hidden={!isOpen} className="relative z-[1]">
                {isLoading && (
                    <Text as="p" variant="meta" tone="tertiary" className="px-2 py-1.5">
                        Looking for related notes…
                    </Text>
                )}
                {isError && (
                    <Text as="p" variant="meta" tone="error" className="px-2 py-1.5">
                        Related notes could not be loaded.
                    </Text>
                )}
                {!isLoading && !isError && data?.length === 0 && (
                    <Text as="p" variant="meta" tone="tertiary" className="px-2 py-1.5">
                        No direct connections found yet.
                    </Text>
                )}
                {!isLoading && !isError && data && data.length > 0 && (
                    <ul className="flex flex-col">
                        {data.map((relatedNote) => (
                            <li key={relatedNote.id}>
                                <Link
                                    to={NOTE_ROUTE}
                                    params={{ id: relatedNote.id }}
                                    className="focus-ring-soft flex min-h-10 min-w-0 items-start gap-2 rounded-md px-2.5 py-2 outline-none text-fg-secondary transition-colors hover:bg-hover-subtle hover:text-fg-default"
                                >
                                    <Icon.File
                                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fg-tertiary"
                                        aria-hidden="true"
                                    />
                                    <span className="min-w-0 flex-1">
                                        <Text
                                            as="span"
                                            variant="body"
                                            weight="medium"
                                            tone="current"
                                            className="line-clamp-1"
                                        >
                                            {relatedNote.title || 'Untitled'}
                                        </Text>
                                        <Text
                                            as="span"
                                            variant="meta"
                                            tone="tertiary"
                                            className="mt-0.5 block line-clamp-1"
                                        >
                                            {relatedNote.reasons.join(' · ')}
                                        </Text>
                                    </span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </>
    );
};

const SearchAvailabilityNotice = ({ result, mode }: { result: SearchNotesResult; mode: SearchMode }) => {
    if (mode === 'lexical' || (result.semanticAvailable && !result.semanticError)) {
        return null;
    }

    return (
        <Text as="p" variant="meta" tone="tertiary">
            {mode === 'semantic'
                ? 'Meaning search is not ready. Configure an embedding API and build the index in Search settings.'
                : 'Meaning search is not ready, so these results use keyword search only.'}
        </Text>
    );
};

const SearchEmptyState = ({ title, description }: { title: string; description: string }) => (
    <div className="py-10 text-center">
        <Text as="h2" variant="heading" weight="bold">
            {title}
        </Text>
        <Text as="p" variant="meta" tone="tertiary" className="mt-2">
            {description}
        </Text>
    </div>
);

export default function Search() {
    const { scopeSearch, isAll } = useWorkspace();
    const scope = useWorkspaceScope();
    const router = useRouter();
    const { page, query, mode } = Route.useSearch();
    const [draftQuery, setDraftQuery] = useState(query);
    const [isComposing, setIsComposing] = useState(false);
    const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const normalizedQuery = query.trim();
    const {
        isLoading: isCapabilityLoading,
        isError: isCapabilityError,
        isSemanticSearchEnabled,
        isSemanticSearchAvailable,
    } = useSemanticSearchCapability();
    const activeMode: SearchMode = isCapabilityLoading || isSemanticSearchAvailable ? mode : 'lexical';
    const searchParams = {
        scope,
        query: normalizedQuery,
        limit: SEARCH_PAGE_LIMIT,
        offset: (page - 1) * SEARCH_PAGE_LIMIT,
        mode: activeMode,
    };
    const listKey = JSON.stringify(searchParams);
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

    useEffect(() => {
        setDraftQuery(query);
    }, [query]);

    const clearPendingSearch = useCallback(() => {
        if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
            debounceTimerRef.current = null;
        }
    }, []);

    const updateSearch = useCallback(
        (nextQuery: string, nextMode: SearchMode = activeMode, replace = false) => {
            const search = {
                ...scopeSearch,
                query: nextQuery.trim(),
                mode: nextMode,
            } as ReturnType<typeof Route.useSearch>;

            const location = router.buildLocation({ from: SEARCH_ROUTE, search });
            void router.commitLocation({ ...location, ...(replace ? { replace: true } : {}) });
        },
        [activeMode, router, scopeSearch],
    );

    useEffect(() => {
        clearPendingSearch();
        if (isComposing || draftQuery.trim() === normalizedQuery) {
            return;
        }

        debounceTimerRef.current = setTimeout(() => {
            debounceTimerRef.current = null;
            updateSearch(draftQuery, activeMode, true);
        }, SEARCH_DEBOUNCE_MS);

        return clearPendingSearch;
    }, [activeMode, clearPendingSearch, draftQuery, isComposing, normalizedQuery, updateSearch]);

    const handleSubmit = () => {
        if (isComposing) {
            return;
        }

        clearPendingSearch();
        updateSearch(draftQuery);
    };

    const handleModeChange = (nextMode: SearchMode) => {
        clearPendingSearch();
        updateSearch(draftQuery, nextMode);
    };

    return (
        <PageLayout title="Search" variant="none">
            <div ref={pageRef} className="flex w-full max-w-5xl flex-col gap-4">
                <header className="mb-1 flex flex-wrap items-baseline gap-x-3">
                    <Text as="h1" variant="display" weight="bold" tracking="tighter">
                        Search
                    </Text>
                    {normalizedQuery && (
                        <Text as="p" variant="meta" tone="secondary" role="status">
                            {totalCount === undefined ? null : formatResultCount(totalCount)}
                        </Text>
                    )}
                </header>
                <section aria-label="Search controls">
                    <SearchInput
                        value={draftQuery}
                        onChange={setDraftQuery}
                        onCompositionChange={setIsComposing}
                        mode={isSemanticSearchAvailable ? activeMode : undefined}
                        onModeChange={isSemanticSearchAvailable ? handleModeChange : undefined}
                        placeholder={
                            isSemanticSearchAvailable ? 'Search or describe a memory' : 'Search notes by keyword'
                        }
                        onSubmit={handleSubmit}
                        onClear={() => {
                            clearPendingSearch();
                            updateSearch('');
                        }}
                        autoFocus={!normalizedQuery}
                    />
                </section>
                {!normalizedQuery ? (
                    <>
                        <SearchEmptyState
                            title="Start with anything you remember"
                            description="Enter a word or phrase above."
                        />
                        {!isCapabilityLoading && !isCapabilityError && !isSemanticSearchEnabled && (
                            <Text as="p" variant="meta" tone="tertiary" className="text-center">
                                Meaning search is off.{' '}
                                <Link
                                    to={SETTINGS_SEARCH_ROUTE}
                                    className="focus-ring-soft rounded-sm underline underline-offset-2 outline-none hover:text-fg-default"
                                >
                                    Enable meaning search
                                </Link>
                            </Text>
                        )}
                    </>
                ) : isCapabilityLoading ? (
                    <SearchResultsSkeleton />
                ) : (
                    <QueryBoundary
                        fallback={<SearchResultsSkeleton />}
                        errorTitle="Failed to load search results"
                        errorDescription={`Retry loading results for "${normalizedQuery}".`}
                        resetKeys={[listKey]}
                    >
                        <SearchNotes
                            key={listKey}
                            searchParams={searchParams}
                            onTotalCount={handleTotalCount}
                            render={(result, listRef) => (
                                <>
                                    <SearchAvailabilityNotice result={result} mode={activeMode} />
                                    {result.notes.length > 0 ? (
                                        <section
                                            ref={listRef}
                                            aria-label="Search results"
                                            className="flex flex-col gap-4"
                                        >
                                            {result.notes.map((note) => {
                                                const previewBlocks = getSearchPreviewBlocks(
                                                    note.content,
                                                    normalizedQuery,
                                                    { title: note.title },
                                                );
                                                const match = result.matches.find((item) => item.noteId === note.id);
                                                return (
                                                    <article key={note.id} className="result-item" data-search-result>
                                                        <h2 className="text-body font-bold tracking-tight">
                                                            {note.pinned && (
                                                                <Icon.Pin
                                                                    className="mr-1.5 inline size-3.5 text-accent-primary"
                                                                    weight="fill"
                                                                    aria-label="Pinned note"
                                                                />
                                                            )}
                                                            <Link
                                                                to={NOTE_ROUTE}
                                                                params={{ id: note.id }}
                                                                className="break-words outline-none after:absolute after:inset-0 after:rounded-lg hover:text-accent-primary focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-border-focus"
                                                            >
                                                                <Highlight match={normalizedQuery}>
                                                                    {note.title || 'Untitled'}
                                                                </Highlight>
                                                            </Link>
                                                        </h2>
                                                        {previewBlocks.length > 0 && (
                                                            <SearchPreview
                                                                blocks={previewBlocks}
                                                                query={normalizedQuery}
                                                            />
                                                        )}
                                                        <RelatedNotes note={note} showWorkspace={isAll} match={match} />
                                                    </article>
                                                );
                                            })}
                                        </section>
                                    ) : (
                                        <SearchEmptyState
                                            title="No results found"
                                            description={
                                                activeMode === 'semantic' && !result.semanticAvailable
                                                    ? 'Meaning search must be configured before it can find related notes.'
                                                    : 'Try a different word or search method.'
                                            }
                                        />
                                    )}
                                </>
                            )}
                        />
                    </QueryBoundary>
                )}
            </div>
        </PageLayout>
    );
}
