import {
    type PointerEvent,
    type RefObject,
    useCallback,
    useEffect,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import ForceGraph2D, { type ForceGraphMethods, type LinkObject, type NodeObject } from 'react-force-graph-2d';

import * as Icon from '~/components/icon';
import { Button } from '~/components/ui';
import { useTheme } from '~/store/theme';
import { getGraphCardPlacement } from './graph-card-placement';
import { type GraphData, type GraphVisualNode, getNodeSize } from './graph-data';
import { getGraphAreaShape, getGraphViewportFit } from './graph-fit';
import {
    GRAPH_DIMMED_LABEL_OPACITY,
    type GraphLabelBounds,
    getGraphAreaLabelText,
    getGraphNodeFocusState,
    getGraphNodeLabelText,
    isGraphAreaHubLabel,
    layoutGraphAreaLabels,
    layoutGraphNodeLabel,
    shouldShowGraphNodeLabel,
} from './graph-labels';
import {
    getGraphClusterLabelColor,
    getGraphLabelFont,
    getGraphLinkColor,
    getGraphNodeFill,
    getGraphTheme,
} from './graph-theme';

type CanvasNode = NodeObject<GraphVisualNode>;
type CanvasLink = LinkObject<GraphVisualNode, object>;

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 5;
const AREA_LABEL_FONT_SIZE = 12;
const MAX_NODE_SCREEN_RADIUS = 12;
const NODE_FOCUS_RING_OFFSET = 3;
const SELECTED_NODE_RING_WIDTH = 1.5;

function getDrawnNodeRadius(connections: number, globalScale: number) {
    return Math.min(getNodeSize(connections), MAX_NODE_SCREEN_RADIUS / globalScale);
}

type ClusterForce = ((alpha: number) => void) & {
    initialize: (nodes: CanvasNode[]) => void;
};

interface GraphCanvasProps {
    adjacencyMap: Map<string, Set<string>>;
    focusedClusterId: string | null;
    graphData: GraphData;
    notePanelRef: RefObject<HTMLDivElement | null>;
    searchInputRef: RefObject<HTMLInputElement | null>;
    focusRequest: number;
    onClearFocus: () => void;
    onFocusCluster: (clusterId: string) => void;
    onOpenNode: (nodeId: string) => void;
    onSelectNode: (nodeId: string) => void;
    selectedNodeId: string | null;
}

function createClusterForce(): ClusterForce {
    let nodes: CanvasNode[] = [];
    const force = ((alpha: number) => {
        const strength = 0.22 * alpha;
        for (const node of nodes) {
            const x = node.x ?? node.clusterX;
            const y = node.y ?? node.clusterY;
            node.vx = (node.vx ?? 0) + (node.clusterX - x) * strength;
            node.vy = (node.vy ?? 0) + (node.clusterY - y) * strength;
        }
    }) as ClusterForce;

    force.initialize = (nextNodes) => {
        nodes = nextNodes;
    };

    return force;
}

function getEndpointNode(endpoint: string | number | CanvasNode | undefined) {
    return typeof endpoint === 'object' && endpoint !== null ? endpoint : null;
}

function getEndpointId(endpoint: string | number | CanvasNode | undefined) {
    if (typeof endpoint === 'object' && endpoint !== null) {
        return String(endpoint.id ?? '');
    }

    return endpoint == null ? '' : String(endpoint);
}

export function GraphCanvas({
    adjacencyMap,
    focusedClusterId,
    graphData,
    notePanelRef,
    searchInputRef,
    focusRequest,
    onClearFocus,
    onFocusCluster,
    onOpenNode,
    onSelectNode,
    selectedNodeId,
}: GraphCanvasProps) {
    const containerRef = useRef<HTMLDivElement>(null);
    const zoomControlsRef = useRef<HTMLDivElement>(null);
    const areaLabelBoundsRef = useRef<Array<{ id: string; bounds: GraphLabelBounds }>>([]);
    const graphRef = useRef<ForceGraphMethods<GraphVisualNode, object> | undefined>(undefined);
    const [dimensions, setDimensions] = useState({
        width: 0,
        height: 576,
    });
    const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
    const [hoveredClusterId, setHoveredClusterId] = useState<string | null>(null);

    const { theme } = useTheme((state) => state);
    const graphTheme = getGraphTheme(theme);
    const graphThemeRef = useRef(graphTheme);
    graphThemeRef.current = graphTheme;

    const selectedNodeIdRef = useRef(selectedNodeId);
    selectedNodeIdRef.current = selectedNodeId;

    const focusedClusterIdRef = useRef(focusedClusterId);
    focusedClusterIdRef.current = focusedClusterId;

    const adjacencyMapRef = useRef(adjacencyMap);
    adjacencyMapRef.current = adjacencyMap;

    const clusterByNodeId = useMemo(
        () => new Map(graphData.nodes.map((node) => [node.id, node.clusterId])),
        [graphData],
    );
    const clusterByNodeIdRef = useRef(clusterByNodeId);
    clusterByNodeIdRef.current = clusterByNodeId;

    const nodesByCluster = useMemo(() => {
        const groupedNodes = new Map<string, CanvasNode[]>();
        for (const node of graphData.nodes) {
            const clusterNodes = groupedNodes.get(node.clusterId) ?? [];
            clusterNodes.push(node);
            groupedNodes.set(node.clusterId, clusterNodes);
        }
        return groupedNodes;
    }, [graphData]);
    const nodeById = useMemo(() => new Map(graphData.nodes.map((node) => [node.id, node])), [graphData]);
    const clusterById = useMemo(() => new Map(graphData.clusters.map((cluster) => [cluster.id, cluster])), [graphData]);
    const labelPriorityNodes = useMemo(
        () =>
            [...graphData.nodes].sort(
                (first, second) =>
                    Number(second.isClusterHub) - Number(first.isClusterHub) ||
                    second.connections - first.connections ||
                    first.title.localeCompare(second.title),
            ),
        [graphData],
    );

    useEffect(() => {
        const updateDimensions = () => {
            if (!containerRef.current) {
                return;
            }

            const rect = containerRef.current.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) {
                return;
            }

            setDimensions({
                width: rect.width,
                height: rect.height,
            });
        };

        updateDimensions();

        const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(updateDimensions) : null;
        if (resizeObserver && containerRef.current) {
            resizeObserver.observe(containerRef.current);
        }

        window.addEventListener('resize', updateDimensions);
        return () => {
            resizeObserver?.disconnect();
            window.removeEventListener('resize', updateDimensions);
        };
    }, []);

    useEffect(() => {
        const graph = graphRef.current;
        if (!graph) {
            return;
        }

        graph.d3Force('center', null);
        graph.d3Force('connection-area', createClusterForce());
        graph.d3ReheatSimulation();

        return () => {
            graph.d3Force('connection-area', null);
        };
    }, [graphData]);

    const redrawGraph = useCallback(() => {
        const graph = graphRef.current;
        const zoom = graph?.zoom();
        if (typeof zoom === 'number' && Number.isFinite(zoom)) {
            graph?.zoom(zoom, 0);
        }
    }, []);

    useEffect(() => {
        redrawGraph();
        const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(redrawGraph) : null;
        if (notePanelRef.current) observer?.observe(notePanelRef.current);
        return () => observer?.disconnect();
    }, [focusedClusterId, hoveredNodeId, notePanelRef, redrawGraph, selectedNodeId, theme]);

    const fitRetryRef = useRef(0);
    const layoutSettledRef = useRef(false);
    const viewMovedByUserRef = useRef(false);
    const fitGraphRef = useRef<() => void>(() => undefined);
    const fitGraph = useCallback(() => {
        const graph = graphRef.current;
        if (!graph) {
            return;
        }
        viewMovedByUserRef.current = false;

        const prefersReducedMotion =
            typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const duration = prefersReducedMotion ? 0 : 360;
        const isMobile = window.innerWidth < 1000;
        const edgePadding = isMobile ? 20 : 32;
        const controlsRect = zoomControlsRef.current?.getBoundingClientRect();
        const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId) : undefined;
        if (selectedNode && !(Number.isFinite(selectedNode.x) && Number.isFinite(selectedNode.y))) {
            if (fitRetryRef.current < 60) {
                fitRetryRef.current += 1;
                window.requestAnimationFrame(() => fitGraphRef.current());
            }
            return;
        }
        fitRetryRef.current = 0;
        const areas = selectedNode
            ? [{ centerX: selectedNode.x, centerY: selectedNode.y, radiusX: 64, radiusY: 48 }]
            : graphData.clusters.flatMap((cluster) => {
                  if (focusedClusterId && cluster.id !== focusedClusterId) return [];
                  const nodes = nodesByCluster.get(cluster.id) ?? [];
                  return nodes.length > 0 ? [getGraphAreaShape(nodes, cluster)] : [];
              });
        const fit = getGraphViewportFit({
            areas,
            width: dimensions.width,
            height: dimensions.height,
            padding: {
                top: edgePadding + AREA_LABEL_FONT_SIZE + 6,
                right: !isMobile && controlsRect ? Math.max(edgePadding, controlsRect.width + 24) : edgePadding,
                bottom: isMobile && controlsRect ? Math.max(edgePadding, controlsRect.height + 24) : edgePadding,
                left: edgePadding,
            },
            minZoom: MIN_ZOOM,
            maxZoom: selectedNode ? 3.2 : MAX_ZOOM,
        });

        if (!fit) {
            graph.zoomToFit(duration, edgePadding);
            return;
        }

        graph.centerAt(
            selectedNode && !isMobile ? selectedNode.x + dimensions.width / (6 * fit.zoom) : fit.centerX,
            selectedNode && !isMobile ? selectedNode.y : fit.centerY,
            duration,
        );
        graph.zoom(fit.zoom, duration);
    }, [
        dimensions.height,
        dimensions.width,
        focusedClusterId,
        graphData.clusters,
        nodeById,
        nodesByCluster,
        selectedNodeId,
    ]);

    const zoomGraph = useCallback((factor: number) => {
        const graph = graphRef.current;
        if (!graph) {
            return;
        }
        viewMovedByUserRef.current = true;

        graph.zoom(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, graph.zoom() * factor)), 180);
    }, []);

    useEffect(() => {
        fitGraphRef.current = fitGraph;
    }, [fitGraph]);

    useEffect(() => {
        layoutSettledRef.current = false;
    }, [graphData]);

    useEffect(() => {
        const timeoutId = window.setTimeout(fitGraph, focusRequest > 0 || focusedClusterId || selectedNodeId ? 0 : 520);
        return () => window.clearTimeout(timeoutId);
    }, [fitGraph, focusedClusterId, focusRequest, selectedNodeId]);

    const findAreaAt = useCallback(
        (clientX: number, clientY: number) => {
            const rect = containerRef.current?.getBoundingClientRect();
            const graph = graphRef.current;
            if (!rect || !graph) return undefined;
            const x = clientX - rect.left;
            const y = clientY - rect.top;
            const label = areaLabelBoundsRef.current.find(
                ({ bounds }) =>
                    x >= bounds.left - 6 && x <= bounds.right + 6 && y >= bounds.top - 6 && y <= bounds.bottom + 6,
            );
            if (label) return label.id;
            const point = graph.screen2GraphCoords(x, y);
            const areas = graphData.clusters
                .map((cluster) => ({
                    cluster,
                    shape: getGraphAreaShape(nodesByCluster.get(cluster.id) ?? [], cluster),
                }))
                .filter(
                    ({ cluster, shape }) =>
                        (!focusedClusterId || cluster.id === focusedClusterId) &&
                        ((point.x - shape.centerX) / shape.radiusX) ** 2 +
                            ((point.y - shape.centerY) / shape.radiusY) ** 2 <=
                            1,
                )
                .sort(
                    (first, second) =>
                        first.shape.radiusX * first.shape.radiusY - second.shape.radiusX * second.shape.radiusY,
                );
            return areas[0]?.cluster.id ?? null;
        },
        [focusedClusterId, graphData.clusters, nodesByCluster],
    );

    const handleBackgroundClick = useCallback(
        (event: MouseEvent) => {
            const areaId = findAreaAt(event.clientX, event.clientY);
            if (areaId === undefined) return;
            if (areaId) onFocusCluster(areaId);
            else onClearFocus();
        },
        [findAreaAt, onClearFocus, onFocusCluster],
    );

    const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
        const next =
            event.pointerType !== 'mouse' || hoveredNodeId || focusedClusterId
                ? null
                : (findAreaAt(event.clientX, event.clientY) ?? null);
        setHoveredClusterId((current) => (current === next ? current : next));
    };

    const handleNodeClick = useCallback(
        (node: CanvasNode) => {
            if (selectedNodeIdRef.current === node.id) {
                onOpenNode(String(node.id));
                return;
            }

            onSelectNode(String(node.id));
        },
        [onOpenNode, onSelectNode],
    );

    const handleNodeHover = useCallback((node: CanvasNode | null) => {
        setHoveredNodeId(node ? String(node.id) : null);
    }, []);

    const positionNotePanel = useCallback(
        (globalScale: number): GraphLabelBounds | null => {
            const panel = notePanelRef.current;
            const node = selectedNodeIdRef.current ? nodeById.get(selectedNodeIdRef.current) : undefined;
            const graph = graphRef.current;
            if (!panel) return null;
            if (!node || window.innerWidth < 1000) {
                delete panel.dataset.offscreen;
                panel.removeAttribute('inert');
                panel.removeAttribute('aria-hidden');
                return null;
            }
            if (!graph || dimensions.width <= 0) return null;
            const point = graph.graph2ScreenCoords(node.x, node.y);
            if (!(Number.isFinite(point.x) && Number.isFinite(point.y))) return null;
            const rect = panel.getBoundingClientRect();
            const placement = getGraphCardPlacement({
                node: {
                    ...point,
                    radius:
                        getDrawnNodeRadius(node.connections, globalScale) * globalScale +
                        NODE_FOCUS_RING_OFFSET +
                        SELECTED_NODE_RING_WIDTH / 2,
                },
                card: rect,
                canvas: dimensions,
            });
            panel.style.setProperty('--graph-note-x', `${placement.x}px`);
            panel.style.setProperty('--graph-note-y', `${placement.y}px`);
            if (!placement.visible && panel.contains(document.activeElement)) {
                searchInputRef.current?.focus({ preventScroll: true });
            }
            panel.dataset.offscreen = String(!placement.visible);
            panel.toggleAttribute('inert', !placement.visible);
            if (placement.visible) panel.removeAttribute('aria-hidden');
            else panel.setAttribute('aria-hidden', 'true');
            return placement.visible
                ? {
                      left: placement.x,
                      top: placement.y,
                      right: placement.x + rect.width,
                      bottom: placement.y + rect.height,
                  }
                : null;
        },
        [dimensions, nodeById, notePanelRef, searchInputRef],
    );

    useLayoutEffect(() => {
        positionNotePanel(graphRef.current?.zoom() ?? 1);
    }, [positionNotePanel, selectedNodeId]);

    const nodeCanvasObject = useCallback(
        (node: CanvasNode, ctx: CanvasRenderingContext2D, globalScale: number) => {
            const palette = graphThemeRef.current;
            const nodeSize = getDrawnNodeRadius(node.connections, globalScale);
            const nx = node.x ?? 0;
            const ny = node.y ?? 0;

            const { isSelected, isHovered, isConnected, isDimmed } = getGraphNodeFocusState(
                { id: String(node.id), clusterId: node.clusterId },
                {
                    adjacency: adjacencyMapRef.current,
                    focusedClusterId: focusedClusterIdRef.current,
                    hoveredNodeId,
                    selectedNodeId: selectedNodeIdRef.current,
                },
            );

            ctx.beginPath();
            ctx.arc(nx, ny, nodeSize, 0, Math.PI * 2);
            ctx.fillStyle = getGraphNodeFill(theme, {
                colorIndex: node.clusterColorIndex,
                isDimmed,
            });
            ctx.fill();

            if (isDimmed) {
                return;
            }

            ctx.strokeStyle = isConnected
                ? palette.nodeConnectedStroke
                : isHovered
                  ? palette.nodeSelectedStroke
                  : palette.nodeStroke;
            ctx.lineWidth = (isSelected ? 2 : isHovered ? 1.5 : 1) / globalScale;
            ctx.stroke();

            if (isSelected || isHovered) {
                ctx.beginPath();
                ctx.arc(nx, ny, nodeSize + NODE_FOCUS_RING_OFFSET / globalScale, 0, Math.PI * 2);
                ctx.strokeStyle = palette.nodeSelectedStroke;
                ctx.lineWidth = (isSelected ? SELECTED_NODE_RING_WIDTH : 1) / globalScale;
                ctx.stroke();
            }
        },
        [hoveredNodeId, theme],
    );

    const drawNodeLabels = useCallback(
        (ctx: CanvasRenderingContext2D, globalScale: number) => {
            if (dimensions.width <= 0) return;
            const palette = graphThemeRef.current;
            const selectedId = selectedNodeIdRef.current;
            const transform = ctx.getTransform();
            const pixelRatio = ctx.canvas.width / dimensions.width;
            const toScreen = (x: number, y: number) => ({
                x: (transform.a * x + transform.e) / pixelRatio,
                y: (transform.d * y + transform.f) / pixelRatio,
            });
            const canvasRect = containerRef.current?.getBoundingClientRect();
            const obstacles: GraphLabelBounds[] = [];
            const panelBounds = positionNotePanel(globalScale);
            if (panelBounds) obstacles.push(panelBounds);
            if (canvasRect) {
                for (const element of [zoomControlsRef.current]) {
                    if (!element) continue;
                    const rect = element.getBoundingClientRect();
                    if (rect.top >= canvasRect.bottom || rect.bottom <= canvasRect.top) continue;
                    obstacles.push({
                        left: rect.left - canvasRect.left,
                        top: rect.top - canvasRect.top,
                        right: rect.right - canvasRect.left,
                        bottom: rect.bottom - canvasRect.top,
                    });
                }
            }
            const nodeBounds = graphData.nodes.map((node) => {
                const point = toScreen(node.x, node.y);
                const radius = getDrawnNodeRadius(node.connections, globalScale) * globalScale + 2;
                return {
                    left: point.x - radius,
                    top: point.y - radius,
                    right: point.x + radius,
                    bottom: point.y + radius,
                };
            });

            ctx.save();
            ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
            ctx.font = getGraphLabelFont(theme, { fontSize: AREA_LABEL_FONT_SIZE, emphasize: false });
            const areaLabels = layoutGraphAreaLabels({
                width: dimensions.width,
                height: dimensions.height,
                obstacles,
                nodes: nodeBounds,
                labels: graphData.clusters.flatMap((cluster) => {
                    const nodes = nodesByCluster.get(cluster.id) ?? [];
                    if (nodes.length === 0 || selectedId || focusedClusterIdRef.current) return [];
                    const points = nodes.map((node) => {
                        const point = toScreen(node.x ?? 0, node.y ?? 0);
                        const radius = getDrawnNodeRadius(node.connections, globalScale) * globalScale;
                        return {
                            left: point.x - radius,
                            right: point.x + radius,
                            top: point.y - radius,
                            bottom: point.y + radius,
                        };
                    });
                    const topLeft = {
                        x: Math.min(...points.map((point) => point.left)),
                        y: Math.min(...points.map((point) => point.top)),
                    };
                    const bottomRight = {
                        x: Math.max(...points.map((point) => point.right)),
                        y: Math.max(...points.map((point) => point.bottom)),
                    };
                    const hub = nodeById.get(cluster.hubNodeId);
                    const sharesHubLabel = hub && isGraphAreaHubLabel(hub, cluster);
                    const hubPoint = hub ? toScreen(hub.x, hub.y) : null;
                    const hubRadius = hub ? getDrawnNodeRadius(hub.connections, globalScale) * globalScale : 0;
                    const text = sharesHubLabel
                        ? getGraphNodeLabelText(hub.title, { globalScale, isEmphasized: true })
                        : getGraphAreaLabelText(cluster);
                    ctx.font = getGraphLabelFont(theme, {
                        fontSize: AREA_LABEL_FONT_SIZE,
                        emphasize: Boolean(sharesHubLabel),
                    });
                    return [
                        {
                            id: cluster.id,
                            text,
                            width: ctx.measureText(text).width,
                            height: AREA_LABEL_FONT_SIZE + 2,
                            area: { left: topLeft.x, top: topLeft.y, right: bottomRight.x, bottom: bottomRight.y },
                            anchor:
                                sharesHubLabel && hubPoint
                                    ? {
                                          left: hubPoint.x - hubRadius,
                                          right: hubPoint.x + hubRadius,
                                          top: hubPoint.y - hubRadius,
                                          bottom: hubPoint.y + hubRadius,
                                      }
                                    : undefined,
                            noteCount: cluster.nodeIds.length,
                        },
                    ];
                }),
            });
            areaLabelBoundsRef.current = areaLabels.map(({ id, bounds }) => ({ id, bounds }));
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            for (const label of areaLabels) {
                ctx.font = getGraphLabelFont(theme, {
                    fontSize: AREA_LABEL_FONT_SIZE,
                    emphasize: Boolean(label.anchor),
                });
                ctx.fillStyle = getGraphClusterLabelColor(theme, 0);
                ctx.fillText(
                    label.text,
                    (label.bounds.left + label.bounds.right) / 2,
                    label.bounds.top,
                    label.bounds.right - label.bounds.left,
                );
            }
            const focusOptions = {
                adjacency: adjacencyMapRef.current,
                focusedClusterId: focusedClusterIdRef.current,
                hoveredNodeId,
                selectedNodeId: selectedId,
            };
            const focusStates = new Map(
                labelPriorityNodes.map((node) => [node.id, getGraphNodeFocusState(node, focusOptions)]),
            );
            const orderedNodes: GraphVisualNode[] = [];
            const addedNodeIds = new Set<string>();
            const addNode = (node: GraphVisualNode | undefined) => {
                if (node && !addedNodeIds.has(node.id)) {
                    orderedNodes.push(node);
                    addedNodeIds.add(node.id);
                }
            };

            addNode(selectedId ? nodeById.get(selectedId) : undefined);
            addNode(hoveredNodeId ? nodeById.get(hoveredNodeId) : undefined);
            for (const node of labelPriorityNodes) {
                if (focusStates.get(node.id)?.isConnected) {
                    addNode(node);
                }
            }
            for (const node of labelPriorityNodes) {
                if (!focusStates.get(node.id)?.isDimmed) {
                    addNode(node);
                }
            }
            for (const node of labelPriorityNodes) {
                addNode(node);
            }

            const occupiedBounds = [...obstacles, ...areaLabels.map((label) => label.bounds)];
            for (const node of orderedNodes) {
                const focusState = focusStates.get(node.id);
                if (!focusState || (node.id === selectedId && notePanelRef.current)) {
                    continue;
                }

                const { isSelected, isHovered, isConnected, isDimmed } = focusState;
                if (
                    !shouldShowGraphNodeLabel(node, {
                        globalScale,
                        isConnected,
                        isHovered,
                        isSelected,
                        isInFocusedArea: node.clusterId === focusedClusterIdRef.current,
                    })
                ) {
                    continue;
                }

                const cluster = clusterById.get(node.clusterId);
                if (
                    cluster &&
                    isGraphAreaHubLabel(node, cluster) &&
                    areaLabels.some((label) => label.id === cluster.id)
                ) {
                    continue;
                }

                const isEmphasized = isSelected || isHovered || node.isClusterHub;
                const label = getGraphNodeLabelText(node.title, { globalScale, isEmphasized });
                const fontSize = isEmphasized ? 11.5 : 10.5;
                ctx.font = getGraphLabelFont(theme, { fontSize, emphasize: isEmphasized });
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';

                const textWidth = ctx.measureText(label).width;
                const horizontalPadding = 3;
                const verticalPadding = 2;
                const point = toScreen(node.x, node.y);
                const placedBounds = layoutGraphNodeLabel({
                    point,
                    radius: getDrawnNodeRadius(node.connections, globalScale) * globalScale,
                    labelWidth: textWidth + horizontalPadding * 2,
                    labelHeight: fontSize + verticalPadding * 2,
                    width: dimensions.width,
                    height: dimensions.height,
                    obstacles: occupiedBounds,
                    nodes: nodeBounds,
                    isSelected,
                });
                if (!placedBounds) {
                    continue;
                }

                occupiedBounds.push(placedBounds);
                if (cluster && isGraphAreaHubLabel(node, cluster))
                    areaLabelBoundsRef.current.push({ id: cluster.id, bounds: placedBounds });
                ctx.save();
                ctx.globalAlpha = isDimmed && !isHovered ? GRAPH_DIMMED_LABEL_OPACITY : 1;
                ctx.fillStyle = palette.labelBackground;
                ctx.fillRect(
                    placedBounds.left,
                    placedBounds.top,
                    placedBounds.right - placedBounds.left,
                    placedBounds.bottom - placedBounds.top,
                );
                ctx.fillStyle = palette.labelText;
                ctx.fillText(
                    label,
                    (placedBounds.left + placedBounds.right) / 2,
                    placedBounds.top + verticalPadding,
                    placedBounds.right - placedBounds.left - horizontalPadding * 2,
                );
                ctx.restore();
            }
            ctx.restore();
        },
        [
            clusterById,
            dimensions,
            graphData,
            hoveredNodeId,
            labelPriorityNodes,
            nodeById,
            nodesByCluster,
            notePanelRef,
            positionNotePanel,
            theme,
        ],
    );

    const linkCanvasObject = useCallback(
        (link: CanvasLink, ctx: CanvasRenderingContext2D, globalScale: number) => {
            const selectedId = selectedNodeIdRef.current;
            const focusedId = focusedClusterIdRef.current;
            const sourceId = getEndpointId(link.source);
            const targetId = getEndpointId(link.target);
            const sourceNode = getEndpointNode(link.source);
            const targetNode = getEndpointNode(link.target);

            if (!sourceNode || !targetNode) {
                return;
            }

            const isConnected = selectedId !== null && (sourceId === selectedId || targetId === selectedId);
            const isOutsideFocusedCluster =
                focusedId !== null &&
                (clusterByNodeIdRef.current.get(sourceId) !== focusedId ||
                    clusterByNodeIdRef.current.get(targetId) !== focusedId);
            const isDimmed = isOutsideFocusedCluster || (selectedId !== null && !isConnected);

            ctx.beginPath();
            ctx.moveTo(sourceNode.x ?? 0, sourceNode.y ?? 0);
            ctx.lineTo(targetNode.x ?? 0, targetNode.y ?? 0);
            ctx.strokeStyle = getGraphLinkColor(theme, { isConnected, isDimmed });
            ctx.lineWidth = (isConnected ? 2 : 0.65) / globalScale;
            ctx.stroke();
        },
        [theme],
    );

    return (
        <div
            ref={containerRef}
            className={`surface-base graph-viewport graph-canvas relative w-full max-w-full overflow-hidden ${hoveredNodeId || hoveredClusterId ? 'cursor-pointer' : 'cursor-default'}`}
            onPointerMove={handlePointerMove}
            onPointerDownCapture={(event) => {
                if (event.target instanceof HTMLCanvasElement) viewMovedByUserRef.current = true;
            }}
            onWheelCapture={(event) => {
                if (event.target instanceof HTMLCanvasElement && (event.ctrlKey || event.metaKey)) {
                    viewMovedByUserRef.current = true;
                }
            }}
            onPointerLeave={() => setHoveredClusterId(null)}
            role="region"
            aria-label="Connection map"
            aria-describedby="graph-map-areas"
            tabIndex={-1}
        >
            <p id="graph-map-areas" className="sr-only">
                {graphData.clusters
                    .map(
                        (cluster) =>
                            `${cluster.label} · ${cluster.nodeIds.length} ${cluster.nodeIds.length === 1 ? 'note' : 'notes'}`,
                    )
                    .join('; ')}
            </p>
            <div
                ref={zoomControlsRef}
                className="absolute right-3 bottom-3 z-20 flex rounded-md border border-border-subtle bg-elevated p-1 shadow-[var(--surface-shadow)] min-[1000px]:flex-col"
                role="group"
                aria-label="Graph zoom"
            >
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => zoomGraph(0.8)}
                    aria-label="Zoom out"
                >
                    <Icon.ZoomOut className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button type="button" variant="ghost" size="icon-sm" onClick={fitGraph} aria-label="Fit connection map">
                    <Icon.Crosshair className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => zoomGraph(1.25)}
                    aria-label="Zoom in"
                >
                    <Icon.ZoomIn className="h-4 w-4" aria-hidden="true" />
                </Button>
            </div>
            <div aria-hidden="true">
                <ForceGraph2D<GraphVisualNode, object>
                    ref={graphRef}
                    graphData={graphData}
                    width={dimensions.width}
                    height={dimensions.height}
                    nodeId="id"
                    nodeLabel=""
                    nodeCanvasObject={nodeCanvasObject}
                    nodePointerAreaPaint={(node: CanvasNode, color, ctx, globalScale) => {
                        ctx.beginPath();
                        ctx.arc(
                            node.x ?? 0,
                            node.y ?? 0,
                            Math.max(
                                getDrawnNodeRadius(node.connections, globalScale) + 5 / globalScale,
                                (window.innerWidth < 1000 || window.matchMedia?.('(pointer: coarse)').matches
                                    ? 20
                                    : 10) / globalScale,
                            ),
                            0,
                            2 * Math.PI,
                        );
                        ctx.fillStyle = color;
                        ctx.fill();
                    }}
                    linkCanvasObject={linkCanvasObject}
                    linkCanvasObjectMode={() => 'replace'}
                    linkDirectionalParticles={0}
                    onRenderFramePost={drawNodeLabels}
                    onZoomEnd={({ k }) => positionNotePanel(k)}
                    onEngineStop={() => {
                        if (!layoutSettledRef.current) {
                            layoutSettledRef.current = true;
                            if (
                                !viewMovedByUserRef.current &&
                                (selectedNodeIdRef.current || focusedClusterIdRef.current)
                            ) {
                                fitGraphRef.current();
                            }
                        }
                        positionNotePanel(graphRef.current?.zoom() ?? 1);
                    }}
                    onNodeClick={handleNodeClick}
                    onNodeHover={handleNodeHover}
                    onBackgroundClick={handleBackgroundClick}
                    warmupTicks={120}
                    cooldownTicks={30}
                    d3AlphaDecay={0.045}
                    d3VelocityDecay={0.32}
                    enableNodeDrag={false}
                    enableZoomInteraction={(event) => event.ctrlKey || event.metaKey}
                    enablePanInteraction={true}
                    minZoom={MIN_ZOOM}
                    maxZoom={MAX_ZOOM}
                />
            </div>
        </div>
    );
}
