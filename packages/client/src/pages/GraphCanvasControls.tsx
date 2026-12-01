import { Link } from '@tanstack/react-router';
import { useLayoutEffect, useRef } from 'react';

import * as Icon from '~/components/icon';
import { Button, Text } from '~/components/ui';
import { NOTE_ROUTE } from '~/modules/url';
import { GraphConnectedNodeList } from './GraphConnectedNodeList';
import type { GraphVisualNode } from './graph-data';
import { getGraphAreaName } from './graph-labels';

interface GraphCanvasControlsProps {
    onClearSelection: () => void;
    onOpenNode: (nodeId: string) => void;
    onSelectNode: (nodeId: string) => void;
    selectedConnectedNodes: GraphVisualNode[];
    selectedNode: GraphVisualNode;
}

export function GraphCanvasControls({
    onClearSelection,
    onOpenNode,
    onSelectNode,
    selectedConnectedNodes,
    selectedNode,
}: GraphCanvasControlsProps) {
    const panelRef = useRef<HTMLElement>(null);
    const focusHeadingRef = useRef(false);
    const selectedAreaName = getGraphAreaName({
        label: selectedNode.clusterLabel,
        isIsolated: selectedNode.isIsolated,
    });
    useLayoutEffect(() => {
        if (focusHeadingRef.current) {
            panelRef.current?.querySelector<HTMLHeadingElement>('#graph-note-heading')?.focus({ preventScroll: true });
            focusHeadingRef.current = false;
        }
    }, [selectedNode.id]);

    return (
        <section
            ref={panelRef}
            aria-labelledby="graph-note-heading"
            className="rounded-lg bg-elevated p-4 shadow-[var(--surface-shadow)]"
        >
            <div className="flex min-w-0 items-start gap-2">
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
                    variant="ghost"
                    size="icon-sm"
                    onClick={onClearSelection}
                    aria-label="Deselect node"
                >
                    <Icon.Close className="size-3.5" aria-hidden="true" />
                </Button>
            </div>
            <Text as="p" variant="label" tone="tertiary" className="mt-1 flex min-w-0 items-center">
                <span className="min-w-0 truncate" title={selectedAreaName}>
                    {selectedAreaName}
                </span>
                <span className="shrink-0 whitespace-nowrap tabular-nums">
                    {' · '}
                    {selectedConnectedNodes.length} {selectedConnectedNodes.length === 1 ? 'connection' : 'connections'}
                </span>
            </Text>
            <Button
                type="button"
                variant="raised"
                size="sm"
                className="mt-3"
                onClick={() => onOpenNode(selectedNode.id)}
            >
                Open note
            </Button>
            {selectedConnectedNodes.length > 0 && (
                <GraphConnectedNodeList
                    key={selectedNode.id}
                    nodes={selectedConnectedNodes}
                    onSelectNode={(nodeId) => {
                        focusHeadingRef.current = true;
                        onSelectNode(nodeId);
                    }}
                />
            )}
        </section>
    );
}
