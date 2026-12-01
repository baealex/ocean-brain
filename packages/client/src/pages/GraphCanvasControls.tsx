import * as Popover from '@radix-ui/react-popover';
import { Link } from '@tanstack/react-router';
import classNames from 'classnames';
import { useState } from 'react';

import * as Icon from '~/components/icon';
import { Button, Text } from '~/components/ui';
import { NOTE_ROUTE } from '~/modules/url';
import { GraphConnectedNodeList } from './GraphConnectedNodeList';
import type { GraphCluster, GraphVisualNode } from './graph-data';
import { getGraphAreaName } from './graph-labels';

interface GraphAreaControlProps {
    clusters: GraphCluster[];
    focusedClusterId: string | null;
    onFocusCluster: (clusterId: string) => void;
}

interface GraphCanvasControlsProps {
    clusters: GraphCluster[];
    focusedClusterId: string | null;
    hubConnectedNodes: GraphVisualNode[];
    hubNode: GraphVisualNode | null;
    onClearSelection: () => void;
    onSelectNode: (nodeId: string) => void;
    selectedConnectedNodes: GraphVisualNode[];
    selectedNode: GraphVisualNode | null;
}

function formatConnectionCount(count: number) {
    return `${count} ${count === 1 ? 'connection' : 'connections'}`;
}

export function GraphAreaControl({ clusters, focusedClusterId, onFocusCluster }: GraphAreaControlProps) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <Popover.Root open={isOpen} onOpenChange={setIsOpen}>
            <Popover.Trigger asChild>
                <Button
                    type="button"
                    variant="raised"
                    size="lg"
                    className="shrink-0"
                    aria-label={`Explore areas ${clusters.length}`}
                >
                    Areas
                    <Text as="span" variant="label" tone="tertiary" className="tabular-nums">
                        {clusters.length}
                    </Text>
                    <Icon.ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
            </Popover.Trigger>
            <Popover.Portal>
                <Popover.Content
                    aria-label="Explore graph"
                    align="end"
                    sideOffset={8}
                    collisionPadding={12}
                    className="z-[1100] w-80 max-w-[var(--radix-popover-content-available-width)] rounded-lg bg-elevated p-2 shadow-[var(--surface-shadow)]"
                >
                    <ul className="max-h-64 overflow-y-auto overscroll-contain" aria-label="Connection areas">
                        {clusters.map((cluster) => {
                            const isFocused = focusedClusterId === cluster.id;
                            const name = `${getGraphAreaName(cluster)} · ${cluster.nodeIds.length} ${cluster.nodeIds.length === 1 ? 'note' : 'notes'}`;

                            return (
                                <li key={cluster.id}>
                                    <button
                                        type="button"
                                        aria-label={name}
                                        title={name}
                                        aria-pressed={isFocused}
                                        onClick={() => onFocusCluster(cluster.id)}
                                        className={classNames(
                                            'focus-ring-soft flex min-h-11 w-full min-w-0 items-center gap-2.5 rounded-md px-3 py-2 text-left outline-none transition-colors',
                                            isFocused
                                                ? 'bg-accent-soft-primary text-accent-primary'
                                                : 'text-fg-secondary hover:bg-hover-subtle hover:text-fg-default',
                                        )}
                                    >
                                        <span
                                            className="graph-cluster-dot h-2 w-2 shrink-0 rounded-full"
                                            data-color-index={cluster.colorIndex % 4}
                                            aria-hidden="true"
                                        />
                                        <Text as="span" variant="meta" tone="current" truncate>
                                            {cluster.label}
                                        </Text>
                                        <Text
                                            as="span"
                                            variant="label"
                                            tone="tertiary"
                                            className="ml-auto shrink-0 tabular-nums"
                                        >
                                            {cluster.nodeIds.length}
                                        </Text>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </Popover.Content>
            </Popover.Portal>
        </Popover.Root>
    );
}

export function GraphCanvasControls({
    clusters,
    focusedClusterId,
    hubConnectedNodes,
    hubNode,
    onClearSelection,
    onSelectNode,
    selectedConnectedNodes,
    selectedNode,
}: GraphCanvasControlsProps) {
    const node = selectedNode ?? hubNode;
    const connectedNodes = selectedNode ? selectedConnectedNodes : hubConnectedNodes;
    const selectedAreaName = selectedNode
        ? getGraphAreaName({ label: selectedNode.clusterLabel, isIsolated: selectedNode.isIsolated })
        : null;
    const isSelectedAreaHub = Boolean(selectedNode?.isClusterHub && !selectedNode.isIsolated);
    const focusedCluster = clusters.find((cluster) => cluster.id === focusedClusterId) ?? null;

    return (
        <>
            {node && (
                <section
                    aria-labelledby="graph-note-heading"
                    className="rounded-lg bg-elevated p-4 shadow-[var(--surface-shadow)]"
                >
                    <div className="flex min-w-0 items-start gap-3">
                        <div className="min-w-0 flex-1">
                            <Text
                                id="graph-note-heading"
                                as="h2"
                                variant="body"
                                weight="bold"
                                aria-label={
                                    selectedNode ? node.title || 'Untitled' : `Start with ${node.title || 'Untitled'}`
                                }
                            >
                                {!selectedNode && <span className="sr-only">Start with </span>}
                                <Link
                                    to={NOTE_ROUTE}
                                    params={{ id: node.id }}
                                    title={node.title || 'Untitled'}
                                    className="focus-ring-soft flex min-h-10 items-center rounded-sm outline-none hover:underline min-[1000px]:min-h-0"
                                >
                                    <span className="line-clamp-2">{node.title || 'Untitled'}</span>
                                </Link>
                            </Text>
                            {selectedNode && !isSelectedAreaHub && (
                                <Text as="p" variant="label" tone="tertiary" className="mt-1" truncate>
                                    {selectedAreaName}
                                </Text>
                            )}
                            <Text as="p" variant="label" tone="tertiary" className="mt-1 tabular-nums">
                                {formatConnectionCount(selectedNode ? connectedNodes.length : node.connections)}
                            </Text>
                        </div>
                        {selectedNode ? (
                            <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                onClick={onClearSelection}
                                aria-label="Deselect node"
                                className="shrink-0"
                            >
                                <Icon.Close className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                        ) : (
                            <button
                                type="button"
                                className="focus-ring-soft min-h-10 shrink-0 rounded-sm px-1 text-meta text-fg-secondary outline-none hover:text-fg-default hover:underline min-[1000px]:min-h-8"
                                onClick={() => onSelectNode(node.id)}
                            >
                                Select
                            </button>
                        )}
                    </div>
                    {connectedNodes.length > 0 ? (
                        <div className="mt-2">
                            <Text as="h3" variant="label" weight="bold" tone="tertiary" className="sr-only">
                                {selectedNode ? 'Follow connected notes' : 'Continue with a connected note'}
                            </Text>
                            <GraphConnectedNodeList key={node.id} nodes={connectedNodes} onSelectNode={onSelectNode} />
                        </div>
                    ) : (
                        <Text as="p" variant="label" tone="tertiary" className="mt-3">
                            No connected notes yet.
                        </Text>
                    )}
                </section>
            )}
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
