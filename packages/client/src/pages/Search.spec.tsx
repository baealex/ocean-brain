import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import * as searchApi from '~/apis/search.api';
import { fetchSearchAdminStatus } from '~/apis/search-admin.api';
import { SETTINGS_SEARCH_ROUTE } from '~/modules/url';
import * as workspaceStore from '~/store/workspace';
import { createTestQueryClient } from '~/test/test-utils';
import Search from './Search';

const routeState = vi.hoisted(() => ({
    navigate: vi.fn(),
    search: {
        page: 1,
        query: 'fortune teller death',
        mode: 'hybrid' as const,
    },
}));

const router = {
    buildLocation: ({ search }: { search: unknown }) => ({ search }),
    commitLocation: routeState.navigate,
};

vi.mock('@tanstack/react-router', () => ({
    getRouteApi: () => ({
        useSearch: () => routeState.search,
    }),
    useRouter: () => router,
    Link: ({ children, params, to }: { children: React.ReactNode; params?: { id?: string }; to?: string }) => (
        <a href={params?.id ? `/${params.id}` : (to ?? '/')}>{children}</a>
    ),
}));

vi.mock('~/apis/search.api', () => ({
    fetchSearchNotes: vi.fn(),
    fetchSearchRelatedNotes: vi.fn(),
}));
vi.mock('~/apis/search-admin.api', () => ({
    fetchSearchAdminStatus: vi.fn(),
}));

beforeAll(() => {
    Object.defineProperties(HTMLElement.prototype, {
        hasPointerCapture: { configurable: true, value: () => false },
        setPointerCapture: { configurable: true, value: () => undefined },
        releasePointerCapture: { configurable: true, value: () => undefined },
        scrollIntoView: { configurable: true, value: () => undefined },
    });
});

const createStatus = (enabled: boolean, available = enabled) => ({
    config: {
        enabled,
        baseUrl: enabled ? 'http://127.0.0.1:1234/v1' : '',
        model: enabled ? 'text-embedding-qwen' : '',
        queryTemplate: '{query}',
        documentTemplate: 'Title: {title}\nContent: {content}',
        inputSuffix: '',
    },
    connectionValidated: enabled,
    apiKeyConfigured: false,
    phase: enabled ? (available ? ('ready' as const) : ('needs-index' as const)) : ('disabled' as const),
    available,
    needsReindex: false,
    noteCount: enabled ? 1 : 0,
    chunkCount: enabled ? 1 : 0,
    indexedAt: enabled ? '2026-01-01T00:00:00.000Z' : null,
    dimensions: enabled ? 1024 : null,
    pendingNoteCount: 0,
    lastSyncedAt: enabled ? '2026-01-01T00:00:00.000Z' : null,
    syncError: null,
    progress: null,
    error: null,
});

const renderPage = () => {
    return render(
        <QueryClientProvider client={createTestQueryClient()}>
            <main>
                <Search />
            </main>
        </QueryClientProvider>,
    );
};

const createBatch = (offset: number, count: number, totalCount: number) => ({
    type: 'success' as const,
    searchNotes: {
        totalCount,
        semanticAvailable: true,
        semanticUsed: false,
        semanticError: null,
        matches: [],
        notes: Array.from({ length: count }, (_, index) => ({
            id: String(offset + index + 1),
            title: `Result ${offset + index + 1}`,
            content: '[]',
            pinned: false,
            tags: [],
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
        })),
    },
});

