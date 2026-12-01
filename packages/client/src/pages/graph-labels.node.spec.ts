import { describe, expect, it } from 'vitest';

import type { GraphVisualNode } from './graph-data';
import {
    clampGraphLabelCenter,
    doGraphLabelBoundsOverlap,
    type GraphAreaLabel,
    getGraphAreaLabelText,
    getGraphAreaName,
    getGraphNodeFocusState,
    getGraphNodeLabelText,
    isGraphAreaHubLabel,
    layoutGraphAreaLabels,
    layoutGraphNodeLabel,
    shouldShowGraphNodeLabel,
} from './graph-labels';

const createNode = (overrides: Partial<GraphVisualNode> = {}): GraphVisualNode => ({
    id: '1',
    title: 'A connected thought',
    connections: 1,
    updatedAt: '1',
    tags: [],
    clusterId: 'cluster:1',
    clusterLabel: 'A connected thought',
    clusterColorIndex: 0,
    clusterX: 0,
    clusterY: 0,
    isClusterHub: false,
    isIsolated: false,
    x: 0,
    y: 0,
    ...overrides,
});

describe('screen-space area label layout', () => {
    const label = (overrides: Partial<GraphAreaLabel> = {}): GraphAreaLabel => ({
        id: 'large',
        text: 'Knowledge management',
        width: 160,
        height: 14,
        area: { left: 100, top: 150, right: 240, bottom: 280 },
        noteCount: 30,
        isSelected: false,
        ...overrides,
    });
    const viewport = { width: 358, height: 506, obstacles: [], nodes: [] };

    it('keeps the larger area label when zoomed-out labels overlap, regardless of input order', () => {
        const large = label();
        const small = label({ id: 'small', noteCount: 3, area: { left: 30, top: 145, right: 90, bottom: 180 } });
        for (const labels of [
            [small, large],
            [large, small],
        ]) {
            expect(layoutGraphAreaLabels({ ...viewport, labels }).map((item) => item.id)).toEqual(['large']);
        }
    });

    it('places a shared hub title beside the hub and falls back above the halo if crowded', () => {
        const hub = label({ anchor: { left: 160, top: 190, right: 180, bottom: 210 } });
        const beside = layoutGraphAreaLabels({ ...viewport, labels: [hub] });
        expect(beside[0].bounds.top).toBe(216);
        const crowded = layoutGraphAreaLabels({
            ...viewport,
            labels: [hub],
            nodes: [{ left: 100, top: 170, right: 240, bottom: 250 }],
        });
        expect(crowded[0].bounds.bottom).toBe(hub.area.top - 6);
    });

    it('gives a selected smaller area priority and leaves a gap above its nodes', () => {
        const selected = label({ id: 'selected', isSelected: true, noteCount: 2 });
        const placed = layoutGraphAreaLabels({
            ...viewport,
            labels: [label(), selected],
            nodes: [{ left: 160, top: 150, right: 180, bottom: 170 }],
        });
        expect(placed.map((item) => item.id)).toEqual(['selected']);
        expect(placed[0].bounds.bottom).toBe(selected.area.top - 6);
    });

    it('moves the full label past a floating panel instead of letting its start be covered', () => {
        const panel = { left: 16, top: 16, right: 296, bottom: 370 };
        const placed = layoutGraphAreaLabels({
            ...viewport,
            width: 1104,
            labels: [label()],
            obstacles: [panel],
        });
        expect(placed).toHaveLength(1);
        expect(placed[0].bounds.left).toBeGreaterThan(panel.right);
        expect(doGraphLabelBoundsOverlap(placed[0].bounds, panel)).toBe(false);
    });

    it('hides a covered label if neither side of the panel has room', () => {
        expect(
            layoutGraphAreaLabels({
                ...viewport,
                labels: [label()],
                obstacles: [{ left: 16, top: 16, right: 296, bottom: 370 }],
            }),
        ).toEqual([]);
    });

    it('keeps the selected label visible below its area when an expanded panel covers the top', () => {
        const panel = { left: 16, top: 16, right: 296, bottom: 370 };
        const selected = label({ isSelected: true, area: { left: 100, top: 150, right: 240, bottom: 390 } });
        const placed = layoutGraphAreaLabels({ ...viewport, labels: [selected], obstacles: [panel] });
        expect(placed).toHaveLength(1);
        expect(placed[0].bounds.top).toBe(selected.area.bottom + 6);
        expect(doGraphLabelBoundsOverlap(placed[0].bounds, panel)).toBe(false);
    });

    it('hides labels that would touch another area’s nodes or the zoom controls', () => {
        const occupied = { left: 100, top: 125, right: 240, bottom: 145 };
        expect(layoutGraphAreaLabels({ ...viewport, labels: [label()], nodes: [occupied] })).toEqual([]);
        expect(layoutGraphAreaLabels({ ...viewport, labels: [label()], obstacles: [occupied] })).toEqual([]);
    });

    it('docks an offscreen selected label inside the viewport without overlapping nodes', () => {
        const placed = layoutGraphAreaLabels({
            ...viewport,
            labels: [label({ isSelected: true, area: { left: -100, top: -60, right: 40, bottom: 300 } })],
            nodes: [{ left: 0, top: 300, right: 160, bottom: 350 }],
        });
        expect(placed).toHaveLength(1);
        expect(placed[0].bounds.left).toBeGreaterThanOrEqual(8);
        expect(placed[0].bounds.top).toBeGreaterThanOrEqual(8);
    });
});

