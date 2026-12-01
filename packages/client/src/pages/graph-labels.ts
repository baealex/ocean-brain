import type { GraphCluster, GraphVisualNode } from './graph-data';

const MAX_AREA_LABEL_TITLE_LENGTH = 28;
export const GRAPH_DIMMED_LABEL_OPACITY = 0.45;

interface GraphNodeLabelVisibilityOptions {
    globalScale: number;
    isConnected?: boolean;
    isHovered?: boolean;
    isSelected?: boolean;
}

interface GraphNodeLabelTextOptions {
    globalScale: number;
    isEmphasized: boolean;
}

interface GraphNodeFocusOptions {
    adjacency: Map<string, Set<string>>;
    focusedClusterId: string | null;
    hoveredNodeId: string | null;
    selectedNodeId: string | null;
}

export interface GraphLabelBounds {
    left: number;
    top: number;
    right: number;
    bottom: number;
}

export interface GraphAreaLabel {
    id: string;
    text: string;
    width: number;
    height: number;
    area: GraphLabelBounds;
    noteCount: number;
    isSelected: boolean;
}

interface GraphAreaLabelLayoutOptions {
    labels: GraphAreaLabel[];
    width: number;
    height: number;
    obstacles: GraphLabelBounds[];
    nodes: GraphLabelBounds[];
}

export function layoutGraphAreaLabels({ labels, width, height, obstacles, nodes }: GraphAreaLabelLayoutOptions) {
    const placed: Array<GraphAreaLabel & { bounds: GraphLabelBounds }> = [];
    const margin = 8;
    const gap = 6;
    const ordered = [...labels].sort(
        (first, second) =>
            Number(second.isSelected) - Number(first.isSelected) ||
            second.noteCount - first.noteCount ||
            first.id.localeCompare(second.id),
    );

    if (width <= margin * 2 || height <= margin * 2) return placed;

    for (const label of ordered) {
        const labelWidth = Math.min(label.width, width - margin * 2);
        const center = clampGraphLabelCenter(
            (label.area.left + label.area.right) / 2,
            labelWidth,
            margin,
            width - margin,
        );
        const above = label.area.top - gap - label.height;
        const candidates = [{ x: center - labelWidth / 2, y: above }];

        for (const obstacle of obstacles) {
            if (
                !doGraphLabelBoundsOverlap(
                    {
                        left: center - labelWidth / 2,
                        top: above,
                        right: center + labelWidth / 2,
                        bottom: above + label.height,
                    },
                    obstacle,
                    4,
                )
            )
                continue;
            candidates.push({ x: obstacle.right + gap, y: above }, { x: obstacle.left - gap - labelWidth, y: above });
        }

        if (label.isSelected) {
            candidates.push({ x: center - labelWidth / 2, y: label.area.bottom + gap });
            for (let y = margin; y + label.height <= height - margin; y += label.height + gap) {
                candidates.push(
                    { x: center - labelWidth / 2, y },
                    { x: margin, y },
                    { x: width - margin - labelWidth, y },
                );
            }
        }

        for (const candidate of candidates) {
            const bounds = {
                left: candidate.x,
                top: candidate.y,
                right: candidate.x + labelWidth,
                bottom: candidate.y + label.height,
            };
            if (
                bounds.left < margin ||
                bounds.right > width - margin ||
                bounds.top < margin ||
                bounds.bottom > height - margin
            ) {
                continue;
            }
            if (
                [...obstacles, ...nodes, ...placed.map((item) => item.bounds)].some((other) =>
                    doGraphLabelBoundsOverlap(bounds, other, 4),
                )
            ) {
                continue;
            }

            placed.push({ ...label, bounds });
            break;
        }
    }

    return placed;
}

export function shouldShowGraphNodeLabel(
    node: GraphVisualNode,
    { globalScale, isConnected = false, isHovered = false, isSelected = false }: GraphNodeLabelVisibilityOptions,
) {
    if (isSelected || isHovered || isConnected) {
        return true;
    }

    if (node.isClusterHub) {
        return globalScale >= 1.6;
    }

    if (globalScale >= 4.2) {
        return true;
    }

    if (globalScale >= 3.2) {
        return node.connections >= 3;
    }

    return globalScale >= 2.4 && node.connections >= 8;
}

export function getGraphNodeFocusState(
    node: Pick<GraphVisualNode, 'id' | 'clusterId'>,
    { adjacency, focusedClusterId, hoveredNodeId, selectedNodeId }: GraphNodeFocusOptions,
) {
    const isSelected = selectedNodeId === node.id;
    const isHovered = hoveredNodeId === node.id;
    const isConnected = selectedNodeId ? (adjacency.get(selectedNodeId)?.has(node.id) ?? false) : false;
    const isOutsideFocusedArea = focusedClusterId !== null && focusedClusterId !== node.clusterId;
    const isDimmed = isOutsideFocusedArea || (selectedNodeId !== null && !isSelected && !isConnected);

    return { isSelected, isHovered, isConnected, isDimmed };
}

function truncateLabel(text: string, maxLength: number) {
    const characters = Array.from(text);
    return characters.length <= maxLength ? text : `${characters.slice(0, maxLength - 1).join('')}…`;
}

export function getGraphAreaName(cluster: Pick<GraphCluster, 'label' | 'isIsolated'>) {
    return cluster.isIsolated ? cluster.label : `${cluster.label} area`;
}

export function getGraphAreaLabelText(cluster: Pick<GraphCluster, 'label'>) {
    return truncateLabel(cluster.label.trim() || 'Untitled', MAX_AREA_LABEL_TITLE_LENGTH);
}

export function clampGraphLabelCenter(center: number, labelWidth: number, start: number, end: number) {
    if (end - start <= labelWidth) {
        return (start + end) / 2;
    }

    return Math.min(end - labelWidth / 2, Math.max(start + labelWidth / 2, center));
}

export function getGraphNodeLabelText(title: string, { globalScale, isEmphasized }: GraphNodeLabelTextOptions) {
    const normalizedTitle = title.trim() || 'Untitled';
    const maxLength = isEmphasized
        ? globalScale < 3.2
            ? 32
            : 48
        : globalScale < 3.2
          ? 24
          : globalScale < 4.2
            ? 36
            : 48;

    return truncateLabel(normalizedTitle, maxLength);
}

export function doGraphLabelBoundsOverlap(first: GraphLabelBounds, second: GraphLabelBounds, gap = 0) {
    return (
        first.left < second.right + gap &&
        first.right + gap > second.left &&
        first.top < second.bottom + gap &&
        first.bottom + gap > second.top
    );
}
