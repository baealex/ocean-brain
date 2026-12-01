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
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fetchTags } from '~/apis/tag.api';
import {
    stripDefaultPagination,
    stripDefaultTagPagination,
    validatePaginationSearch,
    validateTagSearch,
} from '~/modules/route-search';
import { TAG_NOTES_ROUTE, TAG_ROUTE } from '~/modules/url';
import { validateWorkspaceSearch } from '~/modules/workspace-scope';
import { createTestQueryClient } from '~/test/test-utils';
import Tag from './Tag';

const workspaceState = vi.hoisted(() => ({
    workspaceId: '2',
    isAll: false,
    scopeSearch: { workspace: '2' } as { workspace?: string },
}));

vi.mock('~/apis/tag.api', () => ({ fetchTags: vi.fn() }));
vi.mock('~/store/workspace', () => ({ useWorkspace: () => workspaceState }));

const tag = (id: string, name: string, referenceCount = 1) => ({ id, name, referenceCount });
const response = (tags = [tag('5', '@research', 8)], totalCount = tags.length) => ({
    type: 'success' as const,
    allTags: { tags, totalCount },
});

const renderPage = async (url = '/tag?workspace=2') => {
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
        component: Tag,
        validateSearch: validateTagSearch,
        search: { middlewares: [stripDefaultTagPagination] },
    });
    const tagNotesRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: TAG_NOTES_ROUTE,
        component: () => <p>Tagged notes destination</p>,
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