describe('selected note label placement', () => {
    const options = {
        point: { x: 100, y: 100 },
        radius: 12,
        labelWidth: 100,
        labelHeight: 16,
        width: 358,
        height: 506,
        obstacles: [],
        nodes: [],
        isSelected: true,
    };

    it('moves the selected label around a card and crowded nodes instead of hiding it', () => {
        const panel = { left: 16, top: 16, right: 296, bottom: 300 };
        const bounds = layoutGraphNodeLabel({
            ...options,
            obstacles: [panel],
            nodes: [{ left: 0, top: 0, right: 358, bottom: 350 }],
        });
        expect(bounds).toBeDefined();
        expect(doGraphLabelBoundsOverlap(bounds!, panel)).toBe(false);
        expect(bounds!.top).toBeGreaterThan(350);
    });

    it('keeps the selected label beside its note when only other notes are in the way', () => {
        const crowded = { left: 0, top: 0, right: 358, bottom: 506 };
        const bounds = layoutGraphNodeLabel({ ...options, obstacles: [], nodes: [crowded] });
        expect(bounds).toBeDefined();
        expect(bounds!.top).toBeLessThanOrEqual(100 + 12 + 6);
        expect(bounds!.bottom).toBeGreaterThanOrEqual(100 - 12 - 6);
    });

    it('keeps the selected label even when every position collides, while ordinary labels may hide', () => {
        const occupied = { left: 0, top: 0, right: 358, bottom: 506 };
        expect(
            layoutGraphNodeLabel({ ...options, obstacles: [occupied], nodes: [occupied], isSelected: false }),
        ).toBeUndefined();
        const bounds = layoutGraphNodeLabel({ ...options, obstacles: [occupied], nodes: [occupied] });
        expect(bounds).toBeDefined();
        expect(bounds!.left).toBeGreaterThanOrEqual(8);
        expect(bounds!.right).toBeLessThanOrEqual(350);
        expect(bounds!.top).toBeGreaterThanOrEqual(8);
        expect(bounds!.bottom).toBeLessThanOrEqual(498);
    });
});

