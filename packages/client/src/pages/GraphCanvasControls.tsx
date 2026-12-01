import { Link } from '@tanstack/react-router';
import { useLayoutEffect, useRef } from 'react';

import * as Icon from '~/components/icon';
import { Button, Text } from '~/components/ui';
import { NOTE_ROUTE } from '~/modules/url';
import { GraphConnectedNodeList } from './GraphConnectedNodeList';
import type { GraphCluster, GraphVisualNode } from './graph-data';
import { getGraphAreaName } from './graph-labels';

interface GraphCanvasControlsProps {
    clusters: GraphCluster[];
    focusedClusterId: string | null;
    areaNodes: GraphVisualNode[];
    onClearSelection: () => void;
    onClearFocus: () => void;
    onFocusCluster: (clusterId: string) => void;
    onOpenNode: (nodeId: string) => void;
    onSelectNode: (nodeId: string) => void;
    selectedConnectedNodes: GraphVisualNode[];
    selectedNode: GraphVisualNode | null;
}

const panelRowClass =
    'focus-ring-soft flex min-h-11 w-full min-w-0 items-center gap-3 rounded-sm py-2 text-left outline-none hover:underline';

export function GraphCanvasControls({
    clusters,
    focusedClusterId,
    areaNodes,
    onClearSelection,
    onClearFocus,
    onFocusCluster,
    onOpenNode,
    onSelectNode,
    selectedConnectedNodes,
    selectedNode,
}: GraphCanvasControlsProps) {
    const panelRef = useRef<HTMLElement>(null);
    const focusHeadingRef = useRef(false);
    useLayoutEffect(() => {
        if (focusHeadingRef.current) {
            panelRef.current?.querySelector<HTMLHeadingElement>('#graph-note-heading')?.focus({ preventScroll: true });
            focusHeadingRef.current = false;
        }
    }, [focusedClusterId, selectedNode?.id]);
    const movePanel = (action: () => void) => {
        focusHeadingRef.current = true;
        action();
    };
    const selectPanelNode = (nodeId: string) => movePanel(() => onSelectNode(nodeId));
    const selectedAreaName = selectedNode
        ? getGraphAreaName({ label: selectedNode.clusterLabel, isIsolated: selectedNode.isIsolated })
        : null;
    const isSelectedAreaHub = Boolean(selectedNode?.isClusterHub && !selectedNode.isIsolated);
    const focusedCluster = clusters.find((cluster) => cluster.id === focusedClusterId) ?? null;
    const orderedClusters = [...clusters].sort(
        (first, second) => second.nodeIds.length - first.nodeIds.length || first.label.localeCompare(second.label),
    );

    return (
        <>
            <section
                ref={panelRef}
                aria-labelledby="graph-note-heading"
                className="rounded-lg bg-elevated p-4 shadow-[var(--surface-shadow)]"
            >
                {(selectedNode || focusedCluster) && (
                    <Button
                        type="button"
                        variant="raised"
                        size="sm"
                        className="mb-3"
                        onClick={() => movePanel(onClearFocus)}
                    >
                        <Icon.ChevronLeft className="size-3.5" aria-hidden="true" />
                        All areas
                    </Button>
                )}
                {selectedNode ? (
                    <>
                        <div className="flex min-w-0 flex-wrap items-start gap-2">
                            <Text
                                id="graph-note-heading"
                                as="h2"
                                tabIndex={-1}
                                variant="body"
                                weight="bold"
                                className="focus-ring-soft min-w-0 flex-1 rounded-sm outline-none"
                            >
                                <Link
                                    to={NOTE_ROUTE}
                                    params={{ id: selectedNode.id }}
                                    title={selectedNode.title || 'Untitled'}
                                    className="focus-ring-soft flex min-h-10 items-center rounded-sm outline-none hover:underline"
                                >
                                    <span className="line-clamp-2">{selectedNode.title || 'Untitled'}</span>
                                </Link>
                            </Text>
                            <Button
                                type="button"
                                variant="raised"
                                size="sm"
                                onClick={() => onOpenNode(selectedNode.id)}
                            >
                                Open note
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={() => movePanel(onClearSelection)}
                                aria-label="Deselect node"
                            >
                                <Icon.Close className="size-3.5" aria-hidden="true" />
                            </Button>
                        </div>
                        {!isSelectedAreaHub && (
                            <Text as="p" variant="label" tone="tertiary" className="mt-1" truncate>
                                {selectedAreaName}
                            </Text>
                        )}
                        <Text as="p" variant="label" tone="tertiary" className="mt-1 tabular-nums">
                            {selectedConnectedNodes.length}{' '}
                            {selectedConnectedNodes.length === 1 ? 'connection' : 'connections'}
                        </Text>
                        {selectedConnectedNodes.length > 0 ? (
                            <div className="mt-2">
                                <Text as="h3" className="sr-only">
                                    Follow connected notes
                                </Text>
                                <GraphConnectedNodeList
                                    key={selectedNode.id}
                                    nodes={selectedConnectedNodes}
                                    onSelectNode={selectPanelNode}
                                />
                            </div>
                        ) : (
                            <Text as="p" variant="label" tone="tertiary" className="mt-3">
                                No connected notes yet.
                            </Text>
                        )}
                    </>
                ) : focusedCluster ? (
                    <>
                        <Text
                            id="graph-note-heading"
                            as="h2"
                            tabIndex={-1}
                            variant="body"
                            weight="bold"
                            className="focus-ring-soft rounded-sm outline-none"
                        >
                            {getGraphAreaName(focusedCluster)}
                        </Text>
                        <Text as="p" variant="label" tone="tertiary" className="mt-1 tabular-nums">
                            {areaNodes.length} {areaNodes.length === 1 ? 'note' : 'notes'}
                        </Text>
                        <ul aria-label="Area notes" className="mt-3 divide-y divide-border-subtle">
                            {areaNodes.map((node) => (
                                <li key={node.id}>
                                    <button
                                        type="button"
                                        onClick={() => selectPanelNode(node.id)}
                                        className={panelRowClass}
                                    >
                                        <Text as="span" variant="meta" className="min-w-0 flex-1" truncate>
                                            {node.title || 'Untitled'}
                                        </Text>
                                        <Text
                                            as="span"
                                            variant="label"
                                            tone="tertiary"
                                            className="shrink-0 tabular-nums"
                                        >
                                            {node.connections}
                                            <span className="sr-only"> connections</span>
                                        </Text>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : (
                    <>
                        <Text
                            id="graph-note-heading"
                            as="h2"
                            tabIndex={-1}
                            variant="body"
                            weight="bold"
                            className="focus-ring-soft rounded-sm outline-none"
                        >
                            Explore areas
                        </Text>
                        <ul className="mt-2 divide-y divide-border-subtle" aria-label="Connection areas">
                            {orderedClusters.map((cluster) => (
                                <li key={cluster.id}>
                                    <button
                                        type="button"
                                        aria-label={`${getGraphAreaName(cluster)} · ${cluster.nodeIds.length} ${cluster.nodeIds.length === 1 ? 'note' : 'notes'}`}
                                        onClick={() => movePanel(() => onFocusCluster(cluster.id))}
                                        className={panelRowClass}
                                    >
                                        <Text as="span" variant="meta" className="min-w-0 flex-1" truncate>
                                            {cluster.label}
                                        </Text>
                                        <Text
                                            as="span"
                                            variant="label"
                                            tone="tertiary"
                                            className="shrink-0 tabular-nums"
                                        >
                                            {cluster.nodeIds.length} {cluster.nodeIds.length === 1 ? 'note' : 'notes'}
                                        </Text>
                                    </button>
                                </li>
                            ))}
                            {orderedClusters.length === 0 && (
                                <li className="py-3 text-meta text-fg-tertiary">No connected areas yet.</li>
                            )}
                        </ul>
                    </>
                )}
            </section>
            <Text as="p" role="status" aria-live="polite" className="sr-only">
                {selectedNode
                    ? `${selectedNode.title || 'Untitled'} selected ${isSelectedAreaHub ? 'as the center of its area' : `in ${selectedAreaName}`}, with ${selectedConnectedNodes.length} direct connections.`
                    : focusedCluster
                      ? `${getGraphAreaName(focusedCluster)} highlighted.`
                      : `${clusters.length} connection areas available.`}
            </Text>
        </>
    );
}
