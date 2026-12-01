import type { GraphCluster, GraphVisualNode } from './graph-data';

const MAX_AREA_LABEL_TITLE_LENGTH = 28;
export const GRAPH_DIMMED_LABEL_OPACITY = 0.45;

interface GraphNodeLabelVisibilityOptions {
    globalScale: number;
    isConnected?: boolean;
    isHovered?: boolean;
    isSelected?: boolean;
    isInFocusedArea?: boolean;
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
    anchor?: GraphLabelBounds;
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
        const anchorCenter = label.anchor
            ? clampGraphLabelCenter((label.anchor.left + label.anchor.right) / 2, labelWidth, margin, width - margin)
            : center;
        const candidates = label.anchor
            ? [
                  { x: anchorCenter - labelWidth / 2, y: label.anchor.bottom + gap },
                  { x: anchorCenter - labelWidth / 2, y: label.anchor.top - gap - label.height },
                  { x: center - labelWidth / 2, y: above },
              ]
            : [{ x: center - labelWidth / 2, y: above }];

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

interface GraphNodeLabelLayoutOptions {
    point: { x: number; y: number };
    radius: number;
    labelWidth: number;
    labelHeight: number;
    width: number;
    height: number;
    obstacles: GraphLabelBounds[];
    nodes: GraphLabelBounds[];
    isSelected: boolean;
}

export function layoutGraphNodeLabel({
    point,
    radius,
    labelWidth,
    labelHeight,
    width,
    height,
    obstacles,
    nodes,
    isSelected,
}: GraphNodeLabelLayoutOptions) {
    const margin = 8;
    const drawnWidth = Math.min(labelWidth, Math.max(1, width - margin * 2));
    const boundsAt = (x: number, y: number): GraphLabelBounds => ({
        left: x,
        top: y,
        right: x + drawnWidth,
        bottom: y + labelHeight,
    });
    const candidates = [
        boundsAt(point.x - drawnWidth / 2, point.y + radius + 6),
        boundsAt(point.x - drawnWidth / 2, point.y - radius - 6 - labelHeight),
    ];
    const insideViewport = (bounds: GraphLabelBounds) =>
        bounds.left >= margin &&
        bounds.right <= width - margin &&
        bounds.top >= margin &&
        bounds.bottom <= height - margin;
    const avoids = (bounds: GraphLabelBounds, occupied: GraphLabelBounds[]) =>
        !occupied.some((other) => doGraphLabelBoundsOverlap(bounds, other, 2));

    const occupied = [...obstacles, ...nodes];
    if (!isSelected) return candidates.find((bounds) => insideViewport(bounds) && avoids(bounds, occupied));

    const sideY = point.y - labelHeight / 2;
    candidates.push(boundsAt(point.x + radius + 6, sideY), boundsAt(point.x - radius - 6 - drawnWidth, sideY));
    const rowX = clampGraphLabelCenter(point.x, drawnWidth, margin, width - margin) - drawnWidth / 2;
    const rows: GraphLabelBounds[] = [];
    for (let y = margin; y + labelHeight <= height - margin; y += labelHeight + 6) {
        rows.push(boundsAt(rowX, y), boundsAt(margin, y), boundsAt(width - margin - drawnWidth, y));
    }
    const fits = (bounds: GraphLabelBounds, blocked: GraphLabelBounds[]) =>
        insideViewport(bounds) && avoids(bounds, blocked);

    return (
        candidates.find((bounds) => fits(bounds, occupied)) ??
        candidates.find((bounds) => fits(bounds, obstacles)) ??
        rows.find((bounds) => fits(bounds, occupied)) ??
        rows.find((bounds) => fits(bounds, obstacles)) ??
        boundsAt(rowX, Math.max(margin, Math.min(height - margin - labelHeight, point.y + radius + 6)))
    );
}

export function shouldShowGraphNodeLabel(
    node: GraphVisualNode,
    {
        globalScale,
        isConnected = false,
        isHovered = false,
        isSelected = false,
        isInFocusedArea = false,
    }: GraphNodeLabelVisibilityOptions,
) {
    if (isSelected || isHovered || isConnected || isInFocusedArea) {
        return true;
    }

    if (node.isClusterHub) {
        return true;
    }

    if (globalScale >= 4.2) {
        return true;
    }

    if (globalScale >= 3.2) {
        return node.connections >= 3;
    }

    return globalScale >= 2.4 && node.connections >= 8;
}

export function isGraphAreaHubLabel(
    node: Pick<GraphVisualNode, 'isClusterHub' | 'title'>,
    cluster: Pick<GraphCluster, 'label'>,
) {
    return node.isClusterHub && (node.title.trim() || 'Untitled') === (cluster.label.trim() || 'Untitled');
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
