import { QueryClientProvider } from '@tanstack/react-query';
import {
    createMemoryHistory,
    createRootRoute,
    createRoute,
    createRouter,
    Outlet,
    RouterProvider,
} from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps, ElementType, ReactNode } from 'react';
import { fetchNoteList } from '~/apis/note-list.api';
import { validateHomeSearch } from '~/modules/route-search';
import { HOME_ROUTE } from '~/modules/url';
import { validateWorkspaceSearch } from '~/modules/workspace-scope';
import { createTestQueryClient } from '~/test/test-utils';
import Home from './Home';

const workspaceState = vi.hoisted(() => ({
    workspaceId: '2',
    workspaces: [],
    activeWorkspace: { id: '2', name: 'Research' },
    multiple: false,
    isAll: false,
    ready: true,
}));

vi.mock('~/apis/note-list.api', () => ({ fetchNoteList: vi.fn() }));
vi.mock('~/store/workspace', () => ({ useWorkspace: () => workspaceState }));
vi.mock('~/hooks/resource/useNoteMutate', () => ({
    default: () => ({ onDelete: () => undefined, onPinned: () => undefined, deleteWarningDialog: null }),
}));
vi.mock('~/components/note-list', () => ({
    NoteListFilterBar: ({ displaySettings }: { displaySettings: ReactNode }) => <div>{displaySettings}</div>,
    SaveViewForm: () => null,
}));
vi.mock('~/components/note/NoteListCard', () => ({
    default: ({ title }: { title: string }) => (
        <article>
            <h2>{title}</h2>
        </article>
    ),
}));
vi.mock('~/components/shared', () => ({
    Button: ({
        children,
        onClick,
        type,
        disabled,
        'aria-disabled': ariaDisabled,
    }: ComponentProps<'button'> & {
        variant?: string;
        size?: string;
        asChild?: boolean;
    }) => (
        <button type={type} onClick={onClick} disabled={disabled} aria-disabled={ariaDisabled}>
            {children}
        </button>
    ),
    Empty: ({ title }: { title: string }) => <div>{title}</div>,
    NoteFilters: () => null,
    PageLayout: ({ children }: { children: ReactNode }) => <div>{children}</div>,
    Skeleton: () => <div />,
}));
vi.mock('~/components/ui', () => ({
    Text: ({
        as: Component = 'span',
        children,
        className,
        role,
    }: {
        as?: ElementType;
        children?: ReactNode;
        className?: string;
        role?: string;
    }) => (
        <Component className={className} role={role}>
            {children}
        </Component>
    ),
    useToast: () => () => undefined,
}));
vi.mock('~/components/note-list/useNoteGridScrollAnchor', () => ({ default: () => undefined }));

const note = (index: number) => ({
    id: `note-${index}`,
    workspaceId: '2',
    title: `Note ${index}`,
    contentPreview: '',
    pinned: false,
    createdAt: '0',
    updatedAt: '0',
    tags: [],
});

const response = (start: number, count: number, totalCount: number) => ({
    type: 'success' as const,
    noteList: {
        totalCount,
        notes: Array.from({ length: count }, (_, index) => note(start + index)),
    },
});

const renderPage = async (initialEntry: string) => {
    const rootRoute = createRootRoute({
        component: () => (
            <main>
                <Outlet />
            </main>
        ),
        validateSearch: validateWorkspaceSearch,
    });
    const homeRoute = createRoute({
        getParentRoute: () => rootRoute,
        path: HOME_ROUTE,
        component: Home,
        validateSearch: validateHomeSearch,
    });
    const router = createRouter({
        routeTree: rootRoute.addChildren([homeRoute]),
        history: createMemoryHistory({ initialEntries: [initialEntry] }),
    });

    render(
        <QueryClientProvider client={createTestQueryClient()}>
            <RouterProvider router={router} />
        </QueryClientProvider>,
    );
    await act(async () => {
        await router.load();
    });

    return router;
};

describe('<Home />', () => {
    beforeEach(() => {
        vi.mocked(fetchNoteList).mockReset();
        vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
        vi.restoreAllMocks();
    });

    it('opens legacy page links from the first note and appends notes without writing page params', async () => {
        vi.stubGlobal('IntersectionObserver', undefined);
        vi.mocked(fetchNoteList)
            .mockResolvedValueOnce(response(1, 2, 3))
            .mockResolvedValueOnce(response(3, 1, 3));
        const user = userEvent.setup();
        const router = await renderPage('/?workspace=2&page=7&limit=50&q=research&sortBy=title&sortOrder=asc');
        const originalHref = router.state.location.href;

        expect(await screen.findByRole('heading', { name: 'Note 1' })).toBeVisible();
        expect(router.state.location.search.page).toBe(7);
        expect(fetchNoteList).toHaveBeenNthCalledWith(
            1,
            expect.objectContaining({
                filter: expect.objectContaining({
                    workspaceId: '2',
                    query: 'research',
                    sortBy: 'title',
                    sortOrder: 'asc',
                }),
                limit: 50,
                offset: 0,
            }),
        );

        await user.click(screen.getByRole('button', { name: 'Load more notes' }));

        expect(await screen.findByRole('heading', { name: 'Note 3' })).toBeVisible();
        expect(screen.getByRole('heading', { name: 'Note 1' })).toBeVisible();
        expect(fetchNoteList).toHaveBeenNthCalledWith(2, expect.objectContaining({ limit: 50, offset: 2 }));
        expect(router.state.location.href).toBe(originalHref);
        expect(screen.queryByRole('button', { name: 'Load more notes' })).not.toBeInTheDocument();
    });
});
