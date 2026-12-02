import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createTestQueryClient } from '~/test/test-utils';
import Graph from './Graph';
import type { GraphVisualNode } from './graph-data';
import { getGraphAreaShape } from './graph-fit';

const routeState = vi.hoisted(() => ({
    navigate: vi.fn(),
    search: {} as { selected?: string },
    listeners: new Set<() => void>(),
    subscribe: (listener: () => void) => {
        routeState.listeners.add(listener);
        return () => routeState.listeners.delete(listener);
    },
}));

const apiMocks = vi.hoisted(() => ({
    fetchNoteGraph: vi.fn(),
}));

interface CanvasContract {
    width?: number;
    graphData?: {
        nodes: GraphVisualNode[];
        clusters: Array<{ id: string; label: string; hubNodeId: string; x: number; y: number }>;
    };
    enableZoomInteraction?: (event: MouseEvent) => boolean;
    enableNodeDrag?: boolean;
    warmupTicks?: number;
    cooldownTicks?: number;
    onEngineStop?: () => void;
    onNodeClick?: (node: { id: string }) => void;
    onBackgroundClick?: (event: MouseEvent) => void;
    onRenderFramePost?: (ctx: CanvasRenderingContext2D, scale: number) => void;
    nodeCanvasObject?: (node: GraphVisualNode, ctx: CanvasRenderingContext2D, scale: number) => void;
    nodePointerAreaPaint?: (node: GraphVisualNode, color: string, ctx: CanvasRenderingContext2D, scale: number) => void;
}

const forceGraphState = vi.hoisted(() => ({
    props: null as CanvasContract | null,
    d3Force: vi.fn(),
    d3ReheatSimulation: vi.fn(),
    centerAt: vi.fn(),
    zoom: vi.fn(),
    zoomToFit: vi.fn(),
    screen2GraphCoords: vi.fn(),
    graph2ScreenCoords: vi.fn(),
}));

vi.mock('@tanstack/react-router', async () => {
    const React = await vi.importActual<typeof import('react')>('react');
    return {
        getRouteApi: () => ({
            useNavigate: () => routeState.navigate,
            useSearch: () => React.useSyncExternalStore(routeState.subscribe, () => routeState.search),
        }),
        Link: ({
            children,
            params,
            search: _search,
            to,
            ...props
        }: {
            children: React.ReactNode;
            params?: { id?: string };
            search?: unknown;
            to?: string;
        }) => (
            <a href={params?.id ? `/${params.id}` : to} {...props}>
                {children}
            </a>
        ),
    };
});

vi.mock('~/apis/note.api', () => apiMocks);

vi.mock('react-force-graph-2d', async () => {
    const React = await vi.importActual<typeof import('react')>('react');

    return {
        default: React.forwardRef((props: CanvasContract, ref) => {
            forceGraphState.props = props;
            React.useImperativeHandle(ref, () => ({
                d3Force: forceGraphState.d3Force,
                d3ReheatSimulation: forceGraphState.d3ReheatSimulation,
                centerAt: forceGraphState.centerAt,
                zoom: forceGraphState.zoom,
                zoomToFit: forceGraphState.zoomToFit,
                screen2GraphCoords: forceGraphState.screen2GraphCoords,
                graph2ScreenCoords: forceGraphState.graph2ScreenCoords,
            }));

            return (
                <div data-testid="force-graph">
                    <canvas data-testid="force-graph-canvas" />
                </div>
            );
        }),
    };
});

const graphFixture = {
    nodes: [
        {
            id: '1',
            title: 'Product direction',
            connections: 1,
            updatedAt: '1785600000000',
            tags: [{ id: 'tag-product', name: '@product' }],
        },
        {
            id: '2',
            title: 'Graph ideas',
            connections: 2,
            updatedAt: '1785600001000',
            tags: [{ id: 'tag-product', name: '@product' }],
        },
        {
            id: '3',
            title: 'Search notes',
            connections: 2,
            updatedAt: '1785600002000',
            tags: [{ id: 'tag-product', name: '@product' }],
        },
        {
            id: '4',
            title: 'Reading queue',
            connections: 2,
            updatedAt: '1785600003000',
            tags: [{ id: 'tag-reading', name: '@reading' }],
        },
        {
            id: '5',
            title: 'Book notes',
            connections: 1,
            updatedAt: '1785600004000',
            tags: [{ id: 'tag-reading', name: '@reading' }],
        },
        {
            id: '6',
            title: 'Unlinked scratch',
            connections: 0,
            updatedAt: '1785600005000',
            tags: [{ id: 'tag-scratch', name: '@scratch' }],
        },
    ],
    links: [
        { source: '1', target: '2' },
        { source: '2', target: '3' },
        { source: '3', target: '4' },
        { source: '4', target: '5' },
    ],
};

const fourAreaFixture = {
    nodes: Array.from({ length: 8 }, (_, index) => ({
        id: String(index + 1),
        title: `Area ${Math.floor(index / 2) + 1}`,
        connections: 1,
        updatedAt: String(1785600000000 + index),
        tags: [],
    })),
    links: Array.from({ length: 4 }, (_, index) => ({
        source: String(index * 2 + 1),
        target: String(index * 2 + 2),
    })),
};

