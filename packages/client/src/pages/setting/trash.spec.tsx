import { QueryClientProvider } from '@tanstack/react-query';
import {
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
    defaultStringifySearch,
    Outlet,
    RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
    fetchBackReferences,
    fetchTrashedNote,
    fetchTrashedNotes,
    purgeTrashedNote,
    restoreTrashedNote,
} from '~/apis/note.api';
import { ConfirmProvider, ToastProvider } from '~/components/ui';
import { queryKeys } from '~/modules/query-key-factory';
import { validatePaginationSearch } from '~/modules/route-search';
import { NOTE_ROUTE, SETTINGS_ROUTE, SETTINGS_TRASH_ROUTE, SETTINGS_WORKSPACE_ROUTE } from '~/modules/url';
import { validateWorkspaceSearch } from '~/modules/workspace-scope';
import { createTestQueryClient } from '~/test/test-utils';
import Trash from './trash';

const { workspaceState } = vi.hoisted(() => ({
    workspaceState: {
        workspaceId: '1',
        multiple: false,
        isAll: false,
        workspaces: [
            { id: '1', name: 'Notes' },
            { id: '2', name: 'Work' },
        ],
        activeWorkspace: { id: '1', name: 'Notes' },
    },
}));

vi.mock('~/store/workspace', () => ({ useWorkspace: () => workspaceState }));

vi.mock('~/apis/note.api', () => ({
    fetchBackReferences: vi.fn(),
    fetchTrashedNote: vi.fn(),
    fetchTrashedNotes: vi.fn(),
    purgeTrashedNote: vi.fn(),
    restoreTrashedNote: vi.fn(),
}));

const trashedNote = {
    id: '7',
    workspaceId: '1',
    title: 'Disposable note',
    createdAt: '2026-03-01T00:00:00.000Z',
    updatedAt: '2026-03-10T12:00:00.000Z',
    deletedAt: '2026-03-31T01:00:00.000Z',
    contentPreview: 'This is a deleted body preview.',
    pinned: false,
    order: 0,
    layout: 'wide' as const,
    tagNames: ['trash'],
};

const batch = (start: number, length: number, totalCount: number) => ({
    type: 'success' as const,
    trashedNotes: {
        totalCount,
        notes: Array.from({ length }, (_, index) => ({
            ...trashedNote,
            id: String(start + index),
            title: `Deleted note ${start + index}`,
        })),
    },
});

