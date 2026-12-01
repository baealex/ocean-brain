import { QueryClientProvider } from '@tanstack/react-query';
import {
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
    defaultStringifySearch,
    Outlet,
    RouterProvider,
    useSearch,
} from '@tanstack/react-router';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { deleteNote, fetchBackReferences, fetchTagNotes, pinNote } from '~/apis/note.api';
import type { Note } from '~/models/note.model';
import { queryKeys } from '~/modules/query-key-factory';
import {
    stripDefaultPagination,
    stripDefaultTagPagination,
    validatePaginationSearch,
    validateTagSearch,
} from '~/modules/route-search';
import { TAG_NOTES_ROUTE, TAG_ROUTE } from '~/modules/url';
import { validateWorkspaceSearch } from '~/modules/workspace-scope';
import { createTestQueryClient } from '~/test/test-utils';
import TagNotes from './TagNotes';

const workspaceState = vi.hoisted(() => ({
    workspaceId: '1',
    multiple: false,
    isAll: false,
    scopeSearch: {} as { workspace?: string },
    workspaces: [
        { id: '1', name: 'Notes' },
        { id: '2', name: 'Work' },
    ],
}));
const confirm = vi.hoisted(() => vi.fn());
const toast = vi.hoisted(() => vi.fn());

vi.mock('~/apis/note.api', () => ({
    fetchTagNotes: vi.fn(),
    pinNote: vi.fn(),
    deleteNote: vi.fn(),
    fetchBackReferences: vi.fn(),
}));
vi.mock('~/store/workspace', () => ({ useWorkspace: () => workspaceState }));
vi.mock('~/components/ui', async (importOriginal) => ({
    ...(await importOriginal<typeof import('~/components/ui')>()),
    useConfirm: () => confirm,
    useToast: () => toast,
}));

const note = (id: string, title: string, overrides: Partial<Note> = {}): Note => ({
    id,
    title,
    content: '',
    pinned: false,
    order: 0,
    layout: 'narrow',
    workspaceId: '1',
    tags: [{ id: '5', name: '@research' }],
    createdAt: '1796065200000',
    updatedAt: '1796065200000',
    ...overrides,
});
const response = (notes: Note[] = [], totalCount = notes.length) => ({
    type: 'success' as const,
    tagNotes: { notes, totalCount },
});
const TagCatalogPage = () => {
    const search = useSearch({ strict: false }) as { workspace?: unknown };
    return <p>Tag catalog in workspace {String(search.workspace ?? 'default')}</p>;
};

const renderPage = async (url = '/tag/5?page=1') => {
    const rootRoute = createRootRoute({
        component: () => (
            <main>
                <Outlet />
            </main>
        ),
        validateSearch: validateWorkspaceSearch,
    });
    const tagRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: TAG_ROUTE,
        component: TagCatalogPage,
        validateSearch: validateTagSearch,
        search: { middlewares: [stripDefaultTagPagination] },
    });
    const tagNotesRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: TAG_NOTES_ROUTE,
        component: TagNotes,
        validateSearch: validatePaginationSearch,
        search: { middlewares: [stripDefaultPagination] },
    });
    const router = createRouter({
        routeTree: rootRoute.addChildren([tagRoute, tagNotesRoute]),
        stringifySearch: (search) =>
            defaultStringifySearch({
                ...search,
                ...(typeof search.workspace === 'string' ? { workspace: Number(search.workspace) } : {}),
            }),
        history: createMemoryHistory({ initialEntries: [url] }),
    });
    const queryClient = createTestQueryClient();

    render(
        <QueryClientProvider client={queryClient}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    );
    await act(async () => {
        await router.load();
    });
    return { router, queryClient };
};