const renderGraph = () => {
    const queryClient = createTestQueryClient();

    render(
        <QueryClientProvider client={queryClient}>
            <Graph />
        </QueryClientProvider>,
    );
};

function mockGraphGeometry() {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
        const rect = this.classList.contains('graph-note-panel')
            ? { x: 16, y: 16, width: 280, height: 300 }
            : this.getAttribute('aria-label') === 'Graph zoom'
              ? { x: 846, y: 482, width: 42, height: 106 }
              : { x: 0, y: 0, width: 900, height: 600 };
        return {
            ...rect,
            left: rect.x,
            top: rect.y,
            right: rect.x + rect.width,
            bottom: rect.y + rect.height,
            toJSON: () => rect,
        };
    });
}

function graphLabelContext(scale = 1) {
    return {
        canvas: { width: 900 },
        getTransform: () => ({ a: scale, d: scale, e: 450, f: 300 }),
        measureText: (text: string) => ({ width: text.length * 6 }),
        save: vi.fn(),
        restore: vi.fn(),
        setTransform: vi.fn(),
        fillRect: vi.fn(),
        fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
}

describe('<Graph />', () => {
    beforeEach(() => {
        routeState.navigate
            .mockReset()
            .mockImplementation((options: { search?: (previous: { selected?: string }) => { selected?: string } }) => {
                if (options.search) {
                    routeState.search = options.search(routeState.search);
                    for (const listener of routeState.listeners) listener();
                }
            });
        routeState.search = {};
        forceGraphState.props = null;
        forceGraphState.d3Force.mockReset();
        forceGraphState.d3ReheatSimulation.mockReset();
        forceGraphState.centerAt.mockReset();
        forceGraphState.zoom.mockReset().mockReturnValue(1);
        forceGraphState.screen2GraphCoords.mockReset().mockReturnValue({ x: 0, y: 0 });
        forceGraphState.graph2ScreenCoords.mockReset().mockImplementation((x: number, y: number) => ({
            x: x + 450,
            y: y + 300,
        }));
        forceGraphState.zoomToFit.mockReset();
        apiMocks.fetchNoteGraph.mockResolvedValue({
            type: 'success',
            noteGraph: graphFixture,
        });
    });

    afterEach(() => vi.restoreAllMocks());

    it('starts with a full-width canvas and header search without navigation panels', async () => {
        renderGraph();
        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        const canvas = screen.getByRole('region', { name: 'Connection map' });
        const insights = screen.getByRole('region', { name: 'Next steps' });
        expect(screen.getByRole('heading', { level: 1, name: 'Knowledge Graph' })).toHaveTextContent('Graph');
        expect(search.closest('header')).toContainElement(screen.getByRole('heading', { level: 1 }));
        expect(screen.queryByRole('region', { name: 'Explore areas' })).not.toBeInTheDocument();
        expect(screen.queryByRole('list', { name: 'Connection areas' })).not.toBeInTheDocument();
        expect(screen.queryByRole('list', { name: 'Area notes' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'All areas' })).not.toBeInTheDocument();
        expect(document.querySelector('.graph-note-panel')).not.toBeInTheDocument();
        expect(canvas).toHaveClass('w-full');
        expect(canvas.compareDocumentPosition(insights)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(screen.getByTestId('force-graph')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Review notes' })).toBeInTheDocument();
    });

    it('opens an inline unlinked-note review without adding notes to the canvas', async () => {
        const user = userEvent.setup();
        renderGraph();

        await user.click(await screen.findByRole('button', { name: 'Review notes' }));
        const reviewPanel = await screen.findByRole('region', { name: 'Review notes without connections' });

        expect(forceGraphState.props?.graphData?.nodes).toHaveLength(5);
        expect(
            within(reviewPanel).getByRole('searchbox', { name: 'Search notes without connections' }),
        ).toBeInTheDocument();
        expect(within(reviewPanel).getByRole('link', { name: /Unlinked scratch/ })).toHaveAttribute('href', '/6');

        await user.type(
            within(reviewPanel).getByRole('searchbox', { name: 'Search notes without connections' }),
            'scratch',
        );
        expect(within(reviewPanel).getByRole('link', { name: /Unlinked scratch/ })).toBeInTheDocument();
        expect(within(reviewPanel).queryByRole('link', { name: /Product direction/ })).not.toBeInTheDocument();

        await user.click(screen.getByRole('button', { name: 'Hide review' }));
        expect(screen.queryByRole('region', { name: 'Review notes without connections' })).not.toBeInTheDocument();
    });

    it('keeps every connection area actionable through search', async () => {
        const user = userEvent.setup();
        apiMocks.fetchNoteGraph.mockResolvedValue({ type: 'success', noteGraph: fourAreaFixture });
        renderGraph();
        await user.click(await screen.findByRole('combobox', { name: 'Find a note' }));
        const areas = screen.getByRole('group', { name: 'Areas' });
        expect(within(areas).getAllByRole('option')).toHaveLength(4);
        await user.click(within(areas).getByRole('option', { name: 'Area 4 · 2 notes' }));
        expect(screen.getByRole('status')).toHaveTextContent('Area 4 area highlighted');
        expect(screen.queryByRole('list', { name: 'Area notes' })).not.toBeInTheDocument();
        expect(document.querySelector('.graph-note-panel')).not.toBeInTheDocument();
        const allAreas = screen.getByRole('button', { name: 'All areas' });
        expect(screen.getByRole('combobox', { name: 'Find a note' }).closest('header')).toContainElement(allAreas);
        expect(allAreas.parentElement).toHaveTextContent('Area 4');
        expect(
            within(screen.getByRole('region', { name: 'Connection map' })).queryByRole('button', { name: 'All areas' }),
        ).not.toBeInTheDocument();
    });

    it('focuses an area through search, selects its note, and returns to the overview', async () => {
        const user = userEvent.setup();
        renderGraph();
        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        await user.type(search, 'Graph ideas');
        await user.keyboard('{Enter}');
        expect(screen.getByRole('status')).toHaveTextContent('Graph ideas area highlighted');
        expect(search).toHaveFocus();
        await user.clear(search);
        await user.type(search, 'Search notes');
        await user.keyboard('{Enter}');
        expect(routeState.search.selected).toBe('3');
        expect(screen.getByRole('region', { name: 'Search notes' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'All areas' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'All areas' }));
        expect(screen.getByRole('region', { name: 'Connection map' })).toHaveFocus();
        expect(screen.queryByRole('button', { name: 'All areas' })).not.toBeInTheDocument();
        expect(screen.queryByRole('region', { name: 'Search notes' })).not.toBeInTheDocument();
        expect(routeState.search.selected).toBeUndefined();
    });

    it('restores a selected note with its connections collapsed by default', async () => {
        const user = userEvent.setup();
        routeState.search = { selected: '2' };
        renderGraph();

        const selectedNote = await screen.findByRole('region', { name: 'Graph ideas' });

        expect(within(selectedNote).getByRole('heading', { name: 'Graph ideas' })).toBeInTheDocument();
        const disclosure = within(selectedNote).getByRole('button', { name: '2 connections' });
        expect(disclosure).toHaveAttribute('aria-expanded', 'false');
        expect(within(selectedNote).queryByRole('list', { name: 'Connected notes' })).not.toBeInTheDocument();
        await user.click(disclosure);
        expect(disclosure).toHaveAttribute('aria-expanded', 'true');
        expect(within(selectedNote).getByRole('button', { name: 'Product direction' })).toBeInTheDocument();
        expect(within(selectedNote).getByRole('button', { name: 'Search notes' })).toBeInTheDocument();
        expect(within(selectedNote).getByRole('link', { name: 'Graph ideas' })).toHaveAttribute('href', '/2');
        expect(screen.getByRole('status')).toHaveTextContent('Graph ideas selected in Graph ideas area');
    });

    it('keeps the area and connection count in one quiet line even for an area hub', async () => {
        routeState.search = { selected: '2' };
        renderGraph();
        const selectedNote = await screen.findByRole('region', { name: 'Graph ideas' });
        expect(within(selectedNote).getByRole('heading', { name: 'Graph ideas' })).toBeInTheDocument();
        expect(within(selectedNote).getByText('Graph ideas area').closest('p')).toHaveTextContent(
            'Graph ideas area · 2 connections',
        );
        expect(within(selectedNote).getByRole('link', { name: 'Graph ideas' }).firstElementChild).toHaveClass(
            'line-clamp-2',
        );
    });

    it('names the area of a selected note that does not anchor it', async () => {
        routeState.search = { selected: '1' };
        renderGraph();

        const selectedNote = await screen.findByRole('region', { name: 'Product direction' });

        expect(within(selectedNote).getByText('Graph ideas area').closest('p')).toHaveTextContent(
            'Graph ideas area · 1 connection',
        );
    });

    it('restores an isolated note with a direct open-note action', async () => {
        routeState.search = { selected: '6' };
        renderGraph();

        const selectedNote = await screen.findByRole('region', { name: 'Unlinked scratch' });

        expect(within(selectedNote).getByText('Unlinked notes').closest('p')).toHaveTextContent(
            'Unlinked notes · 0 connections',
        );
        expect(within(selectedNote).getByRole('link', { name: 'Unlinked scratch' })).toHaveAttribute('href', '/6');
        expect(screen.getByRole('status')).toHaveTextContent('Unlinked scratch selected in Unlinked notes');
        expect(selectedNote.parentElement).not.toHaveClass('graph-note-panel-anchored');
    });

    it('selects a connected graph node through the canvas interaction contract', async () => {
        mockGraphGeometry();
        renderGraph();

        await screen.findByTestId('force-graph');
        const node = forceGraphState.props?.graphData?.nodes.find((item) => item.id === '2');
        expect(node).toBeDefined();

        act(() => {
            if (node) {
                forceGraphState.props?.onNodeClick?.(node);
            }
        });

        expect(routeState.navigate).toHaveBeenCalledWith({
            search: expect.any(Function),
            replace: true,
        });
        expect(routeState.navigate.mock.calls[0][0].search({})).toEqual({ selected: '2' });
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        const [centerX] = forceGraphState.centerAt.mock.calls.at(-1)!;
        const zoom = forceGraphState.zoom.mock.calls.at(-1)![0];
        expect((node!.x - centerX) * zoom + 450).toBeCloseTo(300);
    });

    it('settles most of the layout before the first frame', async () => {
        renderGraph();

        await screen.findByTestId('force-graph');
        expect(forceGraphState.props?.warmupTicks).toBeGreaterThanOrEqual(100);
        expect(forceGraphState.props?.cooldownTicks).toBeLessThanOrEqual(40);
    });

    it.each([
        { moved: false, refits: true },
        { moved: true, refits: false },
    ])('refits the selected note when the layout settles only if the view was not moved (moved: $moved)', async ({
        moved,
        refits,
    }) => {
        mockGraphGeometry();
        renderGraph();

        await screen.findByTestId('force-graph');
        const node = forceGraphState.props?.graphData?.nodes.find((item) => item.id === '2');
        act(() => {
            if (node) forceGraphState.props?.onNodeClick?.(node);
        });
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        forceGraphState.centerAt.mockClear();

        if (moved) fireEvent.pointerDown(screen.getByTestId('force-graph-canvas'));
        act(() => forceGraphState.props?.onEngineStop?.());

        if (refits) expect(forceGraphState.centerAt).toHaveBeenCalled();
        else expect(forceGraphState.centerAt).not.toHaveBeenCalled();
    });

    it('fits the full connection map on request', async () => {
        const user = userEvent.setup();
        renderGraph();

        expect(await screen.findByTestId('force-graph')).toBeInTheDocument();
        expect(forceGraphState.props?.enableZoomInteraction?.(new MouseEvent('wheel'))).toBe(false);
        expect(forceGraphState.props?.enableZoomInteraction?.(new MouseEvent('wheel', { ctrlKey: true }))).toBe(true);
        expect(forceGraphState.props?.enableNodeDrag).toBe(false);

        await user.click(screen.getByRole('button', { name: 'Fit connection map' }));
        expect(forceGraphState.zoomToFit).toHaveBeenCalled();
    });

    it('expands a short connected-note list so every connection can still be selected', async () => {
        mockGraphGeometry();
        const user = userEvent.setup();
        apiMocks.fetchNoteGraph.mockResolvedValue({
            type: 'success',
            noteGraph: {
                nodes: Array.from({ length: 9 }, (_, index) => ({
                    id: String(index),
                    title: index === 0 ? 'Team meeting' : `Connected note ${index}`,
                    connections: index === 0 ? 8 : 1,
                    updatedAt: '1785600000000',
                    tags: [],
                })),
                links: Array.from({ length: 8 }, (_, index) => ({ source: '0', target: String(index + 1) })),
            },
        });
        routeState.search = { selected: '0' };
        renderGraph();
        const panel = await screen.findByRole('region', { name: 'Team meeting' });
        const disclosure = within(panel).getByRole('button', { name: '8 connections' });
        expect(disclosure).toHaveAttribute('aria-expanded', 'false');
        expect(within(panel).queryByRole('list', { name: 'Connected notes' })).not.toBeInTheDocument();
        await user.click(disclosure);
        const connections = within(panel).getByRole('list', { name: 'Connected notes' });

        expect(within(connections).getAllByRole('button')).toHaveLength(6);
        expect(within(panel).getByRole('link', { name: 'Team meeting' })).toHaveAttribute('href', '/0');
        await user.click(within(panel).getByRole('button', { name: 'Show all 8' }));
        expect(within(connections).getAllByRole('button')).toHaveLength(8);
        await user.click(within(panel).getByRole('button', { name: 'Show less' }));
        expect(within(connections).getAllByRole('button')).toHaveLength(6);
        await user.click(within(panel).getByRole('button', { name: 'Show all 8' }));
        await user.click(within(connections).getByRole('button', { name: 'Connected note 8' }));

        expect(routeState.navigate.mock.calls[0][0].search({})).toEqual({ selected: '8' });
        expect(screen.getByRole('heading', { name: 'Connected note 8' })).toHaveFocus();
        expect(screen.getByRole('button', { name: '1 connection' })).toHaveAttribute('aria-expanded', 'false');
        expect(screen.queryByRole('list', { name: 'Connected notes' })).not.toBeInTheDocument();
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        const node = forceGraphState.props!.graphData!.nodes.find((item) => item.id === '8')!;
        const [centerX] = forceGraphState.centerAt.mock.calls.at(-1)!;
        const zoom = forceGraphState.zoom.mock.calls.at(-1)![0];
        expect((node.x - centerX) * zoom + 450).toBeCloseTo(300);
    });

    it('finds a note using the keyboard and keeps the selection in the URL', async () => {
        const user = userEvent.setup();
        renderGraph();
        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        await user.type(search, 'PRODUCT');
        const option = screen.getByRole('option', { name: /Product direction/ });
        expect(option).toHaveTextContent('Graph ideas area');
        await user.keyboard('{Enter}');
        expect(routeState.navigate.mock.calls.at(-1)?.[0].search({})).toEqual({ selected: '1' });
        expect(search).toHaveAttribute('aria-expanded', 'false');
        expect(screen.getByRole('heading', { name: 'Product direction' })).toHaveFocus();
    });

    it('offers a native open-note link and opens the note on a second canvas click', async () => {
        routeState.search = { selected: '2' };
        renderGraph();
        const panel = await screen.findByRole('region', { name: 'Graph ideas' });
        const link = within(panel).getByRole('link', { name: 'Open note' });
        expect(link).toHaveAttribute('href', '/2');
        expect(routeState.navigate).not.toHaveBeenCalled();
        act(() => forceGraphState.props?.onNodeClick?.({ id: '2' }));
        expect(routeState.navigate).toHaveBeenLastCalledWith({ to: '/$id', params: { id: '2' } });
    });

    it('redraws settled labels when the floating panel changes height', async () => {
        const callbacks = new Map<Element, () => void>();
        vi.stubGlobal(
            'ResizeObserver',
            class {
                callback: () => void;
                constructor(callback: () => void) {
                    this.callback = callback;
                }
                observe(element: Element) {
                    callbacks.set(element, this.callback);
                }
                disconnect = vi.fn();
            },
        );
        try {
            routeState.search = { selected: '2' };
            renderGraph();
            const panel = await screen.findByRole('region', { name: 'Graph ideas' });
            forceGraphState.zoom.mockReturnValue(1.5);
            const resize = callbacks.get(panel.parentElement!);
            expect(resize).toBeDefined();
            act(() => resize?.());
            expect(forceGraphState.zoom).toHaveBeenCalledWith(1.5, 0);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('anchors the card on every rendered frame without rerendering React', async () => {
        mockGraphGeometry();
        routeState.search = { selected: '2' };
        renderGraph();
        const card = (await screen.findByRole('region', { name: 'Graph ideas' })).parentElement!;
        await waitFor(() => expect(forceGraphState.props?.width).toBe(900));
        const props = forceGraphState.props!;
        forceGraphState.graph2ScreenCoords.mockReturnValue({ x: 300, y: 300 });
        act(() => props.onRenderFramePost?.(graphLabelContext(), 1));
        expect(card.style.getPropertyValue('--graph-note-x')).toBe('320.75px');
        expect(card.style.getPropertyValue('--graph-note-y')).toBe('150px');
        expect(card).toHaveAttribute('data-offscreen', 'false');

        const node = props.graphData!.nodes.find((item) => item.id === '2')!;
        node.x += 10;
        node.y += 20;
        forceGraphState.graph2ScreenCoords.mockReturnValue({ x: 890, y: 590 });
        act(() => props.onRenderFramePost?.(graphLabelContext(5), 5));
        expect(forceGraphState.graph2ScreenCoords).toHaveBeenLastCalledWith(node.x, node.y);
        expect(card.style.getPropertyValue('--graph-note-x')).toBe('582.25px');
        expect(card.style.getPropertyValue('--graph-note-y')).toBe('292px');
        expect(forceGraphState.props).toBe(props);
    });

    it('makes an offscreen card inert, moves focus to search, and restores its controls on return', async () => {
        mockGraphGeometry();
        routeState.search = { selected: '2' };
        renderGraph();
        const region = await screen.findByRole('region', { name: 'Graph ideas' });
        const card = region.parentElement!;
        const link = within(region).getByRole('link', { name: 'Open note' });
        const search = screen.getByRole('combobox', { name: 'Find a note' });
        await waitFor(() => expect(forceGraphState.props?.width).toBe(900));
        act(() => link.focus());
        forceGraphState.graph2ScreenCoords.mockReturnValue({ x: -20, y: 300 });
        act(() => forceGraphState.props?.onRenderFramePost?.(graphLabelContext(), 1));
        expect(card).toHaveAttribute('data-offscreen', 'true');
        expect(card).toHaveAttribute('inert');
        expect(card).toHaveAttribute('aria-hidden', 'true');
        expect(search).toHaveFocus();
        expect(screen.queryByRole('region', { name: 'Graph ideas' })).not.toBeInTheDocument();
        expect(screen.queryByRole('link', { name: 'Open note' })).not.toBeInTheDocument();

        forceGraphState.graph2ScreenCoords.mockReturnValue({ x: 300, y: 300 });
        act(() => forceGraphState.props?.onRenderFramePost?.(graphLabelContext(), 1));
        expect(card).toHaveAttribute('data-offscreen', 'false');
        expect(card).not.toHaveAttribute('inert');
        expect(card).not.toHaveAttribute('aria-hidden');
        expect(screen.getByRole('region', { name: 'Graph ideas' })).toBe(region);
        expect(screen.getByRole('link', { name: 'Open note' })).toBe(link);
        expect(search).toHaveFocus();
        act(() => link.focus());
        expect(link).toHaveFocus();
    });

    it('keeps focus outside the card when its node moves offscreen', async () => {
        const user = userEvent.setup();
        mockGraphGeometry();
        routeState.search = { selected: '2' };
        renderGraph();
        const card = (await screen.findByRole('region', { name: 'Graph ideas' })).parentElement!;
        const zoom = screen.getByRole('button', { name: 'Zoom in' });
        await user.click(zoom);

        forceGraphState.graph2ScreenCoords.mockReturnValue({ x: -20, y: 300 });
        act(() => forceGraphState.props?.onRenderFramePost?.(graphLabelContext(), 1));

        expect(card).toHaveAttribute('inert');
        expect(zoom).toHaveFocus();
    });

    it.each(['mobile', 'unlinked note'])('restores an offscreen card when switching to %s', async (destination) => {
        mockGraphGeometry();
        const viewportWidth = vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(1440);
        routeState.search = { selected: '2' };
        renderGraph();
        const card = (await screen.findByRole('region', { name: 'Graph ideas' })).parentElement!;
        await waitFor(() => expect(forceGraphState.props?.width).toBe(900));
        forceGraphState.graph2ScreenCoords.mockReturnValue({ x: -20, y: 300 });
        act(() => forceGraphState.props?.onRenderFramePost?.(graphLabelContext(), 1));
        expect(card).toHaveAttribute('inert');

        if (destination === 'mobile') {
            viewportWidth.mockReturnValue(390);
            fireEvent.resize(window);
        } else {
            act(() => routeState.navigate({ search: () => ({ selected: '6' }) }));
        }

        expect(card).not.toHaveAttribute('inert');
        expect(card).not.toHaveAttribute('aria-hidden');
        expect(card).not.toHaveAttribute('data-offscreen');
        expect(screen.getByRole('link', { name: 'Open note' })).toHaveAttribute(
            'href',
            destination === 'mobile' ? '/2' : '/6',
        );
    });

    it('leaves the mobile card in document flow without an imperative position', async () => {
        mockGraphGeometry();
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
        routeState.search = { selected: '2' };
        renderGraph();
        const card = (await screen.findByRole('region', { name: 'Graph ideas' })).parentElement!;
        act(() => forceGraphState.props?.onRenderFramePost?.(graphLabelContext(), 1));
        expect(forceGraphState.graph2ScreenCoords).not.toHaveBeenCalled();
        expect(card.style.getPropertyValue('--graph-note-x')).toBe('');
        expect(card).not.toHaveAttribute('data-offscreen');
        expect(card.previousElementSibling).toHaveAttribute('aria-label', 'Connection map');
    });

    it('fits a focused area, keeps zoom controls clear, and restores the overview fit', async () => {
        mockGraphGeometry();
        const user = userEvent.setup();
        renderGraph();
        await screen.findByTestId('force-graph');
        const graph = forceGraphState.props!.graphData!;
        const cluster = graph.clusters[0];
        const shape = getGraphAreaShape(
            graph.nodes.filter((node) => node.clusterId === cluster.id),
            cluster,
        );
        forceGraphState.screen2GraphCoords.mockReturnValue({ x: shape.centerX, y: shape.centerY });
        act(() => forceGraphState.props?.onBackgroundClick?.(new MouseEvent('click', { clientX: 450, clientY: 300 })));
        expect(screen.getByRole('status')).toHaveTextContent(`${cluster.label} area highlighted`);
        expect(document.querySelector('.graph-note-panel')).not.toBeInTheDocument();
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        const zoom = forceGraphState.zoom.mock.calls.filter((call) => call.length === 2 && call[1] !== 0).at(-1)![0];
        const [centerX, centerY] = forceGraphState.centerAt.mock.calls.at(-1)!;
        const right = (shape.centerX + shape.radiusX - centerX) * zoom + 450;
        expect(right).toBeLessThanOrEqual(900 - 66);
        expect((shape.centerX - shape.radiusX - centerX) * zoom + 450).toBeGreaterThanOrEqual(32);
        expect((shape.centerY - shape.radiusY - centerY) * zoom + 300).toBeGreaterThanOrEqual(50);
        await user.click(screen.getByRole('button', { name: 'All areas' }));
        await user.click(screen.getByRole('button', { name: 'Fit connection map' }));
        expect(screen.queryByRole('button', { name: 'All areas' })).not.toBeInTheDocument();
        const overviewZoom = forceGraphState.zoom.mock.calls.at(-1)![0];
        expect(overviewZoom).toBeLessThan(zoom);
    });

    it('fits mobile areas above the horizontal zoom controls', async () => {
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
            const rect = this.classList.contains('graph-note-panel')
                ? { x: 0, y: 522, width: 358, height: 300 }
                : this.getAttribute('aria-label') === 'Graph zoom'
                  ? { x: 216, y: 444, width: 130, height: 50 }
                  : { x: 0, y: 0, width: 358, height: 506 };
            return {
                ...rect,
                left: rect.x,
                top: rect.y,
                right: rect.x + rect.width,
                bottom: rect.y + rect.height,
                toJSON: () => rect,
            };
        });
        const user = userEvent.setup();
        renderGraph();
        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        await user.type(search, 'Graph ideas');
        await user.keyboard('{Enter}');
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        const zoom = forceGraphState.zoom.mock.calls.at(-1)![0];
        const [centerX, centerY] = forceGraphState.centerAt.mock.calls.at(-1)!;
        const graph = forceGraphState.props!.graphData!;
        const cluster = graph.clusters.find((item) => item.label === 'Graph ideas')!;
        const shape = getGraphAreaShape(
            graph.nodes.filter((node) => node.clusterId === cluster.id),
            cluster,
        );
        expect((shape.centerY + shape.radiusY - centerY) * zoom + 253).toBeLessThanOrEqual(432);
        expect((shape.centerX - shape.radiusX - centerX) * zoom + 179).toBeGreaterThanOrEqual(20);
    });

    it('keeps area focus after deselecting its note and restores focus to search', async () => {
        const user = userEvent.setup();
        renderGraph();
        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        await user.type(search, 'Graph ideas');
        await user.keyboard('{Enter}');
        await user.clear(search);
        await user.type(search, 'Product direction');
        await user.keyboard('{Enter}');
        expect(screen.getByRole('region', { name: 'Product direction' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Deselect node' }));
        expect(screen.queryByRole('region', { name: 'Product direction' })).not.toBeInTheDocument();
        expect(screen.getByRole('status')).toHaveTextContent('Graph ideas area highlighted');
        expect(screen.getByRole('button', { name: 'All areas' })).toBeInTheDocument();
        expect(search).toHaveFocus();
        expect(routeState.search.selected).toBeUndefined();
    });

    it('centers and zooms on a search selection and can refocus the same note', async () => {
        mockGraphGeometry();
        const user = userEvent.setup();
        renderGraph();
        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        await user.type(search, 'Product');
        await user.keyboard('{Enter}');
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        expect(screen.getByRole('region', { name: 'Product direction' })).toBeInTheDocument();
        expect(forceGraphState.zoom).toHaveBeenCalledWith(3.2, expect.any(Number));
        const node = forceGraphState.props!.graphData!.nodes.find((item) => item.id === '1')!;
        const [centerX, centerY] = forceGraphState.centerAt.mock.calls.at(-1)!;
        expect((node.x - centerX) * 3.2 + 450).toBeCloseTo(300);
        expect((node.y - centerY) * 3.2 + 300).toBeCloseTo(300);
        forceGraphState.centerAt.mockClear();
        await user.click(search);
        await user.keyboard('{ArrowDown}{Enter}');
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        expect(routeState.search.selected).toBe('1');
        expect(screen.getByRole('heading', { name: 'Product direction' })).toHaveFocus();
    });

    it('draws each shared area and hub title once and lets its label focus the area', async () => {
        mockGraphGeometry();
        renderGraph();
        await screen.findByTestId('force-graph');
        await waitFor(() => expect(forceGraphState.props?.width).toBe(900));
        const context = {
            canvas: { width: 900 },
            getTransform: () => ({ a: 1, d: 1, e: 450, f: 300 }),
            measureText: (text: string) => ({ width: text.length * 6 }),
            save: vi.fn(),
            restore: vi.fn(),
            setTransform: vi.fn(),
            fillRect: vi.fn(),
            fillText: vi.fn(),
        };
        act(() => forceGraphState.props?.onRenderFramePost?.(context as unknown as CanvasRenderingContext2D, 1));
        const calls = context.fillText.mock.calls;
        expect(calls.filter(([text]) => text === 'Graph ideas')).toHaveLength(1);
        expect(calls.filter(([text]) => text === 'Reading queue')).toHaveLength(1);
        const [, x, y] = calls.find(([text]) => text === 'Reading queue')!;
        act(() => forceGraphState.props?.onBackgroundClick?.(new MouseEvent('click', { clientX: x, clientY: y + 4 })));
        expect(screen.getByRole('status')).toHaveTextContent('Reading queue area highlighted');
        expect(screen.getByRole('button', { name: 'All areas' })).toBeInTheDocument();
        expect(forceGraphState.screen2GraphCoords).not.toHaveBeenCalled();
    });

    it.each([
        { query: 'Graph ideas', group: 'Notes', status: 'Graph ideas selected' },
        { query: 'Unlinked scratch', group: 'Notes', status: 'Unlinked scratch selected' },
        { query: 'Area 1', group: 'Areas', status: 'Area 1 area highlighted' },
    ])('suppresses area labels after choosing $query from $group', async ({ query, group, status }) => {
        const user = userEvent.setup();
        mockGraphGeometry();
        renderGraph();
        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        await waitFor(() => expect(forceGraphState.props?.width).toBe(900));
        const clusters = forceGraphState.props!.graphData!.clusters;
        for (const [index, cluster] of clusters.entries()) cluster.label = `Area ${index + 1}`;
        const context = graphLabelContext();
        act(() => forceGraphState.props?.onRenderFramePost?.(context, 1));
        expect(context.fillText).toHaveBeenCalledWith(
            'Area 1',
            expect.any(Number),
            expect.any(Number),
            expect.any(Number),
        );

        await user.type(search, query);
        await user.click(within(screen.getByRole('group', { name: group })).getByRole('option'));
        expect(screen.getByRole('status')).toHaveTextContent(status);
        vi.mocked(context.fillText).mockClear();
        act(() => forceGraphState.props?.onRenderFramePost?.(context, 1));

        expect(vi.mocked(context.fillText).mock.calls.some(([text]) => text.startsWith('Area '))).toBe(false);
    });

    it.each([
        { id: '1', title: 'Product direction' },
        { id: '2', title: 'Graph ideas' },
    ])('uses the card title for $title and keeps connected canvas labels across zoom levels', async ({ id, title }) => {
        mockGraphGeometry();
        routeState.search = { selected: id };
        renderGraph();
        await screen.findByTestId('force-graph');
        await waitFor(() => expect(forceGraphState.props?.width).toBe(900));
        for (const scale of [0.3, 1, 5]) {
            for (const [index, node] of forceGraphState.props!.graphData!.nodes.entries()) {
                node.x = node.id === id ? 0 : -180 / scale;
                node.y = node.id === id ? 0 : ((index - 1) * 85) / scale;
            }
            forceGraphState.graph2ScreenCoords.mockImplementation((x: number, y: number) => ({
                x: x * scale + 450,
                y: y * scale + 300,
            }));
            const context = {
                canvas: { width: 900 },
                getTransform: () => ({ a: scale, d: scale, e: 450, f: 300 }),
                measureText: (text: string) => ({ width: text.length * 6 }),
                save: vi.fn(),
                restore: vi.fn(),
                setTransform: vi.fn(),
                fillRect: vi.fn(),
                fillText: vi.fn(),
            };
            act(() =>
                forceGraphState.props?.onRenderFramePost?.(context as unknown as CanvasRenderingContext2D, scale),
            );
            const labels = context.fillText.mock.calls.filter(([text]) => text === title);
            expect(labels).toHaveLength(0);
            expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
            const connectedTitle = id === '1' ? 'Graph ideas' : 'Product direction';
            expect(context.fillText.mock.calls.filter(([text]) => text === connectedTitle)).toHaveLength(1);
        }
    });

    it('caps drawn node radii at twelve screen pixels while preserving smaller nodes', async () => {
        renderGraph();
        await screen.findByTestId('force-graph');
        const node = forceGraphState.props!.graphData!.nodes[0];
        const context = { beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn(), stroke: vi.fn() };
        for (const connections of [1, 100]) {
            for (const scale of [0.3, 1, 3.2, 5]) {
                forceGraphState.props?.nodeCanvasObject?.(
                    { ...node, connections },
                    context as unknown as CanvasRenderingContext2D,
                    scale,
                );
                expect(context.arc.mock.calls.at(-1)![2] * scale).toBeLessThanOrEqual(12);
            }
        }
        expect(context.arc.mock.calls[0][2] * 0.3).toBeLessThan(12);
    });

    it('keeps touch pointer targets at least forty screen pixels across at every zoom', async () => {
        vi.spyOn(window, 'innerWidth', 'get').mockReturnValue(390);
        renderGraph();
        await screen.findByTestId('force-graph');
        const node = forceGraphState.props!.graphData!.nodes[0];
        const context = { beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn() };
        for (const scale of [0.3, 1, 5]) {
            forceGraphState.props?.nodePointerAreaPaint?.(
                node,
                'pointer',
                context as unknown as CanvasRenderingContext2D,
                scale,
            );
            expect(context.arc.mock.calls.at(-1)![2] * scale * 2).toBeGreaterThanOrEqual(40);
        }
    });

    it('keeps node pointer targets at least twenty screen pixels across at every zoom', async () => {
        renderGraph();
        await screen.findByTestId('force-graph');
        const node = forceGraphState.props!.graphData!.nodes.find((item) => item.connections === 1)!;
        const context = { beginPath: vi.fn(), arc: vi.fn(), fill: vi.fn() };
        for (const zoom of [0.3, 0.5, 1, 5]) {
            forceGraphState.props?.nodePointerAreaPaint?.(
                node,
                'pointer',
                context as unknown as CanvasRenderingContext2D,
                zoom,
            );
            expect(context.arc.mock.calls.at(-1)![2] * zoom * 2).toBeGreaterThanOrEqual(20);
        }
    });

    it('keeps the empty state tied to the presence of notes', async () => {
        apiMocks.fetchNoteGraph.mockResolvedValue({
            type: 'success',
            noteGraph: {
                nodes: [],
                links: [],
            },
        });
        renderGraph();

        expect(await screen.findByText('No notes yet')).toBeInTheDocument();
    });

    it('shows an unlinked-note summary when no connections exist', async () => {
        apiMocks.fetchNoteGraph.mockResolvedValue({
            type: 'success',
            noteGraph: {
                nodes: [
                    {
                        id: '7',
                        title: 'Standalone idea',
                        connections: 0,
                        updatedAt: '1785600006000',
                        tags: [],
                    },
                    {
                        id: '8',
                        title: 'Another standalone idea',
                        connections: 0,
                        updatedAt: '1785600007000',
                        tags: [],
                    },
                ],
                links: [],
            },
        });
        renderGraph();

        expect(await screen.findByText('No connections yet')).toBeInTheDocument();
        expect(screen.queryByTestId('force-graph')).not.toBeInTheDocument();

        expect(screen.getByText('2 notes · 0 connections')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Review notes' })).toBeInTheDocument();
    });
});
