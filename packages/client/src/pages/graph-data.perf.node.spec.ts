import { describe, expect, it } from 'vitest';

import type { NoteGraph } from '~/apis/note.api';
import { createConnectionMapData } from './graph-data';

const GRAPH_NOTE_COUNT = 1_000;
const LINKED_NOTE_COUNT = 900;
const GRAPH_BUILD_BUDGET_MS = 500;

function createBenchmarkGraph(): NoteGraph {
    const nodes = Array.from({ length: GRAPH_NOTE_COUNT }, (_, index) => ({
        id: String(index + 1),
        title: `Benchmark note ${index + 1}`,
        connections: index < LINKED_NOTE_COUNT ? (index === 0 || index === LINKED_NOTE_COUNT - 1 ? 1 : 2) : 0,
        updatedAt: String(1_785_600_000_000 + index),
        tags: [{ id: `tag-${index % 12}`, name: `@area-${index % 12}` }],
    }));
    const links = Array.from({ length: LINKED_NOTE_COUNT - 1 }, (_, index) => ({
        source: String(index + 1),
        target: String(index + 2),
    }));

    return { nodes, links };
}

describe('createConnectionMapData performance', () => {
    it('packs 500 disconnected pairs quickly without overlapping areas and stays deterministic', () => {
        const graph: NoteGraph = {
            nodes: Array.from({ length: GRAPH_NOTE_COUNT }, (_, index) => ({
                id: String(index + 1),
                title: `Pair note ${index + 1}`,
                connections: 1,
                updatedAt: String(index),
                tags: [{ id: `tag-${index % 12}`, name: `@area-${index % 12}` }],
            })),
            links: Array.from({ length: 500 }, (_, index) => ({
                source: String(index * 2 + 1),
                target: String(index * 2 + 2),
            })),
        };

        const startedAt = performance.now();
        const result = createConnectionMapData(graph)!;
        const elapsedMs = performance.now() - startedAt;

        expect(elapsedMs).toBeLessThan(300);
        expect(result.nodes).toHaveLength(GRAPH_NOTE_COUNT);
        expect(result.clusters).toHaveLength(500);
        let minimumGap = Number.POSITIVE_INFINITY;
        for (const [index, cluster] of result.clusters.entries()) {
            const radius = 26 + Math.sqrt(cluster.nodeIds.length) * 10;
            for (const other of result.clusters.slice(index + 1)) {
                const otherRadius = 26 + Math.sqrt(other.nodeIds.length) * 10;
                minimumGap = Math.min(
                    minimumGap,
                    Math.hypot(cluster.x - other.x, cluster.y - other.y) - radius - otherRadius,
                );
            }
        }
        expect(minimumGap).toBeGreaterThanOrEqual(16 - 0.01);
        const reordered = createConnectionMapData({
            nodes: [...graph.nodes].reverse(),
            links: [...graph.links].reverse(),
        });
        expect(reordered?.clusters).toEqual(result.clusters);
    });

    it('builds a 1,000-note graph with isolated notes within the release budget', () => {
        const graph = createBenchmarkGraph();
        const startedAt = performance.now();
        const result = createConnectionMapData(graph);
        const elapsedMs = performance.now() - startedAt;

        expect(result?.nodes).toHaveLength(LINKED_NOTE_COUNT);
        expect(result?.isolatedNodes).toHaveLength(GRAPH_NOTE_COUNT - LINKED_NOTE_COUNT);
        expect(result?.nodes.every((node) => !node.isIsolated)).toBe(true);
        expect(elapsedMs).toBeLessThan(GRAPH_BUILD_BUDGET_MS);
    });
});
