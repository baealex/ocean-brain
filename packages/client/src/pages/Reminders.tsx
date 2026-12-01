import { useSuspenseInfiniteQuery, useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, useRouter } from '@tanstack/react-router';
import { type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fetchOpenReminderOverview, fetchReminders, type ReminderListFilter } from '~/apis/reminder.api';
import { QueryBoundary } from '~/components/app';
import * as Icon from '~/components/icon';
import useNoteGridScrollAnchor from '~/components/note-list/useNoteGridScrollAnchor';
import ReminderCard from '~/components/reminder/ReminderCard';
import ReminderModal from '~/components/reminder/ReminderModal';
import ReminderToolbar from '~/components/reminder/ReminderToolbar';
import useReminderTimeBoundaries from '~/components/reminder/useReminderTimeBoundaries';
import { PageLayout, Skeleton } from '~/components/shared';
import InfiniteListFooter from '~/components/shared/InfiniteListFooter';
import { Button, Text, useConfirm } from '~/components/ui';
import useReminderMutate from '~/hooks/resource/useReminderMutate';
import { useWorkspaceScope } from '~/hooks/useWorkspaceScope';
import type { Reminder, Reminders as ReminderCollection, ReminderPriority } from '~/models/reminder.model';
import { queryKeys } from '~/modules/query-key-factory';
import type { ReminderRouteSearch } from '~/modules/route-search';
import { REMINDERS_ROUTE } from '~/modules/url';

const Route = getRouteApi(REMINDERS_ROUTE);
const PAGE_LIMIT = 25;
const OVERVIEW_LIMIT = 5;

type ReminderScope = Exclude<ReminderRouteSearch['scope'], 'all'>;

interface TimeBoundaries {
    now: string;
    tomorrow: string;
}

interface ReminderActions {
    onUpdate: ReturnType<typeof useReminderMutate>['onUpdate'];
    onPostpone: ReturnType<typeof useReminderMutate>['onPostpone'];
    onDelete: (id: string, noteId: string) => void;
    onEdit: (reminder: Reminder) => void;
}

const scopeDetails: Record<ReminderScope, { title: string; empty: string }> = {
    overdue: { title: 'Overdue', empty: 'Nothing overdue' },
    today: { title: 'Today', empty: 'Nothing else due today' },
    upcoming: { title: 'Upcoming', empty: 'Nothing upcoming' },
};

const getPriority = (priority: ReminderRouteSearch['priority']) =>
    priority === 'all' ? undefined : (priority as ReminderPriority);

const buildOpenFilter = (
    scope: ReminderScope,
    priority: ReminderRouteSearch['priority'],
    boundaries: TimeBoundaries,
): ReminderListFilter => {
    const baseFilter = {
        status: 'open' as const,
        ...(getPriority(priority) ? { priority: getPriority(priority) } : {}),
        sortBy: 'reminderDate' as const,
    };

    if (scope === 'overdue') return { ...baseFilter, end: boundaries.now, sortOrder: 'desc' };
    if (scope === 'today') {
        return { ...baseFilter, start: boundaries.now, end: boundaries.tomorrow, sortOrder: 'asc' };
    }
    return { ...baseFilter, start: boundaries.tomorrow, sortOrder: 'asc' };
};

function ReminderListSkeleton() {
    return (
        <div role="status" aria-label="Loading reminders" className="flex flex-col gap-3">
            <Skeleton height="120px" />
            <Skeleton height="120px" />
            <Skeleton height="120px" />
        </div>
    );
}

function ReminderCards({
    reminders,
    actions,
    listRef,
}: {
    reminders: Reminder[];
    actions: ReminderActions;
    listRef?: RefObject<HTMLDivElement | null>;
}) {
    return (
        <div ref={listRef} className="flex flex-col gap-3">
            {reminders.map((reminder) => (
                <ReminderCard
                    key={reminder.id}
                    reminder={reminder}
                    onUpdate={actions.onUpdate}
                    onPostpone={actions.onPostpone}
                    onDelete={actions.onDelete}
                    onEdit={actions.onEdit}
                />
            ))}
        </div>
    );
}

function ReminderOverviewSection({
    scope,
    collection,
    actions,
    onViewAll,
}: {
    scope: ReminderScope;
    collection: ReminderCollection;
    actions: ReminderActions;
    onViewAll: (scope: ReminderScope) => void;
}) {
    const detail = scopeDetails[scope];
    const headingId = `reminder-${scope}-heading`;

    return (
        <section aria-labelledby={headingId}>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-baseline gap-2">
                    <Text as="h2" id={headingId} variant="body" weight="bold">
                        {detail.title}
                    </Text>
                    <Text as="span" variant="meta" tone={scope === 'overdue' ? 'error' : 'tertiary'}>
                        {collection.totalCount}
                    </Text>
                </div>
                {collection.totalCount > OVERVIEW_LIMIT && (
                    <Button type="button" variant="subtle" size="sm" onClick={() => onViewAll(scope)}>
                        View all
                        <Icon.ArrowRight className="size-3.5" aria-hidden="true" />
                    </Button>
                )}
            </div>
            {collection.reminders.length > 0 ? (
                <ReminderCards reminders={collection.reminders} actions={actions} />
            ) : (
                <Text as="p" variant="meta" tone="tertiary">
                    {detail.empty}
                </Text>
            )}
        </section>
    );
}