const renderPage = async (initialEntry = SETTINGS_TRASH_ROUTE, refetch = false) => {
    const queryClient = createTestQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    if (!refetch) invalidateSpy.mockResolvedValue(undefined);
    const rootRoute = createRootRoute({
        validateSearch: validateWorkspaceSearch,
        component: () => (
            <main>
                <Outlet />
            </main>
        ),
    });
    const trashRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: SETTINGS_TRASH_ROUTE,
        validateSearch: validatePaginationSearch,
        component: Trash,
    });
    const noteRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: NOTE_ROUTE,
        component: () => <p>Restored note</p>,
    });
    const settingsRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: SETTINGS_ROUTE,
        component: () => <p>Settings</p>,
    });
    const workspaceSettingsRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: SETTINGS_WORKSPACE_ROUTE,
        component: () => <p>Workspace settings</p>,
    });
    const router = createRouter({
        routeTree: rootRoute.addChildren([trashRoute, noteRoute, settingsRoute, workspaceSettingsRoute]),
        history: createMemoryHistory({ initialEntries: [initialEntry] }),
        stringifySearch: (search) =>
            defaultStringifySearch({
                ...search,
                ...(typeof search.workspace === 'string' ? { workspace: Number(search.workspace) } : {}),
            }),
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

    return { invalidateSpy, router };
};

describe('<Trash />', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
        workspaceState.workspaceId = '1';
        workspaceState.multiple = false;
        workspaceState.isAll = false;
        workspaceState.activeWorkspace = workspaceState.workspaces[0];
        vi.mocked(fetchTrashedNotes).mockResolvedValue({
            type: 'success',
            trashedNotes: {
                totalCount: 1,
                notes: [trashedNote],
            },
        } as never);
        vi.mocked(fetchTrashedNote).mockResolvedValue({
            type: 'success',
            trashedNote: {
                ...trashedNote,
                contentAsMarkdown: 'Full deleted body\n\nSecond line',
            },
        } as never);
        vi.mocked(fetchBackReferences).mockResolvedValue({
            type: 'success',
            backReferences: [],
        } as never);
        vi.mocked(restoreTrashedNote).mockResolvedValue({
            type: 'success',
            restoreTrashedNote: {
                id: '7',
                title: 'Disposable note',
                updatedAt: '1774915200000',
                layout: 'wide',
                pinned: false,
                content: 'content',
            },
        } as never);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('shows the note count beside Trash and the retention information once', async () => {
        await renderPage();

        const heading = await screen.findByRole('heading', { name: 'Trash', level: 1 });
        expect(within(heading.parentElement!).getByText('1 note')).toBeVisible();
        expect(screen.getAllByText('Deleted notes stay here for 30 days before permanent removal.')).toHaveLength(1);
    });

    it('keeps the exact empty title with a zero count and one retention line', async () => {
        vi.mocked(fetchTrashedNotes).mockResolvedValue(batch(0, 0, 0));

        await renderPage();

        expect(await screen.findByRole('heading', { name: 'Trash is empty' })).toBeVisible();
        expect(screen.getByText('0 notes')).toBeVisible();
        expect(screen.getByText('Deleted notes will appear here.')).toBeVisible();
        expect(screen.getAllByText(/30 days/)).toHaveLength(1);
        expect(screen.queryByRole('button', { name: 'Load more notes' })).not.toBeInTheDocument();
    });

    it('opens the content modal from the title with the keyboard', async () => {
        const user = userEvent.setup();
        await renderPage();
        const title = await screen.findByRole('button', { name: 'Disposable note' });
        title.focus();

        await user.keyboard('{Enter}');

        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Disposable note')).toBeVisible();
        expect(await within(dialog).findByText(/Full deleted body/)).toBeVisible();
        expect(fetchTrashedNote).toHaveBeenCalledWith('7');
        await user.click(within(dialog).getByRole('button', { name: 'Close', exact: true }));
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it.each([2, 100])('opens old page=%i links from the first note without rewriting the URL', async (page) => {
        vi.mocked(fetchTrashedNotes).mockResolvedValue(batch(0, 1, 1));

        const { router } = await renderPage(`/setting/trash?page=${page}`);

        expect(await screen.findByRole('button', { name: 'Deleted note 0' })).toBeVisible();
        expect(vi.mocked(fetchTrashedNotes).mock.calls.map(([params]) => params?.offset)).toEqual([0]);
        expect(router.state.location.search.page).toBe(page);
        expect(screen.queryByText('Trash is empty')).not.toBeInTheDocument();
    });

    it('appends notes and focuses the first new title after a manual load without writing page params', async () => {
        vi.mocked(fetchTrashedNotes)
            .mockResolvedValueOnce(batch(0, 25, 27))
            .mockResolvedValueOnce(batch(25, 2, 27));
        const user = userEvent.setup();
        const { router } = await renderPage();
        await screen.findByRole('button', { name: 'Deleted note 0' });
        const originalHref = router.state.location.href;

        await user.click(screen.getByRole('button', { name: 'Load more notes' }));

        expect(await screen.findByRole('button', { name: 'Deleted note 26' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Deleted note 0' })).toBeVisible();
        await waitFor(() => expect(screen.getByRole('button', { name: 'Deleted note 25' })).toHaveFocus());
        expect(fetchTrashedNotes).toHaveBeenLastCalledWith({
            scope: { kind: 'workspace', workspaceId: '1' },
            limit: 25,
            offset: 25,
        });
        expect(screen.getByText('27 of 27 notes loaded')).toBeInTheDocument();
        expect(screen.getByText('27 notes')).toBeVisible();
        expect(router.state.location.href).toBe(originalHref);
        expect(screen.queryByRole('button', { name: 'Load more notes' })).not.toBeInTheDocument();
    });

    it('loads near the end, keeps notes after a failure, and retries the same offset', async () => {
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
        vi.mocked(fetchTrashedNotes)
            .mockResolvedValueOnce(batch(0, 25, 26))
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(batch(25, 1, 26));
        const user = userEvent.setup();
        await renderPage();
        const firstTitle = await screen.findByRole('button', { name: 'Deleted note 0' });
        firstTitle.focus();
        await waitFor(() => expect(observer.observe).toHaveBeenCalled());

        act(() => {
            onIntersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
        });

        expect(await screen.findByText('Could not load more notes.')).toBeVisible();
        expect(firstTitle).toBeVisible();
        expect(firstTitle).toHaveFocus();
        expect(fetchTrashedNotes).toHaveBeenCalledTimes(2);
        await user.click(screen.getByRole('button', { name: 'Retry loading more notes' }));

        expect(await screen.findByRole('button', { name: 'Deleted note 25' })).toBeVisible();
        expect(vi.mocked(fetchTrashedNotes).mock.calls.map(([params]) => params?.offset)).toEqual([0, 25, 25]);
        await waitFor(() => expect(screen.getByRole('button', { name: 'Deleted note 25' })).toHaveFocus());
    });

    it('deduplicates notes that shift between batches', async () => {
        vi.mocked(fetchTrashedNotes)
            .mockResolvedValueOnce(batch(0, 25, 27))
            .mockResolvedValueOnce(batch(24, 3, 27));
        const user = userEvent.setup();
        await renderPage();

        await user.click(await screen.findByRole('button', { name: 'Load more notes' }));

        expect(await screen.findByRole('button', { name: 'Deleted note 26' })).toBeVisible();
        expect(screen.getAllByRole('button', { name: 'Deleted note 24' })).toHaveLength(1);
        expect(screen.getByText('27 of 27 notes loaded')).toBeInTheDocument();
    });

    it('stops loading when a batch is empty even if the old count is larger', async () => {
        vi.mocked(fetchTrashedNotes)
            .mockResolvedValueOnce(batch(0, 25, 26))
            .mockResolvedValueOnce(batch(25, 0, 26));
        const user = userEvent.setup();
        await renderPage();

        await user.click(await screen.findByRole('button', { name: 'Load more notes' }));

        await waitFor(() =>
            expect(screen.queryByRole('button', { name: /Load more|Loading more/ })).not.toBeInTheDocument(),
        );
        expect(screen.getByRole('button', { name: 'Deleted note 0' })).toBeVisible();
        expect(fetchTrashedNotes).toHaveBeenCalledTimes(2);
    });

    it.each([
        { daysRemaining: 4, label: '4 days left', tone: 'text-fg-tertiary' },
        { daysRemaining: 3, label: '3 days left', tone: 'text-fg-error' },
        { daysRemaining: 1, label: '1 day left', tone: 'text-fg-error' },
        { daysRemaining: 0.5, label: '1 day left', tone: 'text-fg-error' },
        { daysRemaining: 0, label: '0 days left', tone: 'text-fg-error' },
        { daysRemaining: -1, label: '0 days left', tone: 'text-fg-error' },
    ])('shows $label in $tone for $daysRemaining remaining days', async ({ daysRemaining, label, tone }) => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
        const deletedAt = new Date(Date.now() - (30 - daysRemaining) * 86_400_000).toISOString();
        vi.mocked(fetchTrashedNotes).mockResolvedValue({
            type: 'success',
            trashedNotes: { totalCount: 1, notes: [{ ...trashedNote, deletedAt }] },
        });

        await renderPage();

        expect(await screen.findByText(label)).toHaveClass(tone);
        const time = screen.getByText(/^Deleted \d/);
        expect(time).toHaveAttribute('datetime', deletedAt);
    });

    it.each([
        false,
        true,
    ])('keeps workspace scope and shows workspace names only for all workspaces (%s)', async (isAll) => {
        workspaceState.multiple = true;
        workspaceState.workspaceId = '2';
        workspaceState.activeWorkspace = workspaceState.workspaces[1];
        workspaceState.isAll = isAll;
        vi.mocked(fetchTrashedNotes).mockResolvedValue({
            type: 'success',
            trashedNotes: { totalCount: 1, notes: [{ ...trashedNote, workspaceId: '2', pinned: true }] },
        } as never);

        await renderPage('/setting/trash?workspace=2');

        expect(await screen.findByRole('button', { name: 'Disposable note' })).toBeVisible();
        expect(fetchTrashedNotes).toHaveBeenCalledWith({
            scope: isAll ? { kind: 'all', listedOnly: true } : { kind: 'workspace', workspaceId: '2' },
            limit: 25,
            offset: 0,
        });
        if (isAll) expect(screen.getByText('Work')).toBeVisible();
        else expect(screen.queryByText('Work')).not.toBeInTheDocument();
        expect(screen.getByTitle('Pinned')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Workspace settings · Work' })).toHaveAttribute(
            'href',
            '/setting/workspace?workspace=2',
        );
    });

    it('keeps a Settings back link for a single workspace', async () => {
        const user = userEvent.setup();
        const { router } = await renderPage();

        await user.click(await screen.findByRole('link', { name: 'Settings' }));

        await waitFor(() => expect(router.state.location.pathname).toBe('/setting'));
    });

    it('recovers from an initial loading failure', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        vi.mocked(fetchTrashedNotes)
            .mockRejectedValueOnce(new Error('offline'))
            .mockResolvedValueOnce(batch(0, 1, 1));
        const user = userEvent.setup();
        await renderPage();
        expect(await screen.findByText('Failed to load trash')).toBeVisible();

        await user.click(screen.getByRole('button', { name: 'Try again' }));

        expect(await screen.findByRole('button', { name: 'Deleted note 0' })).toBeVisible();
        expect(screen.getByText('1 note')).toBeVisible();
    });

    it.each([
        false,
        true,
    ])('keeps the note when permanent deletion is cancelled (referenced: %s)', async (referenced) => {
        vi.mocked(fetchBackReferences).mockResolvedValue({
            type: 'success',
            backReferences: referenced ? [{ id: 'linked-note-1', title: 'Linked note' }] : [],
        } as never);
        const user = userEvent.setup();
        await renderPage();

        await user.click(await screen.findByRole('button', { name: 'Delete now' }));
        const dialog = await screen.findByRole(referenced ? 'dialog' : 'alertdialog');
        await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

        expect(purgeTrashedNote).not.toHaveBeenCalled();
        expect(screen.getByRole('button', { name: 'Disposable note' })).toBeVisible();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });

    it('does not delete a note if the reference check fails', async () => {
        vi.mocked(fetchBackReferences).mockResolvedValue({ type: 'error', errors: [{ message: 'offline' }] } as never);
        const user = userEvent.setup();
        await renderPage();

        await user.click(await screen.findByRole('button', { name: 'Delete now' }));

        expect(
            await screen.findByText('Failed to check linked notes before permanently deleting this note.'),
        ).toBeVisible();
        expect(purgeTrashedNote).not.toHaveBeenCalled();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('refreshes all loaded batches and the count after permanent deletion', async () => {
        vi.mocked(fetchTrashedNotes)
            .mockResolvedValueOnce(batch(0, 25, 26))
            .mockResolvedValueOnce(batch(25, 1, 26))
            .mockResolvedValueOnce(batch(1, 25, 25));
        vi.mocked(purgeTrashedNote).mockResolvedValue({ type: 'success', purgeTrashedNote: true });
        const user = userEvent.setup();
        await renderPage(SETTINGS_TRASH_ROUTE, true);
        await user.click(await screen.findByRole('button', { name: 'Load more notes' }));
        await screen.findByRole('button', { name: 'Deleted note 25' });
        const article = screen.getByRole('button', { name: 'Deleted note 0' }).closest('article')!;

        await user.click(within(article).getByRole('button', { name: 'Delete now' }));
        await user.click(await screen.findByRole('button', { name: 'OK' }));

        await waitFor(() => expect(screen.queryByRole('button', { name: 'Deleted note 0' })).not.toBeInTheDocument());
        expect(screen.getByRole('button', { name: 'Deleted note 25' })).toBeVisible();
        expect(screen.getByText('25 notes')).toBeVisible();
        expect(screen.getByText('25 of 25 notes loaded')).toBeInTheDocument();
        expect(vi.mocked(fetchTrashedNotes).mock.calls.map(([params]) => params?.offset)).toEqual([0, 25, 0]);
    });

    it('shows a readable preview for trashed note content', async () => {
        await renderPage();

        expect(await screen.findByText('This is a deleted body preview.')).toBeInTheDocument();
    });

    it('opens a modal with the full trashed note body', async () => {
        const user = userEvent.setup();
        await renderPage();

        await user.click(await screen.findByRole('button', { name: /view content/i }));

        await waitFor(() => {
            expect(fetchTrashedNote).toHaveBeenCalledWith('7');
        });
        expect(await screen.findByText(/Full deleted body/)).toBeInTheDocument();
        expect(screen.getByText(/Second line/)).toBeInTheDocument();
    });

    it('refreshes live note collections and trash data after restoring a note', async () => {
        const user = userEvent.setup();
        const { invalidateSpy, router } = await renderPage();

        await user.click(await screen.findByRole('button', { name: /restore/i }));

        await waitFor(() => {
            expect(restoreTrashedNote).toHaveBeenCalledWith('7', expect.anything());
            expect(invalidateSpy).toHaveBeenCalledWith({
                queryKey: queryKeys.notes.all(),
                exact: false,
            });
            expect(invalidateSpy).toHaveBeenCalledWith({
                queryKey: queryKeys.views.viewNotesAll(),
                exact: false,
            });
            expect(router.state.location.pathname).toBe('/7');
        });
    });

    it('permanently deletes a trashed note after basic confirmation when there are no back references', async () => {
        vi.mocked(purgeTrashedNote).mockResolvedValue({
            type: 'success',
            purgeTrashedNote: true,
        } as never);

        const user = userEvent.setup();
        const { invalidateSpy } = await renderPage();

        await user.click(await screen.findByRole('button', { name: /delete now/i }));
        expect(fetchBackReferences).toHaveBeenCalledWith('7');
        expect(purgeTrashedNote).not.toHaveBeenCalled();

        await user.click(screen.getByRole('button', { name: /ok/i }));

        await waitFor(() => {
            expect(vi.mocked(purgeTrashedNote).mock.calls[0]?.[0]).toBe('7');
            expect(invalidateSpy).toHaveBeenCalledWith({
                queryKey: queryKeys.notes.trashAll(),
                exact: false,
            });
        });
    });

    it('shows a permanent warning modal when the trashed note is still referenced', async () => {
        vi.mocked(fetchBackReferences).mockResolvedValue({
            type: 'success',
            backReferences: [
                {
                    id: 'linked-note-1',
                    title: 'Linked note',
                },
            ],
        } as never);
        vi.mocked(purgeTrashedNote).mockResolvedValue({
            type: 'success',
            purgeTrashedNote: true,
        } as never);

        const user = userEvent.setup();
        const { invalidateSpy } = await renderPage();

        await user.click(await screen.findByRole('button', { name: /delete now/i }));

        expect(purgeTrashedNote).not.toHaveBeenCalled();
        const dialog = await screen.findByRole('dialog');
        expect(within(dialog).getByText('Permanently delete note?')).toBeInTheDocument();
        expect(
            within(dialog).getByText(
                /If you permanently delete it, those links will stay broken\. Other notes will not be edited automatically\./i,
            ),
        ).toBeInTheDocument();
        expect(within(dialog).getByText('Linked note')).toBeInTheDocument();
        expect(within(dialog).getByRole('link', { name: /open note/i })).toBeInTheDocument();

        await user.click(within(dialog).getByRole('button', { name: /delete now/i }));

        await waitFor(() => {
            expect(vi.mocked(purgeTrashedNote).mock.calls[0]?.[0]).toBe('7');
            expect(invalidateSpy).toHaveBeenCalledWith({
                queryKey: queryKeys.notes.trashAll(),
                exact: false,
            });
        });
    });
});