describe('<Search />', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        vi.mocked(searchApi.fetchSearchNotes).mockReset();
        vi.mocked(searchApi.fetchSearchRelatedNotes).mockReset();
        routeState.search = {
            page: 1,
            query: 'fortune teller death',
            mode: 'hybrid',
        };
        vi.mocked(fetchSearchAdminStatus).mockResolvedValue(createStatus(true));
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('shows a meaning-only result even when the literal query is absent', async () => {
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            type: 'success',
            searchNotes: {
                totalCount: 1,
                semanticAvailable: true,
                semanticUsed: true,
                semanticError: null,
                matches: [{ noteId: '17', lexical: false, semantic: true }],
                notes: [
                    {
                        id: '17',
                        title: 'The ominous story I heard that day',
                        content: JSON.stringify([
                            {
                                type: 'paragraph',
                                content: [{ type: 'text', text: 'I wandered around the arcade late at night.' }],
                            },
                            {
                                type: 'paragraph',
                                content: [
                                    {
                                        type: 'text',
                                        text: 'A fortune teller warned me about death within six years.',
                                    },
                                ],
                            },
                        ]),
                        pinned: false,
                        tags: [],
                        createdAt: '2026-01-01T00:00:00.000Z',
                        updatedAt: '2026-01-01T00:00:00.000Z',
                    },
                ],
            },
        });

        renderPage();

        expect(await screen.findByText('Meaning match')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'The ominous story I heard that day' })).toHaveAttribute('href', '/17');
        expect(screen.getByText(/death within six years/)).toBeInTheDocument();
        expect(screen.queryByText(/wandered around the arcade/)).not.toBeInTheDocument();
        expect(searchApi.fetchSearchNotes).toHaveBeenCalledWith({
            scope: { kind: 'workspace', workspaceId: '1' },
            query: 'fortune teller death',
            limit: 10,
            offset: 0,
            mode: 'hybrid',
        });
    });

    it('shows the note title once when the note body opens with the same heading', async () => {
        routeState.search = { page: 1, query: 'kickoff', mode: 'hybrid' };
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            type: 'success',
            searchNotes: {
                totalCount: 1,
                semanticAvailable: true,
                semanticUsed: false,
                semanticError: null,
                matches: [{ noteId: '21', lexical: true, semantic: false }],
                notes: [
                    {
                        id: '21',
                        title: 'Project kickoff',
                        content: JSON.stringify([
                            {
                                type: 'heading',
                                props: { level: 1 },
                                content: [{ type: 'text', text: 'Project kickoff' }],
                            },
                            {
                                type: 'paragraph',
                                content: [{ type: 'text', text: 'Agree on the scope before the first sprint.' }],
                            },
                        ]),
                        pinned: false,
                        tags: [],
                        createdAt: '2026-01-01T00:00:00.000Z',
                        updatedAt: '2026-01-01T00:00:00.000Z',
                    },
                ],
            },
        });

        renderPage();

        const result = await screen.findByRole('article');
        expect(result.textContent?.split('Project kickoff')).toHaveLength(2);
        expect(screen.getByText(/Agree on the scope/)).toBeInTheDocument();
    });

    it('loads related notes only when a result asks to explore them', async () => {
        const user = userEvent.setup();
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            type: 'success',
            searchNotes: {
                totalCount: 1,
                semanticAvailable: true,
                semanticUsed: false,
                semanticError: null,
                matches: [{ noteId: '17', lexical: true, semantic: false }],
                notes: [
                    {
                        id: '17',
                        title: 'Current project note',
                        content: '[]',
                        pinned: false,
                        tags: [],
                        createdAt: '2026-01-01T00:00:00.000Z',
                        updatedAt: '2026-01-01T00:00:00.000Z',
                    },
                ],
            },
        });
        vi.mocked(searchApi.fetchSearchRelatedNotes).mockResolvedValue({
            type: 'success',
            searchRelatedNotes: [
                {
                    id: '42',
                    title: 'Older project decision',
                    reasons: ['Backlink to this note', 'Shares @project'],
                },
            ],
        });

        renderPage();

        expect(searchApi.fetchSearchRelatedNotes).not.toHaveBeenCalled();
        const disclosure = await screen.findByRole('button', { name: 'Related notes' });
        disclosure.focus();
        await user.keyboard('{Enter}');

        expect(await screen.findByRole('link', { name: /Older project decision/ })).toHaveAttribute('href', '/42');
        expect(screen.getByText(/Backlink to this note/)).toBeInTheDocument();
        expect(screen.getByText(/Shares @project/)).toBeInTheDocument();
        expect(searchApi.fetchSearchRelatedNotes).toHaveBeenCalledWith('17', 5, {
            kind: 'workspace',
            workspaceId: '1',
        });
    });

    it('makes a semantic API failure visible while keeping keyword results', async () => {
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            type: 'success',
            searchNotes: {
                totalCount: 0,
                notes: [],
                matches: [],
                semanticAvailable: true,
                semanticUsed: false,
                semanticError: 'Embedding API timed out.',
            },
        });

        renderPage();

        expect(await screen.findByText(/results use keyword search only/i)).toBeInTheDocument();
    });

    it('puts the selected search method in the route', async () => {
        const user = userEvent.setup();
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            type: 'success',
            searchNotes: {
                totalCount: 0,
                notes: [],
                matches: [],
                semanticAvailable: true,
                semanticUsed: true,
                semanticError: null,
            },
        });

        renderPage();
        await user.click(await screen.findByRole('radio', { name: 'Keyword' }));

        expect(routeState.navigate).toHaveBeenCalledWith({
            search: {
                query: 'fortune teller death',
                mode: 'lexical',
            },
        });
    });

    it('keeps the common search page lexical when embedding is not configured', async () => {
        vi.mocked(fetchSearchAdminStatus).mockResolvedValue(createStatus(false));
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            type: 'success',
            searchNotes: {
                totalCount: 0,
                notes: [],
                matches: [],
                semanticAvailable: false,
                semanticUsed: false,
                semanticError: null,
            },
        });

        renderPage();

        await waitFor(() => {
            expect(searchApi.fetchSearchNotes).toHaveBeenCalledWith({
                scope: { kind: 'workspace', workspaceId: '1' },
                query: 'fortune teller death',
                limit: 10,
                offset: 0,
                mode: 'lexical',
            });
        });
        expect(screen.getByRole('searchbox', { name: 'Search notes' })).toHaveAttribute(
            'placeholder',
            'Search notes by keyword',
        );
        expect(screen.queryByRole('radiogroup', { name: 'Search mode' })).not.toBeInTheDocument();
    });

    it('keeps the common search page lexical while the semantic index is unavailable', async () => {
        vi.mocked(fetchSearchAdminStatus).mockResolvedValue(createStatus(true, false));
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            type: 'success',
            searchNotes: {
                totalCount: 0,
                notes: [],
                matches: [],
                semanticAvailable: false,
                semanticUsed: false,
                semanticError: null,
            },
        });

        renderPage();

        await waitFor(() => {
            expect(searchApi.fetchSearchNotes).toHaveBeenCalledWith({
                scope: { kind: 'workspace', workspaceId: '1' },
                query: 'fortune teller death',
                limit: 10,
                offset: 0,
                mode: 'lexical',
            });
        });
        expect(screen.getByRole('searchbox', { name: 'Search notes' })).toHaveAttribute(
            'placeholder',
            'Search notes by keyword',
        );
        expect(screen.queryByRole('radiogroup', { name: 'Search mode' })).not.toBeInTheDocument();
    });

    it('shows a short empty state and an inline availability link without fetching results', async () => {
        vi.mocked(fetchSearchAdminStatus).mockResolvedValue(createStatus(false));
        routeState.search = {
            page: 1,
            query: '',
            mode: 'hybrid',
        };

        renderPage();

        expect(await screen.findByText('Start with anything you remember')).toBeInTheDocument();
        expect(await screen.findByRole('link', { name: 'Enable meaning search' })).toHaveAttribute(
            'href',
            SETTINGS_SEARCH_ROUTE,
        );
        expect(screen.queryByText(/\d+ results?/)).not.toBeInTheDocument();
        expect(searchApi.fetchSearchNotes).not.toHaveBeenCalled();
    });

    it('focuses the common search input when opened without a query', async () => {
        const user = userEvent.setup();
        routeState.search = {
            page: 1,
            query: '',
            mode: 'hybrid',
        };

        renderPage();

        const input = await screen.findByRole('searchbox', { name: 'Search notes' });
        const searchButton = screen.getByRole('button', { name: 'Search' });

        expect(input).toHaveFocus();
        expect(searchButton).toBeDisabled();

        await user.type(input, 'ocean memory');
        await user.click(searchButton);

        expect(routeState.navigate).toHaveBeenCalledWith({
            search: {
                query: 'ocean memory',
                mode: 'hybrid',
            },
        });
    });

    it('searches automatically after the user pauses typing', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('jest', vi);
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTimeAsync });
        routeState.search = {
            page: 1,
            query: '',
            mode: 'hybrid',
        };

        renderPage();

        const input = screen.getByRole('searchbox', { name: 'Search notes' });
        await user.type(input, 'half remembered meeting');

        await act(() => vi.advanceTimersByTimeAsync(399));
        expect(routeState.navigate).not.toHaveBeenCalled();
        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(routeState.navigate).toHaveBeenCalledWith({
            search: {
                query: 'half remembered meeting',
                mode: 'hybrid',
            },
            replace: true,
        });
    });

    it('waits for text composition to finish before starting the debounce', async () => {
        vi.useFakeTimers();
        vi.stubGlobal('jest', vi);
        const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTimeAsync });
        routeState.search = {
            page: 1,
            query: '',
            mode: 'hybrid',
        };

        renderPage();

        const input = screen.getByRole('searchbox', { name: 'Search notes' });
        fireEvent.compositionStart(input);
        await user.type(input, 'composing text');
        await act(() => vi.advanceTimersByTimeAsync(500));

        expect(routeState.navigate).not.toHaveBeenCalled();
        fireEvent.compositionEnd(input);
        await act(() => vi.advanceTimersByTimeAsync(400));
        expect(routeState.navigate).toHaveBeenCalledWith({
            search: {
                query: 'composing text',
                mode: 'hybrid',
            },
            replace: true,
        });
    });

    it('puts the result count beside the page title and renders an unframed no-results state', async () => {
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue(createBatch(0, 0, 0));

        renderPage();

        expect(await screen.findByText('0 results')).toBeInTheDocument();
        const header = screen.getByRole('heading', { name: 'Search', level: 1 }).parentElement;
        expect(within(header as HTMLElement).getByText('0 results')).toBeInTheDocument();
        expect(screen.getByText('No results found')).toBeInTheDocument();
        expect(screen.queryByRole('article')).not.toBeInTheDocument();
    });

    it('appends the next batch near the end without replacing cards or writing a page parameter', async () => {
        let intersect: IntersectionObserverCallback = () => undefined;
        const disconnect = vi.fn();
        vi.stubGlobal(
            'IntersectionObserver',
            class {
                constructor(callback: IntersectionObserverCallback) {
                    intersect = callback;
                }
                observe = vi.fn();
                disconnect = disconnect;
            },
        );
        vi.mocked(searchApi.fetchSearchNotes)
            .mockResolvedValueOnce(createBatch(0, 10, 11))
            .mockResolvedValueOnce(createBatch(10, 1, 11));

        renderPage();
        const firstLink = await screen.findByRole('link', { name: 'Result 1' });
        const scrollRoot = screen.getByRole('main');
        scrollRoot.scrollTop = 120;
        await act(async () =>
            intersect([{ isIntersecting: true }] as IntersectionObserverEntry[], {} as IntersectionObserver),
        );

        expect(await screen.findByRole('link', { name: 'Result 11' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Result 1' })).toBe(firstLink);
        expect(scrollRoot.scrollTop).toBe(120);
        expect(screen.getAllByRole('article')).toHaveLength(11);
        expect(await screen.findByText('11 results')).toBeInTheDocument();
        expect(searchApi.fetchSearchNotes).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 10, limit: 10 }));
        expect(routeState.navigate).not.toHaveBeenCalled();
        expect(screen.queryByRole('button', { name: 'Load more results' })).not.toBeInTheDocument();
        vi.unstubAllGlobals();
    });

    it('keeps loaded results on a batch failure and retries the same offset', async () => {
        const user = userEvent.setup();
        vi.mocked(searchApi.fetchSearchNotes)
            .mockResolvedValueOnce(createBatch(0, 10, 11))
            .mockRejectedValueOnce(new Error('Offline'))
            .mockResolvedValueOnce(createBatch(10, 1, 11));

        renderPage();
        await user.click(await screen.findByRole('button', { name: 'Load more results' }));

        expect(await screen.findByText('Could not load more results.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Result 1' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Retry loading more results' }));
        expect(await screen.findByRole('link', { name: 'Result 11' })).toBeInTheDocument();
        expect(
            vi
                .mocked(searchApi.fetchSearchNotes)
                .mock.calls.slice(1)
                .map(([params]) => params.offset),
        ).toEqual([10, 10]);
    });

    it('moves focus to the first newly loaded result after Load more results is pressed', async () => {
        const user = userEvent.setup();
        vi.mocked(searchApi.fetchSearchNotes)
            .mockResolvedValueOnce(createBatch(0, 10, 12))
            .mockResolvedValueOnce(createBatch(10, 2, 12));
        renderPage();

        await user.click(await screen.findByRole('button', { name: 'Load more results' }));

        await waitFor(() => expect(screen.getByRole('link', { name: 'Result 11' })).toHaveFocus());
    });

    it('opens an old page link from the first result and drops page when clearing the query', async () => {
        const user = userEvent.setup();
        routeState.search = { page: 3, query: 'old memory', mode: 'hybrid' };
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue(createBatch(0, 1, 1));

        renderPage();
        await screen.findByRole('link', { name: 'Result 1' });

        expect(searchApi.fetchSearchNotes).toHaveBeenCalledWith(expect.objectContaining({ offset: 0 }));
        await user.click(screen.getByRole('button', { name: 'Clear search' }));
        expect(routeState.navigate).toHaveBeenCalledWith({ search: { query: '', mode: 'hybrid' } });
    });

    it.each([true, false])('keeps workspace and tag metadata scoped when all-workspaces is %s', async (isAll) => {
        const user = userEvent.setup();
        vi.spyOn(workspaceStore, 'useWorkspace').mockReturnValue({
            workspaceId: '1',
            workspaces: [
                {
                    id: '1',
                    name: 'Research workspace',
                    archivedAt: null,
                    includedInAll: true,
                    createdAt: '0',
                    updatedAt: '0',
                },
            ],
            multiple: true,
            isAll,
            isScopedPage: true,
            scopeSearch: isAll ? {} : { workspace: '1' },
            ready: true,
            error: null,
            followNoteWorkspace: vi.fn(),
        });
        const batch = createBatch(0, 1, 1);
        vi.mocked(searchApi.fetchSearchNotes).mockResolvedValue({
            ...batch,
            searchNotes: {
                ...batch.searchNotes,
                notes: [
                    {
                        ...batch.searchNotes.notes[0],
                        workspaceId: '1',
                        tags: [
                            { id: 'research', name: '@research' },
                            { id: 'graph', name: '@graph' },
                            { id: 'task', name: '@task' },
                        ],
                    },
                ],
                matches: [{ noteId: '1', lexical: true, semantic: false }],
            },
        });

        renderPage();
        const result = await screen.findByRole('article');

        expect(await screen.findByText('1 result')).toBeInTheDocument();
        expect(within(result).getByRole('link', { name: '@research' })).toBeInTheDocument();
        expect(within(result).getByRole('link', { name: '@graph' })).toBeInTheDocument();
        expect(within(result).queryByRole('link', { name: '@task' })).not.toBeInTheDocument();
        expect(within(result).getByText('+1')).toBeInTheDocument();
        expect(Boolean(within(result).queryByText('Research workspace'))).toBe(isAll);
        expect(within(result).getByText('Keyword match').closest('footer')).not.toBeNull();
        expect(searchApi.fetchSearchNotes).toHaveBeenCalledWith(
            expect.objectContaining({
                scope: isAll ? { kind: 'all', listedOnly: true } : { kind: 'workspace', workspaceId: '1' },
            }),
        );
        await user.click(screen.getByRole('button', { name: 'Search', exact: true }));
        expect(routeState.navigate).toHaveBeenCalledWith({
            search: {
                query: 'fortune teller death',
                mode: 'hybrid',
                ...(isAll ? {} : { workspace: '1' }),
            },
        });
    });
});