describe('<Tag />', () => {
    beforeEach(() => {
        workspaceState.workspaceId = '2';
        workspaceState.isAll = false;
        workspaceState.scopeSearch = { workspace: '2' };
        vi.mocked(fetchTags).mockReset().mockResolvedValue(response());
        vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('shows the tag count and note counts, with scoped links that omit legacy pagination', async () => {
        vi.mocked(fetchTags).mockResolvedValue(response([tag('5', '@research', 8), tag('6', '@guide')]));
        await renderPage();

        expect(await screen.findByText('2 tags')).toBeInTheDocument();
        expect(screen.getByRole('heading', { level: 1, name: 'Tags' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: '@research 8 notes' })).toHaveAttribute('href', '/tag/5?workspace=2');
        expect(screen.getByRole('link', { name: '@guide 1 note' })).toBeInTheDocument();
        expect(screen.queryByText('Per page')).not.toBeInTheDocument();
        expect(fetchTags).toHaveBeenCalledWith(
            expect.objectContaining({ scope: { kind: 'workspace', workspaceId: '2' } }),
        );
    });

    it('reads a legacy limit, starts from the first tag, and appends results without rewriting the URL', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchTags)
            .mockResolvedValueOnce(response([tag('5', '@research'), tag('6', '@guide')], 3))
            .mockResolvedValueOnce(response([tag('6', '@guide'), tag('7', '@work')], 3));
        const { router } = await renderPage('/tag?workspace=2&page=2&limit=50');
        await screen.findByRole('list', { name: 'Tag results' });
        const initialSearchStr = router.state.location.searchStr;
        await user.click(await screen.findByRole('button', { name: 'Load more tags' }));

        expect(await screen.findByRole('link', { name: '@work 1 note' })).toBeInTheDocument();
        expect(screen.getAllByRole('link', { name: '@guide 1 note' })).toHaveLength(1);
        expect(fetchTags).toHaveBeenNthCalledWith(1, expect.objectContaining({ limit: 50, offset: 0 }));
        expect(fetchTags).toHaveBeenNthCalledWith(2, expect.objectContaining({ limit: 50, offset: 2 }));
        expect(router.state.location.searchStr).toBe(initialSearchStr);
        expect(screen.queryByRole('button', { name: 'Load more tags' })).not.toBeInTheDocument();
    });

    it('moves focus to the first newly loaded tag after Load more tags is pressed', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchTags)
            .mockResolvedValueOnce(response([tag('5', '@research'), tag('6', '@guide')], 3))
            .mockResolvedValueOnce(response([tag('7', '@work')], 3));
        await renderPage();

        await user.click(await screen.findByRole('button', { name: 'Load more tags' }));

        await waitFor(() => expect(screen.getByRole('link', { name: '@work 1 note' })).toHaveFocus());
    });

    it('loads more tags when the sentinel becomes visible in the main scroll container', async () => {
        let onIntersect: IntersectionObserverCallback | undefined;
        const observe = vi.fn();
        const disconnect = vi.fn();
        const observerOptions: IntersectionObserverInit[] = [];
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit) {
                    onIntersect = callback;
                    observerOptions.push(options);
                }
                observe = observe;
                disconnect = disconnect;
            },
        );
        vi.mocked(fetchTags)
            .mockResolvedValueOnce(response([tag('5', '@research')], 2))
            .mockResolvedValueOnce(response([tag('6', '@guide')], 2));
        await renderPage();
        await screen.findByRole('link', { name: '@research 1 note' });
        await waitFor(() => expect(observe).toHaveBeenCalled());

        await act(async () => {
            onIntersect?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver);
        });

        expect(await screen.findByRole('link', { name: '@guide 1 note' })).toBeInTheDocument();
        expect(observerOptions.at(-1)?.root).toBe(screen.getByRole('main'));
        expect(disconnect).toHaveBeenCalled();
    });

    it('keeps loaded tags visible after a later-page error and allows retrying that offset', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchTags)
            .mockResolvedValueOnce(response([tag('5', '@research')], 2))
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValueOnce(response([tag('6', '@guide')], 2));
        await renderPage();
        await user.click(await screen.findByRole('button', { name: 'Load more tags' }));

        expect(await screen.findByText('Could not load more tags.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: '@research 1 note' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Retry loading more tags' }));

        expect(await screen.findByRole('link', { name: '@guide 1 note' })).toBeInTheDocument();
        expect(fetchTags).toHaveBeenNthCalledWith(3, expect.objectContaining({ offset: 1 }));
    });

    it('debounces and trims searches while preserving sort and workspace and dropping legacy pagination', async () => {
        await renderPage('/tag?workspace=2&page=2&limit=50&sortBy=name&sortOrder=asc');
        const input = await screen.findByRole('searchbox', { name: 'Search tags' });
        vi.useFakeTimers();
        vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

        await user.type(input, '  ocean  ');
        await act(async () => {
            await vi.advanceTimersByTimeAsync(349);
        });
        expect(fetchTags).toHaveBeenCalledTimes(1);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(1);
        });
        vi.useRealTimers();

        await waitFor(() =>
            expect(fetchTags).toHaveBeenLastCalledWith({
                scope: { kind: 'workspace', workspaceId: '2' },
                query: 'ocean',
                sortBy: 'name',
                sortOrder: 'asc',
                limit: 100,
                offset: 0,
            }),
        );
        expect(input).toHaveValue('ocean');
    });

    it('waits for text composition before searching', async () => {
        await renderPage();
        const input = await screen.findByRole('searchbox', { name: 'Search tags' });
        vi.useFakeTimers();
        vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

        fireEvent.compositionStart(input);
        await user.type(input, 'ocean');
        await act(async () => {
            await vi.advanceTimersByTimeAsync(500);
        });
        expect(fetchTags).toHaveBeenCalledTimes(1);
        fireEvent.compositionEnd(input);
        await act(async () => {
            await vi.advanceTimersByTimeAsync(350);
        });
        vi.useRealTimers();

        await waitFor(() => expect(fetchTags).toHaveBeenLastCalledWith(expect.objectContaining({ query: 'ocean' })));
    });

    it('cancels a pending search when the clear button is pressed', async () => {
        const { router } = await renderPage();
        const input = await screen.findByRole('searchbox', { name: 'Search tags' });
        vi.useFakeTimers();
        vi.stubGlobal('jest', { advanceTimersByTime: vi.advanceTimersByTime });
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });

        await user.type(input, 'discard');
        await user.click(screen.getByRole('button', { name: 'Clear tag search' }));
        await act(async () => {
            await vi.advanceTimersByTimeAsync(500);
        });
        vi.useRealTimers();

        expect(input).toHaveValue('');
        expect(router.state.location.search).toMatchObject({ query: '' });
        expect(fetchTags).not.toHaveBeenCalledWith(expect.objectContaining({ query: 'discard' }));
    });

    it('updates usage and name ordering through the Sort popover and keeps query and scope', async () => {
        const user = userEvent.setup();
        const { router } = await renderPage('/tag?workspace=2&query=research&page=2&limit=50');
        await screen.findByRole('list', { name: 'Tag results' });

        await user.click(screen.getByRole('button', { name: 'Sort' }));
        const popover = await screen.findByRole('dialog', { name: 'Sort tags' });
        expect(within(popover).getByRole('group', { name: 'Sort field' })).toBeInTheDocument();
        expect(within(popover).getByRole('group', { name: 'Sort order' })).toBeInTheDocument();
        await user.click(within(popover).getByRole('radio', { name: 'Least used' }));
        await waitFor(() =>
            expect(fetchTags).toHaveBeenLastCalledWith(
                expect.objectContaining({ sortBy: 'referenceCount', sortOrder: 'asc', offset: 0 }),
            ),
        );
        await user.click(within(popover).getByRole('radio', { name: 'Name', exact: true }));
        await user.click(within(popover).getByRole('radio', { name: 'Z to A' }));

        await waitFor(() =>
            expect(fetchTags).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    query: 'research',
                    sortBy: 'name',
                    sortOrder: 'desc',
                    scope: { kind: 'workspace', workspaceId: '2' },
                }),
            ),
        );
        const search = new URLSearchParams(router.state.location.searchStr);
        expect(search.get('query')).toBe('research');
        expect(search.get('workspace')).toBe('2');
        expect(search.has('page')).toBe(false);
        expect(search.has('limit')).toBe(false);
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Sort' })).toHaveFocus();
    });

    it('clears an unmatched search and restores the scoped catalog', async () => {
        const user = userEvent.setup();
        vi.mocked(fetchTags).mockImplementation(async (params) => (params?.query ? response([]) : response()));
        const { router } = await renderPage('/tag?workspace=2&query=missing');
        expect(await screen.findByRole('heading', { name: 'No tags match' })).toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Clear search', exact: true }));

        expect(await screen.findByRole('link', { name: '@research 8 notes' })).toBeInTheDocument();
        expect(screen.getByRole('searchbox', { name: 'Search tags' })).toHaveValue('');
        expect(router.state.location.search.query).toBe('');
        expect(new URLSearchParams(router.state.location.searchStr).get('workspace')).toBe('2');
    });

    it('shows an empty catalog in All workspaces scope', async () => {
        workspaceState.isAll = true;
        workspaceState.scopeSearch = {};
        vi.mocked(fetchTags).mockResolvedValue(response([]));
        await renderPage('/tag');

        expect(await screen.findByRole('heading', { name: 'No tags yet' })).toBeInTheDocument();
        expect(screen.getByText('0 tags')).toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Clear search', exact: true })).not.toBeInTheDocument();
        expect(fetchTags).toHaveBeenCalledWith(expect.objectContaining({ scope: { kind: 'all', listedOnly: true } }));
    });
});
