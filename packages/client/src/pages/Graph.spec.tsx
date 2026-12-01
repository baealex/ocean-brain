import { QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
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
    graphData?: {
        nodes: GraphVisualNode[];
        clusters: Array<{ id: string; label: string; hubNodeId: string; x: number; y: number }>;
    };
    enableZoomInteraction?: (event: MouseEvent) => boolean;
    onNodeClick?: (node: { id: string }) => void;
    onBackgroundClick?: (event: MouseEvent) => void;
    onRenderFramePost?: (ctx: CanvasRenderingContext2D, scale: number) => void;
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
            }));

            return <div data-testid="force-graph" />;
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
        forceGraphState.screen2GraphCoords.mockReset();
        forceGraphState.zoomToFit.mockReset();
        apiMocks.fetchNoteGraph.mockResolvedValue({
            type: 'success',
            noteGraph: graphFixture,
        });
    });

    afterEach(() => vi.restoreAllMocks());

    it('puts note search in the header and starts with areas listed largest first', async () => {
        renderGraph();

        const search = await screen.findByRole('combobox', { name: 'Find a note' });
        const overview = screen.getByRole('region', { name: 'Explore areas' });
        const insights = screen.getByRole('region', { name: 'Next steps' });
        const areaList = within(overview).getByRole('list', { name: 'Connection areas' });

        expect(screen.getByRole('heading', { level: 1, name: 'Knowledge Graph' })).toHaveTextContent('Graph');
        expect(search.closest('header')).toContainElement(screen.getByRole('heading', { level: 1 }));
        expect(screen.queryByRole('button', { name: /Explore areas/ })).not.toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Connection map' }).compareDocumentPosition(overview)).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
        expect(overview.compareDocumentPosition(insights)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
        expect(screen.getByTestId('force-graph')).toBeInTheDocument();
        expect(
            within(areaList)
                .getAllByRole('button')
                .map((button) => button.getAttribute('aria-label')),
        ).toEqual(['Graph ideas area · 3 notes', 'Reading queue area · 2 notes']);
        expect(screen.getByRole('button', { name: 'Review notes' })).toBeInTheDocument();
        expect(screen.queryByText(/Start with/)).not.toBeInTheDocument();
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

    it('keeps every connection area actionable from the overview', async () => {
        const user = userEvent.setup();
        apiMocks.fetchNoteGraph.mockResolvedValue({ type: 'success', noteGraph: fourAreaFixture });
        renderGraph();
        const areaList = await screen.findByRole('list', { name: 'Connection areas' });
        expect(within(areaList).getAllByRole('button')).toHaveLength(4);

        await user.click(within(areaList).getByRole('button', { name: /Area 4/ }));
        const area = screen.getByRole('region', { name: 'Area 4 area' });
        expect(within(area).getByText('2 notes')).toBeInTheDocument();
        expect(within(area).getByRole('list', { name: 'Area notes' }).children).toHaveLength(2);
        expect(screen.getByRole('status')).toHaveTextContent('Area 4 area highlighted');
    });

    it('focuses an area from the panel, sorts its notes by connections, and returns to all areas', async () => {
        const user = userEvent.setup();
        renderGraph();
        const areaList = await screen.findByRole('list', { name: 'Connection areas' });
        await user.click(within(areaList).getByRole('button', { name: /Graph ideas/ }));

        const area = screen.getByRole('region', { name: 'Graph ideas area' });
        expect(within(area).getByText('3 notes')).toBeInTheDocument();
        expect(within(area).getByRole('heading', { name: 'Graph ideas area' })).toHaveFocus();
        const notes = within(area).getByRole('list', { name: 'Area notes' });
        expect(
            within(notes)
                .getAllByRole('button')
                .map((button) => button.textContent),
        ).toEqual(['Graph ideas2 connections', 'Search notes2 connections', 'Product direction1 connections']);
        await user.click(within(notes).getByRole('button', { name: /Search notes/ }));
        expect(routeState.navigate.mock.calls.at(-1)?.[0].search({})).toEqual({ selected: '3' });

        await user.click(screen.getByRole('button', { name: 'All areas' }));
        expect(screen.getByRole('list', { name: 'Connection areas' })).toBeInTheDocument();
        expect(screen.queryByRole('list', { name: 'Area notes' })).not.toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Explore areas' })).toHaveFocus();
        expect(routeState.navigate.mock.calls.at(-1)?.[0].search({ selected: '3' })).toEqual({ selected: undefined });
    });

    it('restores a selected node into a focused insight panel', async () => {
        routeState.search = { selected: '2' };
        renderGraph();

        const selectedNote = await screen.findByRole('region', { name: 'Graph ideas' });

        expect(within(selectedNote).getByRole('heading', { name: 'Graph ideas' })).toBeInTheDocument();
        expect(within(selectedNote).getByRole('button', { name: 'Product direction' })).toBeInTheDocument();
        expect(within(selectedNote).getByRole('button', { name: 'Search notes' })).toBeInTheDocument();
        expect(within(selectedNote).getByRole('link', { name: 'Graph ideas' })).toHaveAttribute('href', '/2');
        expect(screen.getByRole('status')).toHaveTextContent('Graph ideas selected as the center of its area');
    });

    it('does not repeat the title of a note that anchors its area', async () => {
        routeState.search = { selected: '2' };
        renderGraph();

        const selectedNote = await screen.findByRole('region', { name: 'Graph ideas' });

        expect(within(selectedNote).getAllByText(/Graph ideas/)).toHaveLength(1);
    });

    it('names the area of a selected note that does not anchor it', async () => {
        routeState.search = { selected: '1' };
        renderGraph();

        const selectedNote = await screen.findByRole('region', { name: 'Product direction' });

        expect(within(selectedNote).getByText('Graph ideas area')).toBeInTheDocument();
    });

    it('restores an isolated note with a direct open-note action', async () => {
        routeState.search = { selected: '6' };
        renderGraph();

        const selectedNote = await screen.findByRole('region', { name: 'Unlinked scratch' });

        expect(within(selectedNote).getByText('Unlinked notes')).toBeInTheDocument();
        expect(within(selectedNote).getByRole('link', { name: 'Unlinked scratch' })).toHaveAttribute('href', '/6');
        expect(screen.getByRole('status')).toHaveTextContent('Unlinked scratch selected in Unlinked notes');
    });

    it('selects a connected graph node through the canvas interaction contract', async () => {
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
    });

    it('fits the full connection map on request', async () => {
        const user = userEvent.setup();
        renderGraph();

        expect(await screen.findByTestId('force-graph')).toBeInTheDocument();
        expect(forceGraphState.props?.enableZoomInteraction?.(new MouseEvent('wheel'))).toBe(false);
        expect(forceGraphState.props?.enableZoomInteraction?.(new MouseEvent('wheel', { ctrlKey: true }))).toBe(true);

        await user.click(screen.getByRole('button', { name: 'Fit connection map' }));
        expect(forceGraphState.zoomToFit).toHaveBeenCalled();
    });

    it('expands a short connected-note list so every connection can still be selected', async () => {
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
    });

    it('opens a selected note from its explicit action or a second canvas click', async () => {
        routeState.search = { selected: '2' };
        const user = userEvent.setup();
        renderGraph();
        const panel = await screen.findByRole('region', { name: 'Graph ideas' });
        await user.click(within(panel).getByRole('button', { name: 'Open note' }));
        expect(routeState.navigate).toHaveBeenLastCalledWith({ to: '/$id', params: { id: '2' } });
        routeState.navigate.mockClear();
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
            renderGraph();
            const panel = await screen.findByRole('region', { name: 'Explore areas' });
            forceGraphState.zoom.mockReturnValue(1.5);
            const resize = callbacks.get(panel.parentElement!);
            expect(resize).toBeDefined();
            act(() => resize?.());
            expect(forceGraphState.zoom).toHaveBeenCalledWith(1.5, 0);
        } finally {
            vi.unstubAllGlobals();
        }
    });

    it('fits a focused halo, keeps zoom controls clear, and restores the overview fit', async () => {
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
        expect(screen.getByRole('region', { name: `${cluster.label} area` })).toBeInTheDocument();
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        const zoom = forceGraphState.zoom.mock.calls.filter((call) => call.length === 2 && call[1] !== 0).at(-1)![0];
        const [centerX, centerY] = forceGraphState.centerAt.mock.calls.at(-1)!;
        const right = (shape.centerX + shape.radiusX - centerX) * zoom + 450;
        expect(right).toBeLessThanOrEqual(900 - 66);
        expect((shape.centerX - shape.radiusX - centerX) * zoom + 450).toBeGreaterThanOrEqual(320);
        expect((shape.centerY - shape.radiusY - centerY) * zoom + 300).toBeGreaterThanOrEqual(50);
        await user.click(screen.getByRole('button', { name: 'All areas' }));
        await user.click(screen.getByRole('button', { name: 'Fit connection map' }));
        expect(screen.getByRole('list', { name: 'Connection areas' })).toBeInTheDocument();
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
        const areas = await screen.findByRole('list', { name: 'Connection areas' });
        await user.click(within(areas).getByRole('button', { name: /Graph ideas/ }));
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

    it('returns from a selected area note to the same area when deselected', async () => {
        const user = userEvent.setup();
        renderGraph();
        const areas = await screen.findByRole('list', { name: 'Connection areas' });
        await user.click(within(areas).getByRole('button', { name: /Graph ideas/ }));
        await user.click(
            within(screen.getByRole('list', { name: 'Area notes' })).getByRole('button', { name: /Product direction/ }),
        );
        expect(screen.getByRole('region', { name: 'Product direction' })).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Deselect node' }));
        expect(screen.getByRole('region', { name: 'Graph ideas area' })).toBeInTheDocument();
        expect(screen.getByRole('heading', { name: 'Graph ideas area' })).toHaveFocus();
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
        forceGraphState.centerAt.mockClear();
        await user.keyboard('{ArrowDown}{Enter}');
        await waitFor(() => expect(forceGraphState.centerAt).toHaveBeenCalled());
        expect(routeState.search.selected).toBe('1');
    });

    it('draws each shared area and hub title once and lets its label focus the area', async () => {
        mockGraphGeometry();
        renderGraph();
        await screen.findByTestId('force-graph');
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
        expect(screen.getByRole('region', { name: 'Reading queue area' })).toBeInTheDocument();
        expect(forceGraphState.screen2GraphCoords).not.toHaveBeenCalled();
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