function OpenReminderOverview({
    priority,
    boundaries,
    actions,
    onViewAll,
    onTotalCount,
}: {
    priority: ReminderRouteSearch['priority'];
    boundaries: TimeBoundaries;
    actions: ReminderActions;
    onViewAll: (scope: ReminderScope) => void;
    onTotalCount: (count: number) => void;
}) {
    const workspaceScope = useWorkspaceScope();
    const queryParams = {
        scope: workspaceScope,
        now: boundaries.now,
        tomorrow: boundaries.tomorrow,
        priority: getPriority(priority),
        limit: OVERVIEW_LIMIT,
    };
    const { data } = useSuspenseQuery({
        queryKey: queryKeys.reminders.overview(queryParams),
        queryFn: async () => {
            const response = await fetchOpenReminderOverview(queryParams);
            if (response.type === 'error') throw response;
            return response;
        },
    });
    const totalCount = data.overdue.totalCount + data.today.totalCount + data.upcoming.totalCount;

    useEffect(() => onTotalCount(totalCount), [onTotalCount, totalCount]);

    if (totalCount === 0) {
        return (
            <Text as="p" variant="meta" tone="secondary" className="py-8 text-center">
                No open reminders
            </Text>
        );
    }

    return (
        <div className="flex flex-col gap-8">
            {(['overdue', 'today', 'upcoming'] as const).map((scope) => (
                <ReminderOverviewSection
                    key={scope}
                    scope={scope}
                    collection={data[scope]}
                    actions={actions}
                    onViewAll={onViewAll}
                />
            ))}
        </div>
    );
}

function InfiniteReminderList({
    status,
    scope,
    priority,
    boundaries,
    actions,
    onBackToOverview,
    onTotalCount,
}: {
    status: ReminderRouteSearch['status'];
    scope: ReminderRouteSearch['scope'];
    priority: ReminderRouteSearch['priority'];
    boundaries: TimeBoundaries;
    actions: ReminderActions;
    onBackToOverview: () => void;
    onTotalCount: (count: number) => void;
}) {
    const filter: ReminderListFilter =
        status === 'completed'
            ? {
                  status: 'completed',
                  ...(getPriority(priority) ? { priority: getPriority(priority) } : {}),
                  sortBy: 'updatedAt',
                  sortOrder: 'desc',
              }
            : buildOpenFilter(scope as ReminderScope, priority, boundaries);
    const workspaceScope = useWorkspaceScope();
    const params = { scope: workspaceScope, filter, limit: PAGE_LIMIT, offset: 0 };
    const listRef = useRef<HTMLDivElement>(null);
    const { data, fetchNextPage, hasNextPage, isFetching, isFetchingNextPage, isFetchNextPageError } =
        useSuspenseInfiniteQuery({
            queryKey: queryKeys.reminders.listPages(params),
            initialPageParam: params.offset,
            queryFn: async ({ pageParam }) => {
                const response = await fetchReminders({ ...params, offset: pageParam });
                if (response.type === 'error') throw response;
                return { ...response.reminders, offset: pageParam };
            },
            getNextPageParam(lastPage) {
                const nextOffset = lastPage.offset + lastPage.reminders.length;
                return nextOffset > lastPage.offset && nextOffset < lastPage.totalCount ? nextOffset : undefined;
            },
        });
    const reminders = useMemo(
        () => Array.from(new Map(data.pages.flatMap((part) => part.reminders.map((item) => [item.id, item]))).values()),
        [data.pages],
    );
    const totalCount = data.pages.at(-1)?.totalCount ?? 0;
    useNoteGridScrollAnchor(listRef, reminders.length > 0);
    useEffect(() => onTotalCount(totalCount), [onTotalCount, totalCount]);

    return (
        <section
            aria-label={status === 'completed' ? 'Completed reminders' : scopeDetails[scope as ReminderScope].title}
        >
            {status === 'open' && (
                <>
                    <Button type="button" variant="subtle" size="sm" className="mb-5" onClick={onBackToOverview}>
                        <Icon.ArrowLeft className="size-3.5" aria-hidden="true" />
                        All open reminders
                    </Button>
                    <div className="mb-3 flex items-baseline gap-2">
                        <Text as="h2" variant="body" weight="bold">
                            {scopeDetails[scope as ReminderScope].title}
                        </Text>
                        <Text as="span" variant="meta" tone={scope === 'overdue' ? 'error' : 'tertiary'}>
                            {totalCount}
                        </Text>
                    </div>
                </>
            )}
            {reminders.length > 0 ? (
                <ReminderCards reminders={reminders} actions={actions} listRef={listRef} />
            ) : (
                <Text as="p" variant="meta" tone="secondary" className="py-8 text-center">
                    {status === 'completed' ? 'No completed reminders' : 'No open reminders'}
                </Text>
            )}
            <div className="mt-4">
                <InfiniteListFooter
                    itemName="reminders"
                    listRef={listRef}
                    loadedCount={reminders.length}
                    totalCount={totalCount}
                    hasNextPage={hasNextPage}
                    isFetching={isFetching}
                    isFetchingNextPage={isFetchingNextPage}
                    isFetchNextPageError={isFetchNextPageError}
                    onLoadMore={() => void fetchNextPage({ cancelRefetch: false })}
                />
            </div>
        </section>
    );
}