describe('graph zoom labels', () => {
    it.each([
        { note: 'an area hub', node: { isClusterHub: true }, globalScale: 0.3, expected: true },
        { note: 'an area hub', node: { isClusterHub: true }, globalScale: 2, expected: true },
        { note: 'a well-linked note', node: { connections: 9 }, globalScale: 2, expected: false },
        { note: 'a well-linked note', node: { connections: 9 }, globalScale: 3.5, expected: true },
        { note: 'a linked note', node: { connections: 3 }, globalScale: 2, expected: false },
        { note: 'a linked note', node: { connections: 3 }, globalScale: 3.5, expected: true },
        { note: 'a leaf note', node: { connections: 1 }, globalScale: 3.5, expected: false },
        { note: 'a leaf note', node: { connections: 1 }, globalScale: 5, expected: true },
    ])('labels $note at zoom $globalScale: $expected', ({ node, globalScale, expected }) => {
        expect(shouldShowGraphNodeLabel(createNode(node), { globalScale })).toBe(expected);
    });

    it.each([
        { state: 'in the focused area', options: { isInFocusedArea: true } },
        { state: 'selected', options: { isSelected: true } },
        { state: 'hovered', options: { isHovered: true } },
        { state: 'directly connected to the selection', options: { isConnected: true } },
    ])('labels a $state note even when zoomed out', ({ options }) => {
        expect(shouldShowGraphNodeLabel(createNode(), { globalScale: 0.5, ...options })).toBe(true);
    });

    it('shares the area label with its hub only when their full normalized titles match', () => {
        const hub = createNode({ title: ' 가계부 — 11월 ', isClusterHub: true });
        expect(isGraphAreaHubLabel(hub, { label: '가계부 — 11월' })).toBe(true);
        expect(isGraphAreaHubLabel(hub, { label: 'Personal finances' })).toBe(false);
        expect(isGraphAreaHubLabel({ ...hub, isClusterHub: false }, { label: hub.title })).toBe(false);
        expect(isGraphAreaHubLabel({ ...hub, title: '' }, { label: ' ' })).toBe(true);
        const prefix = '같은 제목'.repeat(10);
        expect(isGraphAreaHubLabel({ ...hub, title: `${prefix} 하나` }, { label: `${prefix} 둘` })).toBe(false);
    });

    it('shortens long canvas labels without breaking unicode characters', () => {
        const title = '🌊'.repeat(30);
        const label = getGraphNodeLabelText(title, { globalScale: 2.5, isEmphasized: false });

        expect(label.endsWith('…')).toBe(true);
        expect(Array.from(label.slice(0, -1)).every((character) => character === '🌊')).toBe(true);
        expect(Array.from(label).length).toBeLessThan(30);
        expect(getGraphNodeLabelText('', { globalScale: 5, isEmphasized: false })).toBe('Untitled');
    });

    it('detects label collisions with a scale-aware gap', () => {
        const first = { left: 0, top: 0, right: 20, bottom: 10 };

        expect(doGraphLabelBoundsOverlap(first, { left: 18, top: 2, right: 30, bottom: 8 }, 0)).toBe(true);
        expect(doGraphLabelBoundsOverlap(first, { left: 22, top: 0, right: 30, bottom: 10 }, 1)).toBe(false);
        expect(doGraphLabelBoundsOverlap(first, { left: 22, top: 0, right: 30, bottom: 10 }, 3)).toBe(true);
    });
});

describe('graph focus states', () => {
    const adjacency = new Map([
        ['1', new Set(['2'])],
        ['2', new Set(['1'])],
    ]);
    const baseOptions = { adjacency, focusedClusterId: null, hoveredNodeId: null, selectedNodeId: null };

    it.each([
        { note: 'any note without a selection or focused area', node: {}, options: {}, isDimmed: false },
        { note: 'the selected note', node: { id: '1' }, options: { selectedNodeId: '1' }, isDimmed: false },
        { note: 'a direct connection', node: { id: '2' }, options: { selectedNodeId: '1' }, isDimmed: false },
        { note: 'an unrelated note', node: { id: '3' }, options: { selectedNodeId: '1' }, isDimmed: true },
        {
            note: 'a note in the focused area',
            node: { clusterId: 'cluster:1' },
            options: { focusedClusterId: 'cluster:1' },
            isDimmed: false,
        },
        {
            note: 'a note outside the focused area',
            node: { clusterId: 'cluster:2' },
            options: { focusedClusterId: 'cluster:1' },
            isDimmed: true,
        },
    ])('fades $note: $isDimmed', ({ node, options, isDimmed }) => {
        expect(getGraphNodeFocusState(createNode(node), { ...baseOptions, ...options }).isDimmed).toBe(isDimmed);
    });
});

describe('graph area names', () => {
    it.each([
        { area: 'a linked area', cluster: { label: 'Graph ideas', isIsolated: false }, expected: 'Graph ideas area' },
        { area: 'unlinked notes', cluster: { label: 'Unlinked notes', isIsolated: true }, expected: 'Unlinked notes' },
    ])('names $area as $expected', ({ cluster, expected }) => {
        expect(getGraphAreaName(cluster)).toBe(expected);
    });

    it.each([
        { position: 'past the left edge', center: 10, expected: 58 },
        { position: 'inside the canvas', center: 150, expected: 150 },
        { position: 'past the right edge', center: 290, expected: 242 },
    ])('keeps a 100px area label $position within the canvas', ({ center, expected }) => {
        expect(clampGraphLabelCenter(center, 100, 8, 292)).toBe(expected);
    });

    it('keeps area labels to the hub title while shortening long unicode titles', () => {
        expect(getGraphAreaLabelText({ label: 'Graph ideas' })).toBe('Graph ideas');
        expect(getGraphAreaLabelText({ label: '🌊'.repeat(30) })).toBe(`${'🌊'.repeat(27)}…`);
        expect(getGraphAreaLabelText({ label: ' ' })).toBe('Untitled');
    });
});
