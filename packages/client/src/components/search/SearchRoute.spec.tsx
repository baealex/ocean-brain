import { QueryClientProvider } from '@tanstack/react-query';
import {
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
    Outlet,
    RouterProvider,
} from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { fetchSearchNotes } from '~/apis/search.api';
import { validateSearchPageSearch } from '~/modules/route-search';
import Search from '~/pages/Search';
import { createTestQueryClient } from '~/test/test-utils';

vi.mock('~/apis/search.api', () => ({ fetchSearchNotes: vi.fn(), fetchSearchRelatedNotes: vi.fn() }));
vi.mock('~/hooks/useSemanticSearchCapability', () => ({
    default: () => ({
        isLoading: false,
        isError: false,
        isSemanticSearchEnabled: true,
        isSemanticSearchAvailable: true,
    }),
}));

it('opens old page links from the first result and keeps only query and mode in URLs after edits and method changes', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.mocked(fetchSearchNotes).mockResolvedValue({
        type: 'success',
        searchNotes: {
            notes: [],
            matches: [],
            totalCount: 0,
            semanticAvailable: true,
            semanticUsed: false,
            semanticError: null,
        },
    });
    const root = createRootRoute({ component: Outlet });
    const search = createRoute({
        getParentRoute: () => root,
        path: '/search',
        validateSearch: validateSearchPageSearch,
        component: Search,
    });
    const router = createRouter({
        routeTree: root.addChildren([search]),
        history: createMemoryHistory({ initialEntries: ['/search?query=legacy&mode=hybrid&page=3'] }),
    });
    render(
        <QueryClientProvider client={createTestQueryClient()}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    );
    const input = await screen.findByRole('searchbox', { name: 'Search notes' });
    await screen.findByText('0 results');
    expect(fetchSearchNotes).toHaveBeenCalledWith(expect.objectContaining({ query: 'legacy', offset: 0 }));

    await user.clear(input);
    await user.type(input, 'new memory');

    await waitFor(() => expect(router.state.location.search).toEqual({ query: 'new memory', mode: 'hybrid' }));
    expect(router.state.location.searchStr).not.toContain('page');
    await waitFor(() =>
        expect(fetchSearchNotes).toHaveBeenLastCalledWith(expect.objectContaining({ query: 'new memory', offset: 0 })),
    );
    await user.click(screen.getByRole('radio', { name: 'Meaning' }));
    await waitFor(() => expect(router.state.location.search).toEqual({ query: 'new memory', mode: 'semantic' }));
    expect(router.state.location.searchStr).not.toContain('page');
    await waitFor(() =>
        expect(fetchSearchNotes).toHaveBeenLastCalledWith(
            expect.objectContaining({ query: 'new memory', mode: 'semantic', offset: 0 }),
        ),
    );
});
