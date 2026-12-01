import { QueryClientProvider } from '@tanstack/react-query';
import {
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
    RouterProvider,
} from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { deleteReminder, fetchOpenReminderOverview, fetchReminders, updateReminder } from '~/apis/reminder.api';
import { fetchWorkspaces } from '~/apis/workspace.api';
import { ConfirmProvider, ToastProvider } from '~/components/ui';
import type { Reminder } from '~/models/reminder.model';
import { validateReminderSearch } from '~/modules/route-search';
import { REMINDERS_ROUTE } from '~/modules/url';
import { validateWorkspaceSearch } from '~/modules/workspace-scope';
import { WorkspaceProvider } from '~/store/workspace';
import { createTestQueryClient } from '~/test/test-utils';

import Reminders from './Reminders';

vi.mock('~/apis/reminder.api', () => ({
    createReminder: vi.fn(),
    deleteReminder: vi.fn(),
    fetchOpenReminderOverview: vi.fn(),
    fetchReminders: vi.fn(),
    updateReminder: vi.fn(),
}));

vi.mock('~/apis/workspace.api', () => ({ fetchWorkspaces: vi.fn() }));

const createReminderFixture = (patch: Partial<Reminder> = {}): Reminder => ({
    id: 'reminder-1',
    noteId: 7,
    reminderDate: String(Date.now() - 60_000),
    completed: false,
    priority: 'high',
    content: 'Review the launch checklist',
    createdAt: String(Date.now() - 120_000),
    updatedAt: String(Date.now() - 60_000),
    ...patch,
});

const emptyCollection = { totalCount: 0, reminders: [] };

const overview = (count = 0) => ({
    type: 'success' as const,
    overdue: { totalCount: count, reminders: count ? [createReminderFixture()] : [] },
    today: emptyCollection,
    upcoming: emptyCollection,
});

const batch = (start: number, length: number, totalCount: number) => ({
    type: 'success' as const,
    reminders: {
        totalCount,
        reminders: Array.from({ length }, (_, index) =>
            createReminderFixture({ id: String(start + index), content: `Reminder ${start + index}` }),
        ),
    },
});

const renderPage = async (
    initialEntry = '/reminders?status=open&scope=all&priority=all&page=1',
    workspaces = false,
) => {
    const queryClient = createTestQueryClient();
    const rootRoute = createRootRoute({
        validateSearch: validateWorkspaceSearch,
        component: () => (
            <main>
                <div />
                {workspaces ? (
                    <WorkspaceProvider>
                        <Reminders />
                    </WorkspaceProvider>
                ) : (
                    <Reminders />
                )}
            </main>
        ),
    });
    const remindersRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: REMINDERS_ROUTE,
        validateSearch: validateReminderSearch,
        component: () => null,
    });
    const router = createRouter({
        routeTree: rootRoute.addChildren([remindersRoute]),
        history: createMemoryHistory({ initialEntries: [initialEntry] }),
    });

    render(
        <QueryClientProvider client={queryClient}>
            <ConfirmProvider>
                <ToastProvider>
                    <RouterProvider router={router} />
                </ToastProvider>
            </ConfirmProvider>
        </QueryClientProvider>,
    );

    await act(async () => {
        await router.load();
    });

    return router;
};