export default function Reminders() {
    const workspaceScope = useWorkspaceScope();
    const router = useRouter();
    const search = Route.useSearch();
    const { status, scope, priority } = search;
    const { onUpdate, onPostpone, onDelete } = useReminderMutate();
    const confirm = useConfirm();
    const [editingReminder, setEditingReminder] = useState<Reminder>();
    const boundaries = useReminderTimeBoundaries();
    const listKey = JSON.stringify({ workspaceScope, status, scope, priority, boundaries });
    const pageRef = useRef<HTMLDivElement>(null);
    const previousListKey = useRef(listKey);
    const [listCount, setListCount] = useState<{ listKey: string; count: number } | null>(null);
    const totalCount = listCount?.listKey === listKey ? listCount.count : undefined;
    const handleTotalCount = useCallback((count: number) => setListCount({ listKey, count }), [listKey]);

    useLayoutEffect(() => {
        if (previousListKey.current === listKey) return;
        previousListKey.current = listKey;
        const scrollContainer = pageRef.current?.closest('main');
        if (scrollContainer) scrollContainer.scrollTop = 0;
    }, [listKey]);

    const updateSearch = (changes: Partial<Omit<ReminderRouteSearch, 'page'>>) => {
        const { page: _page, ...current } = search;
        const location = router.buildLocation({
            from: REMINDERS_ROUTE,
            search: { ...current, ...changes } as typeof search,
        });
        void router.commitLocation(location);
    };
    const handleDelete = async (id: string, noteId: string) => {
        if (await confirm('Delete this reminder? This cannot be undone.')) await onDelete(id, noteId);
    };
    const actions: ReminderActions = { onUpdate, onPostpone, onDelete: handleDelete, onEdit: setEditingReminder };

    return (
        <>
            <PageLayout title="Reminders" variant="none">
                <div ref={pageRef} className="flex flex-col gap-4">
                    <header className="mb-1 flex flex-wrap items-baseline gap-x-3">
                        <Text as="h1" variant="display" weight="bold" tracking="tighter">
                            Reminders
                        </Text>
                        <Text as="p" variant="meta" tone="secondary" role="status">
                            {totalCount === undefined
                                ? null
                                : `${totalCount.toLocaleString()} ${status} reminder${totalCount === 1 ? '' : 's'}`}
                        </Text>
                    </header>
                    <ReminderToolbar
                        status={status}
                        priority={priority}
                        onStatusChange={(nextStatus) => updateSearch({ status: nextStatus, scope: 'all' })}
                        onPriorityChange={(nextPriority) => updateSearch({ priority: nextPriority })}
                    />
                    <QueryBoundary
                        fallback={<ReminderListSkeleton />}
                        errorTitle="Failed to load reminders"
                        errorDescription="Retry loading the reminder workspace."
                        resetKeys={[listKey]}
                    >
                        {status === 'open' && scope === 'all' ? (
                            <OpenReminderOverview
                                key={listKey}
                                priority={priority}
                                boundaries={boundaries}
                                actions={actions}
                                onTotalCount={handleTotalCount}
                                onViewAll={(nextScope) => updateSearch({ scope: nextScope })}
                            />
                        ) : (
                            <InfiniteReminderList
                                key={listKey}
                                status={status}
                                scope={scope}
                                priority={priority}
                                boundaries={boundaries}
                                actions={actions}
                                onTotalCount={handleTotalCount}
                                onBackToOverview={() => updateSearch({ scope: 'all' })}
                            />
                        )}
                    </QueryBoundary>
                </div>
            </PageLayout>
            <ReminderModal
                isOpen={Boolean(editingReminder)}
                mode="edit"
                reminder={editingReminder}
                onClose={() => setEditingReminder(undefined)}
                onSave={async (date, nextPriority, content) => {
                    if (!editingReminder) return false;
                    return onUpdate(editingReminder.id, String(editingReminder.noteId), {
                        reminderDate: date,
                        priority: nextPriority,
                        content,
                    });
                }}
            />
        </>
    );
}
