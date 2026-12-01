import classNames from 'classnames';
import { useEffect, useId, useMemo, useRef, useState } from 'react';

import * as Icon from '~/components/icon';
import { Input, Text } from '~/components/ui';
import { filterGraphNodes, type GraphVisualNode } from './graph-data';
import { getGraphAreaName } from './graph-labels';

interface GraphNoteSearchProps {
    nodes: GraphVisualNode[];
    onSelectNode: (nodeId: string) => void;
}

export function GraphNoteSearch({ nodes, onSelectNode }: GraphNoteSearchProps) {
    const [query, setQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const listId = useId();
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const matches = useMemo(() => filterGraphNodes(nodes, query).slice(0, 8), [nodes, query]);
    const activeOption = isOpen ? matches[activeIndex] : undefined;
    const chooseNode = (node: GraphVisualNode) => {
        onSelectNode(node.id);
        setQuery(node.title || 'Untitled');
        setIsOpen(false);
    };

    useEffect(() => {
        if (activeOption) optionRefs.current[activeIndex]?.scrollIntoView?.({ block: 'nearest' });
    }, [activeIndex, activeOption]);

    return (
        <div
            className="graph-note-search relative w-full min-w-0 min-[640px]:w-72 min-[640px]:shrink-0"
            onBlur={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false);
            }}
        >
            <Icon.Search
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 left-3.5 size-4 text-fg-tertiary"
            />
            <Input
                variant="raised"
                size="lg"
                role="combobox"
                aria-label="Find a note"
                placeholder="Find a note"
                aria-autocomplete="list"
                aria-expanded={isOpen}
                aria-controls={listId}
                aria-activedescendant={activeOption ? `${listId}-${activeOption.id}` : undefined}
                autoComplete="off"
                value={query}
                onFocus={() => setIsOpen(true)}
                onChange={(event) => {
                    setQuery(event.target.value);
                    setActiveIndex(0);
                    setIsOpen(true);
                }}
                onKeyDown={(event) => {
                    if (event.nativeEvent.isComposing) return;
                    if (event.key === 'Escape') {
                        event.preventDefault();
                        setIsOpen(false);
                    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                        event.preventDefault();
                        setIsOpen(true);
                        setActiveIndex((index) => {
                            if (!matches.length) return 0;
                            if (!isOpen) return event.key === 'ArrowDown' ? 0 : matches.length - 1;
                            return (index + (event.key === 'ArrowDown' ? 1 : -1) + matches.length) % matches.length;
                        });
                    } else if (event.key === 'Enter' && activeOption) {
                        event.preventDefault();
                        chooseNode(activeOption);
                    }
                }}
            />
            {isOpen && (
                <div className="absolute top-full right-0 left-0 z-30 mt-2 rounded-lg bg-elevated p-1 shadow-[var(--surface-shadow)]">
                    <ul id={listId} role="listbox" aria-label="Matching notes" className="max-h-80 overflow-y-auto">
                        {matches.map((node, index) => (
                            <li key={node.id} role="presentation">
                                <button
                                    ref={(element) => {
                                        optionRefs.current[index] = element;
                                    }}
                                    id={`${listId}-${node.id}`}
                                    type="button"
                                    role="option"
                                    aria-label={`${node.title || 'Untitled'} · ${getGraphAreaName({ label: node.clusterLabel, isIsolated: node.isIsolated })}`}
                                    aria-selected={index === activeIndex}
                                    tabIndex={-1}
                                    onMouseDown={(event) => event.preventDefault()}
                                    onClick={() => chooseNode(node)}
                                    className={classNames(
                                        'flex min-h-11 w-full min-w-0 flex-col rounded-md px-3 py-2 text-left',
                                        index === activeIndex
                                            ? 'bg-accent-soft-primary text-accent-primary'
                                            : 'text-fg-default hover:bg-hover-subtle',
                                    )}
                                >
                                    <Text as="span" variant="meta" tone="current" className="w-full" truncate>
                                        {node.title || 'Untitled'}
                                    </Text>
                                    <Text as="span" variant="label" tone="tertiary" className="w-full" truncate>
                                        {getGraphAreaName({ label: node.clusterLabel, isIsolated: node.isIsolated })}
                                    </Text>
                                </button>
                            </li>
                        ))}
                    </ul>
                    {matches.length === 0 && (
                        <Text as="p" variant="meta" tone="tertiary" role="status" className="px-3 py-4">
                            No matching notes
                        </Text>
                    )}
                </div>
            )}
        </div>
    );
}