describe('<Reminders />', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
        window.sessionStorage.clear();
        vi.mocked(fetchOpenReminderOverview).mockResolvedValue(overview());
        vi.mocked(updateReminder).mockResolvedValue({ type: 'success' } as never);
        vi.mocked(deleteReminder).mockResolvedValue({ type: 'success' } as never);
        vi.mocked(fetchReminders).mockResolvedValue({
            type: 'success',
            reminders: {
                totalCount: 6,
                reminders: [createReminderFixture()],
            },
        } as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('opens the scoped list with the same overview date boundary', async () => {
        vi.mocked(fetchOpenReminderOverview).mockResolvedValue({
            type: 'success',
            overdue: {
                totalCount: 6,
                reminders: [createReminderFixture()],
            },
            today: emptyCollection,
            upcoming: emptyCollection,
        } as never);
        const user = userEvent.setup();
        const router = await renderPage();
        expect(await screen.findByRole('heading', { name: 'Overdue' })).toBeInTheDocument();
        const overviewParams = vi.mocked(fetchOpenReminderOverview).mock.calls[0]?.[0];

        await user.click(screen.getByRole('button', { name: /view all/i }));

        await waitFor(() => {
            expect(fetchReminders).toHaveBeenCalledWith({
                scope: { kind: 'workspace', workspaceId: '1' },
                filter: {
                    status: 'open',
                    end: overviewParams?.now,
                    sortBy: 'reminderDate',
                    sortOrder: 'desc',
                },
                limit: 25,
                offset: 0,
            });
        });
        expect(router.state.location.search).toMatchObject({ scope: 'overdue' });
        expect(new URLSearchParams(router.state.location.searchStr).has('page')).toBe(false);
    });

    it('switches to completed reminders with reset scope and pagination', async () => {
        vi.mocked(fetchOpenReminderOverview).mockResolvedValue({
            type: 'success',
            overdue: emptyCollection,
            today: emptyCollection,
            upcoming: emptyCollection,
        } as never);
        const user = userEvent.setup();
        const router = await renderPage('/reminders?status=open&scope=today&priority=high&page=3');

        await user.click(await screen.findByRole('radio', { name: 'Completed' }));

        await waitFor(() => {
            expect(fetchReminders).toHaveBeenCalledWith({
                scope: { kind: 'workspace', workspaceId: '1' },
                filter: {
                    status: 'completed',
                    priority: 'high',
                    sortBy: 'updatedAt',
                    sortOrder: 'desc',
                },
                limit: 25,
                offset: 0,
            });
        });
        expect(router.state.location.search).toMatchObject({ status: 'completed', scope: 'all' });
        expect(new URLSearchParams(router.state.location.searchStr).has('page')).toBe(false);
    });

    it('reports the total across all overview sections beside the page title', async () => {
        vi.mocked(fetchOpenReminderOverview).mockResolvedValue({
            ...overview(2),
            today: { totalCount: 3, reminders: [createReminderFixture({ id: 'today' })] },
            upcoming: { totalCount: 4, reminders: [createReminderFixture({ id: 'upcoming' })] },
        });

        await renderPage();

        expect(await screen.findByText('9 open reminders')).toBeVisible();
        for (const name of ['Overdue', 'Today', 'Upcoming']) {
            expect(screen.getByRole('region', { name })).toBeInTheDocument();
        }
    });

    it.each([
        'open',
        'completed',
    ] as const)('shows a short empty state and zero count for %s reminders', async (status) => {
        vi.mocked(fetchReminders).mockResolvedValue({ type: 'success', reminders: emptyCollection });

        await renderPage(`/reminders?status=${status}`);

        expect(await screen.findByText(`No ${status} reminders`)).toBeVisible();
        expect(await screen.findByText(`0 ${status} reminders`)).toBeVisible();
    });

    it('opens an old page link from the first reminder and appends results without changing the URL or scroll position', async () => {
        vi.mocked(fetchReminders)
            .mockResolvedValueOnce(batch(0, 25, 27))
            .mockResolvedValueOnce(batch(25, 2, 27));
        const user = userEvent.setup();
        const router = await renderPage('/reminders?status=completed&page=2');
        expect(await screen.findByText('Reminder 0')).toBeVisible();
        expect(fetchReminders).toHaveBeenCalledWith(expect.objectContaining({ offset: 0 }));
        const main = screen.getByRole('main');
        main.scrollTop = 480;
        fireEvent.scroll(main);
        const originalHref = router.state.location.href;

        await user.click(screen.getByRole('button', { name: 'Load more reminders' }));

        expect(await screen.findByText('Reminder 26')).toBeVisible();
        expect(screen.getByText('Reminder 0')).toBeVisible();
        expect(screen.getByText('27 of 27 reminders loaded')).toBeInTheDocument();
        expect(fetchReminders).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 25 }));
        expect(router.state.location.href).toBe(originalHref);
        expect(main.scrollTop).toBe(480);
        expect(screen.queryByRole('button', { name: 'Load more reminders' })).not.toBeInTheDocument();
    });

    it('opens an old page link past the remaining results from the first reminder without rewriting it', async () => {
        vi.mocked(fetchReminders).mockResolvedValueOnce(batch(0, 5, 5));

        const router = await renderPage('/reminders?status=completed&page=10');

        expect(await screen.findByText('Reminder 4')).toBeVisible();
        expect(vi.mocked(fetchReminders).mock.calls.map(([params]) => params.offset)).toEqual([0]);
        expect(router.state.location.search.page).toBe(10);
        expect(screen.queryByText('No completed reminders')).not.toBeInTheDocument();
    });

    it('loads near the end, retains rows after a failure, and retries the same offset', async () => {
        let onIntersect: IntersectionObserverCallback | undefined;
        const observer = { observe: vi.fn(), disconnect: vi.fn() };
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(callback: IntersectionObserverCallback) {
                    onIntersect = callback;
                }
                observe = observer.observe;
                disconnect = observer.disconnect;
            },
        );
        vi.mocked(fetchReminders)
            .mockResolvedValueOnce(batch(0, 25, 26))
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(batch(25, 1, 26));
        const user = userEvent.setup();
        await renderPage('/reminders?status=completed');
        await screen.findByText('Reminder 0');
        await waitFor(() => expect(observer.observe).toHaveBeenCalled());

        act(() => {
            onIntersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
        });

        expect(await screen.findByText('Could not load more reminders.')).toBeVisible();
        expect(screen.getByText('Reminder 0')).toBeVisible();
        expect(fetchReminders).toHaveBeenCalledTimes(2);
        await user.click(screen.getByRole('button', { name: 'Retry loading more reminders' }));

        expect(await screen.findByText('Reminder 25')).toBeVisible();
        expect(
            vi
                .mocked(fetchReminders)
                .mock.calls.slice(1)
                .map(([params]) => params.offset),
        ).toEqual([25, 25]);
        expect(screen.getByText('26 of 26 reminders loaded')).toBeInTheDocument();
    });

    it('deduplicates reminders that shift between loaded batches', async () => {
        vi.mocked(fetchReminders)
            .mockResolvedValueOnce(batch(0, 25, 27))
            .mockResolvedValueOnce(batch(24, 3, 27));
        const user = userEvent.setup();
        await renderPage('/reminders?status=completed');

        await user.click(await screen.findByRole('button', { name: 'Load more reminders' }));

        expect(await screen.findByText('Reminder 26')).toBeVisible();
        expect(screen.getAllByText('Reminder 24')).toHaveLength(1);
    });

    it('recovers the initial list after a loading failure', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.mocked(fetchReminders)
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(batch(0, 1, 1));
        const user = userEvent.setup();
        await renderPage('/reminders?status=completed');
        expect(await screen.findByText('Failed to load reminders')).toBeVisible();

        await user.click(screen.getByRole('button', { name: 'Try again' }));

        expect(await screen.findByText('Reminder 0')).toBeVisible();
        expect(screen.getByText('1 completed reminder')).toBeVisible();
    });

    it('filters by priority with arrow keys from the trigger and closes on Enter', async () => {
        const user = userEvent.setup();
        const router = await renderPage('/reminders?status=completed&page=3');
        await screen.findByText('Review the launch checklist');
        screen.getByRole('button', { name: 'Filter reminders by priority' }).focus();
        await user.keyboard('{Enter}');
        expect(await screen.findByRole('radio', { name: 'All priorities' })).toHaveFocus();

        await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');

        await waitFor(() => {
            expect(fetchReminders).toHaveBeenLastCalledWith(
                expect.objectContaining({ filter: expect.objectContaining({ priority: 'medium' }), offset: 0 }),
            );
        });
        expect(screen.queryByRole('dialog', { name: 'Reminder priority' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Remove filter Medium priority' })).toBeVisible();
        expect(new URLSearchParams(router.state.location.searchStr).has('page')).toBe(false);
    });

    it.each([
        'Remove filter Medium priority',
        'Clear filters',
    ])('returns focus to the priority button after %s clears the filter', async (clearButtonName) => {
        const user = userEvent.setup();
        const router = await renderPage('/reminders?status=completed&priority=medium');
        await screen.findByRole('button', { name: 'Remove filter Medium priority' });

        await user.click(screen.getByRole('button', { name: clearButtonName }));

        await waitFor(() => expect(router.state.location.search).toMatchObject({ priority: 'all' }));
        expect(screen.getByRole('button', { name: 'Filter reminders by priority' })).toHaveFocus();
    });

    it('returns from a scope to the overview without a page param', async () => {
        vi.mocked(fetchOpenReminderOverview).mockResolvedValue(overview(1));
        const user = userEvent.setup();
        const router = await renderPage('/reminders?scope=today&page=2');

        await user.click(await screen.findByRole('button', { name: 'All open reminders' }));

        expect(await screen.findByRole('heading', { name: 'Upcoming' })).toBeVisible();
        expect(router.state.location.search).toMatchObject({ scope: 'all' });
        expect(new URLSearchParams(router.state.location.searchStr).has('page')).toBe(false);
    });

    it('completes a reminder and refreshes the overview count', async () => {
        vi.mocked(fetchOpenReminderOverview).mockResolvedValueOnce(overview(1)).mockResolvedValue(overview());
        const user = userEvent.setup();
        await renderPage();

        await user.click(
            await screen.findByRole('checkbox', { name: 'Complete reminder: Review the launch checklist' }),
        );

        expect(updateReminder).toHaveBeenCalledWith({ id: 'reminder-1', completed: true });
        expect(await screen.findByText('No open reminders')).toBeVisible();
        expect(screen.getByText('0 open reminders')).toBeVisible();
    });

    it('reopens completed reminders and refreshes the loaded list', async () => {
        vi.mocked(fetchReminders)
            .mockResolvedValueOnce({
                type: 'success',
                reminders: { totalCount: 1, reminders: [createReminderFixture({ completed: true })] },
            })
            .mockResolvedValue({ type: 'success', reminders: emptyCollection });
        const user = userEvent.setup();
        await renderPage('/reminders?status=completed');

        await user.click(await screen.findByRole('checkbox', { name: 'Reopen reminder: Review the launch checklist' }));

        expect(updateReminder).toHaveBeenCalledWith({ id: 'reminder-1', completed: false });
        expect(await screen.findByText('No completed reminders')).toBeVisible();
        expect(screen.getByText('0 completed reminders')).toBeVisible();
    });

    it('requires confirmation before deleting and keeps the reminder when cancelled', async () => {
        vi.mocked(fetchOpenReminderOverview).mockResolvedValueOnce(overview(1)).mockResolvedValue(overview());
        const user = userEvent.setup();
        await renderPage();
        await user.click(await screen.findByRole('button', { name: 'Reminder actions' }));
        await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
        expect(await screen.findByText('Delete this reminder? This cannot be undone.')).toBeVisible();

        await user.click(screen.getByRole('button', { name: 'Cancel' }));

        expect(deleteReminder).not.toHaveBeenCalled();
        expect(screen.getByText('Review the launch checklist')).toBeVisible();
        await user.click(screen.getByRole('button', { name: 'Reminder actions' }));
        await user.click(screen.getByRole('menuitem', { name: 'Delete' }));
        await user.click(await screen.findByRole('button', { name: 'OK' }));

        expect(deleteReminder).toHaveBeenCalledWith('reminder-1');
        expect(await screen.findByText('No open reminders')).toBeVisible();
    });

    it.each([
        { entry: '/reminders', scope: { kind: 'all', listedOnly: true } },
        { entry: '/reminders?workspace=2', scope: { kind: 'workspace', workspaceId: '2' } },
    ])('keeps workspace scope through status and priority changes for $entry', async ({ entry, scope }) => {
        vi.mocked(fetchWorkspaces).mockResolvedValue({
            type: 'success',
            workspaces: [
                { id: '1', name: 'Notes' },
                { id: '2', name: 'Work' },
            ],
        } as never);
        const user = userEvent.setup();
        const router = await renderPage(entry, true);
        await waitFor(() => {
            expect(fetchOpenReminderOverview).toHaveBeenLastCalledWith(expect.objectContaining({ scope }));
        });

        await user.click(screen.getByRole('radio', { name: 'Completed' }));
        await user.click(screen.getByRole('button', { name: 'Filter reminders by priority' }));
        await user.click(await screen.findByRole('radio', { name: 'Low priority' }));

        await waitFor(() => {
            expect(fetchReminders).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    scope,
                    filter: expect.objectContaining({ status: 'completed', priority: 'low' }),
                }),
            );
        });
        expect(router.state.location.search.workspace).toBe(scope.kind === 'workspace' ? '2' : undefined);
    });
});
