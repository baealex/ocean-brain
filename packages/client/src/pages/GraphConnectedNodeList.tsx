import { useId, useState } from 'react';

import * as Icon from '~/components/icon';
import { Button, Text } from '~/components/ui';
import type { GraphVisualNode } from './graph-data';

interface GraphConnectedNodeListProps {
    nodes: GraphVisualNode[];
    onSelectNode: (nodeId: string) => void;
}

const PREVIEW_COUNT = 6;

export function GraphConnectedNodeList({ nodes, onSelectNode }: GraphConnectedNodeListProps) {
    const [isOpen, setIsOpen] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
    const listId = useId();
    const visibleNodes = isExpanded ? nodes : nodes.slice(0, PREVIEW_COUNT);

    return (
        <div className="mt-2">
            <Button
                type="button"
                variant="raised"
                size="sm"
                className="w-full"
                aria-expanded={isOpen}
                aria-controls={listId}
                onClick={() => setIsOpen((open) => !open)}
            >
                {nodes.length} {nodes.length === 1 ? 'connection' : 'connections'}
                <Icon.ChevronDown className={`size-3.5 ${isOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </Button>
            <div id={listId} hidden={!isOpen}>
                <ul id={`${listId}-notes`} className="mt-2 divide-y divide-border-subtle" aria-label="Connected notes">
                    {visibleNodes.map((node) => (
                        <li key={node.id}>
                            <button
                                type="button"
                                onClick={() => onSelectNode(node.id)}
                                className="focus-ring-soft group flex min-h-9 w-full min-w-0 items-center gap-2 rounded-sm py-2 text-left text-fg-default outline-none hover:underline max-[999px]:min-h-11"
                                title={node.title || 'Untitled'}
                            >
                                <Text as="span" variant="meta" tone="current" className="min-w-0 flex-1" truncate>
                                    {node.title || 'Untitled'}
                                </Text>
                                <Icon.ArrowRight
                                    className="h-3 w-3 shrink-0 text-fg-tertiary opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
                                    aria-hidden="true"
                                />
                            </button>
                        </li>
                    ))}
                </ul>
                {nodes.length > PREVIEW_COUNT && (
                    <Button
                        type="button"
                        variant="raised"
                        size="sm"
                        className="mt-2 w-full"
                        aria-expanded={isExpanded}
                        aria-controls={`${listId}-notes`}
                        onClick={() => setIsExpanded((expanded) => !expanded)}
                    >
                        {isExpanded ? 'Show less' : `Show all ${nodes.length}`}
                    </Button>
                )}
            </div>
        </div>
    );
}