describe('<TagNotes />', () => {
    beforeEach(() => {
        workspaceState.workspaceId = '1';
        workspaceState.multiple = false;
        workspaceState.isAll = false;
        workspaceState.scopeSearch = {};
        vi.mocked(fetchTagNotes).mockReset().mockResolvedValue(response());
        confirm.mockResolvedValue(true);
        vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.unstubAllGlobals();
    });

    it('links back to the tag catalog without writing pagination', async () => {
        await renderPage();

        const backLink = await screen.findByRole('link', { name: 'Tags' });
        expect(new URL(backLink.getAttribute('href') ?? '', window.location.origin).pathname).toBe(TAG_ROUTE);
        expect(backLink).toHaveAttribute('href', TAG_ROUTE);
    });

    it('keeps the current workspace on the way back to the tag catalog', async () => {
        const user = userEvent.setup();
        workspaceState.workspaceId = '2';
        workspaceState.multiple = true;
        workspaceState.scopeSearch = { workspace: '2' };
        await renderPage('/tag/5?workspace=2&page=3');

        await user.click(await screen.findByRole('link', { name: 'Tags' }));

        expect(await screen.findByText('Tag catalog in workspace 2')).toBeInTheDocument();
    });

    it('shows the tag name, note count and shared note cards with workspace labels in All workspaces', async () => {
        workspaceState.isAll = true;
        workspaceState.multiple = true;
        vi.mocked(fetchTagNotes).mockResolvedValue(
            response([
                note('11', 'Research plan', { contentPreview: 'Compare recall approaches.' }),
                note('12', 'Research decision', { workspaceId: '2', pinned: true }),
            ]),
        );
        await renderPage();

        expect(await screen.findByRole('heading', { level: 1, name: '@research' })).toBeInTheDocument();
        expect(screen.getByText('2 notes')).toBeInTheDocument();
        const results = screen.getByRole('region', { name: 'Note results' });
        expect(within(results).getAllByRole('article')).toHaveLength(2);
        expect(within(results).getByRole('link', { name: 'Research plan' })).toHaveAttribute('href', '/11');
        expect(within(results).getByText('Compare recall approaches.')).toBeInTheDocument();
        expect(within(results).getByText('Notes')).toBeInTheDocument();
        expect(within(results).getByText('Work')).toBeInTheDocument();
        expect(within(results).getByRole('heading', { name: /Pinned note:\s*Research decision/ })).toBeInTheDocument();
        expect(fetchTagNotes).toHaveBeenCalledWith(
            expect.objectContaining({ scope: { kind: 'all', listedOnly: true } }),
        );
    });

    it('omits workspace labels in a single workspace and keeps the scoped query', async () => {
        workspaceState.workspaceId = '2';
        workspaceState.scopeSearch = { workspace: '2' };
        vi.mocked(fetchTagNotes).mockResolvedValue(response([note('11', 'Work note', { workspaceId: '2' })]));
        await renderPage('/tag/5?workspace=2');

        expect(await screen.findByRole('link', { name: 'Work note' })).toBeInTheDocument();
        expect(
            within(screen.getByRole('region', { name: 'Note results' })).queryByText('Work'),
        ).not.toBeInTheDocument();
        expect(screen.getByText('1 note')).toBeInTheDocument();
        expect(fetchTagNotes).toHaveBeenCalledWith({
            scope: { kind: 'workspace', workspaceId: '2' },
            query: '5',
            limit: 25,
            offset: 0,
        });
    });

    it('opens an old page link from the first note and appends unique notes without navigating', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchTagNotes)
            .mockResolvedValueOnce(response([note('11', 'First note'), note('12', 'Second note')], 3))
            .mockResolvedValueOnce(response([note('12', 'Second note'), note('13', 'Third note')], 3));
        const { router } = await renderPage('/tag/5?page=2');
        await user.click(await screen.findByRole('button', { name: 'Load more notes' }));

        expect(await screen.findByRole('link', { name: 'Third note' })).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: 'Second note' })).toHaveLength(1);
        expect(fetchTagNotes).toHaveBeenNthCalledWith(1, expect.objectContaining({ offset: 0, limit: 25 }));
        expect(fetchTagNotes).toHaveBeenNthCalledWith(2, expect.objectContaining({ offset: 2, limit: 25 }));
        expect(router.state.location.searchStr).toBe('?page=2');
        expect(screen.queryByRole('button', { name: 'Load more notes' })).not.toBeInTheDocument();
    });

    it('keeps notes visible and retries after a later page fails', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchTagNotes)
            .mockResolvedValueOnce(response([note('11', 'First note')], 2))
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValueOnce(response([note('12', 'Second note')], 2));
        await renderPage();
        await user.click(await screen.findByRole('button', { name: 'Load more notes' }));

        expect(await screen.findByText('Could not load more notes.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'First note' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Retry loading more notes' }));

        expect(await screen.findByRole('link', { name: 'Second note' })).toBeInTheDocument();
    });

    it('refetches the infinite list and invalidates the existing note caches after pinning', async () => {
        const user = userEvent.setup();
        let pinned = false;
        vi.mocked(fetchTagNotes).mockImplementation(async () => response([note('11', 'Pin this note', { pinned })]));
        vi.mocked(pinNote).mockImplementation(async () => {
            pinned = true;
            return { type: 'success', pinNote: true };
        });
        const { queryClient } = await renderPage();
        queryClient.setQueryData(queryKeys.notes.list(), { notes: [], totalCount: 0 });
        queryClient.setQueryData(queryKeys.notes.pinned(), []);
        queryClient.setQueryData(queryKeys.notes.tagList(), { notes: [], totalCount: 0 });
        await user.click(await screen.findByRole('button', { name: 'Note actions' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Pin', exact: true }));

        expect(await screen.findByRole('heading', { name: /Pinned note:\s*Pin this note/ })).toBeInTheDocument();
        expect(pinNote).toHaveBeenCalledWith('11', true);
        expect(queryClient.getQueryState(queryKeys.notes.list())?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(queryKeys.notes.pinned())?.isInvalidated).toBe(true);
        expect(queryClient.getQueryState(queryKeys.notes.tagList())?.isInvalidated).toBe(true);
    });

    it('removes a deleted note from the infinite results and invalidates the tag catalog', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchTagNotes)
            .mockResolvedValueOnce(response([note('11', 'Delete this note')]))
            .mockResolvedValue(response());
        vi.mocked(fetchBackReferences).mockResolvedValue({ type: 'success', backReferences: [] });
        vi.mocked(deleteNote).mockResolvedValue({ type: 'success', deleteNote: true });
        const { queryClient } = await renderPage();
        queryClient.setQueryData(queryKeys.tags.list(), { tags: [], totalCount: 0 });
        await user.click(await screen.findByRole('button', { name: 'Note actions' }));
        await user.click(await screen.findByRole('menuitem', { name: 'Delete', exact: true }));

        expect(await screen.findByRole('heading', { name: 'No tagged notes yet' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 1, name: '@research' })).toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Delete this note' })).not.toBeInTheDocument();
        expect(deleteNote).toHaveBeenCalledWith('11');
        expect(confirm).toHaveBeenCalledWith('Move this note to trash?');
        expect(queryClient.getQueryState(queryKeys.tags.list())?.isInvalidated).toBe(true);
    });

    it('keeps the visible note anchored when the grid width changes', async () => {
        let onResize: ResizeObserverCallback | undefined;
        vi.stubGlobal(
            'ResizeObserver',
            class {
                constructor(callback: ResizeObserverCallback) {
                    onResize = callback;
                }
                observe = vi.fn();
                disconnect = vi.fn();
            },
        );
        vi.mocked(fetchTagNotes).mockResolvedValue(response([note('11', 'First note'), note('12', 'Visible note')]));
        await renderPage();
        const grid = await screen.findByRole('region', { name: 'Note results' });
        const main = screen.getByRole('main');
        const cards = within(grid).getAllByRole('article');
        let width = 800;
        let visibleTop = 100;
        const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;
        vi.spyOn(grid, 'clientWidth', 'get').mockImplementation(() => width);
        vi.spyOn(main, 'getBoundingClientRect').mockReturnValue(rect(0, 600));
        vi.spyOn(main.firstElementChild as Element, 'getBoundingClientRect').mockReturnValue(rect(0, 0));
        vi.spyOn(grid, 'getBoundingClientRect').mockReturnValue(rect(-100, 500));
        vi.spyOn(cards[0], 'getBoundingClientRect').mockReturnValue(rect(-100, 0));
        vi.spyOn(cards[1], 'getBoundingClientRect').mockImplementation(() => rect(visibleTop, visibleTop + 100));
        act(() => {
            onResize?.([], {} as ResizeObserver);
        });
        fireEvent.scroll(main);

        width = 400;
        visibleTop = 260;
        act(() => {
            onResize?.([], {} as ResizeObserver);
        });

        expect(main.scrollTop).toBe(160);
    });

    it('shows the empty state and zero count when no notes are tagged', async () => {
        await renderPage();

        expect(await screen.findByRole('heading', { name: 'No tagged notes yet' })).toBeInTheDocument();
        expect(screen.getByText('Notes tagged with this label will appear here')).toBeInTheDocument();
        expect(screen.getByText('0 notes')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Load more notes' })).not.toBeInTheDocument();
    });
});
