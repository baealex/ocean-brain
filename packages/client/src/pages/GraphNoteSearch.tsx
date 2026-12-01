import classNames from 'classnames';
import { type RefObject, useEffect, useId, useMemo, useRef, useState } from 'react';

import * as Icon from '~/components/icon';
import { Input, Text } from '~/components/ui';
import type { GraphCluster, GraphVisualNode } from './graph-data';
import { getGraphAreaName } from './graph-labels';

interface GraphNoteSearchProps {
    inputRef?: RefObject<HTMLInputElement | null>;
    clusters: GraphCluster[];
    nodes: GraphVisualNode[];
    onFocusCluster: (clusterId: string) => void;
    onSelectNode: (nodeId: string) => void;
}

type SearchMatch = {
    id: string;
    key: string;
    title: string;
    description: string;
    group: 'Areas' | 'Notes';
};

export function GraphNoteSearch({ inputRef, clusters, nodes, onFocusCluster, onSelectNode }: GraphNoteSearchProps) {
    const [query, setQuery] = useState('');
    const [isOpen, setIsOpen] = useState(false);
    const [activeIndex, setActiveIndex] = useState(0);
    const listId = useId();
    const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const matches = useMemo(() => {
        const normalizedQuery = query.trim().toLowerCase();
        const areas: SearchMatch[] = [...clusters]
            .sort(
                (first, second) =>
                    second.nodeIds.length - first.nodeIds.length || first.label.localeCompare(second.label),
            )
            .filter((cluster) => cluster.label.toLowerCase().includes(normalizedQuery))
            .map((cluster) => ({
                id: cluster.id,
                key: `area-${cluster.id}`,
                title: cluster.label,
                description: `${cluster.nodeIds.length} ${cluster.nodeIds.length === 1 ? 'note' : 'notes'}`,
                group: 'Areas',
            }));
        const notes: SearchMatch[] = nodes
            .map(
                (node): SearchMatch => ({
                    id: node.id,
                    key: `note-${node.id}`,
                    title: node.title.trim() || 'Untitled',
                    description: getGraphAreaName({ label: node.clusterLabel, isIsolated: node.isIsolated }),
                    group: 'Notes',
                }),
            )
            .filter((note) => note.title.toLowerCase().includes(normalizedQuery));
        return [...areas, ...notes].slice(0, 8);
    }, [clusters, nodes, query]);
    const activeOption = isOpen ? matches[activeIndex] : undefined;
    const chooseMatch = (match: SearchMatch) => {
        if (match.group === 'Areas') onFocusCluster(match.id);
        else onSelectNode(match.id);
        setQuery(match.title);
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
                ref={inputRef}
                variant="raised"
                size="lg"
                role="combobox"
                aria-label="Find a note"
                placeholder="Find a note"
                aria-autocomplete="list"
                aria-expanded={isOpen}
                aria-controls={listId}
                aria-activedescendant={activeOption ? `${listId}-${activeOption.key}` : undefined}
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
                        chooseMatch(activeOption);
                    }
                }}
            />
            {isOpen && (
                <div className="absolute top-full right-0 left-0 z-30 mt-2 rounded-lg bg-elevated p-1 shadow-[var(--surface-shadow)]">
                    <ul id={listId} role="listbox" aria-label="Matching notes" className="max-h-80 overflow-y-auto">
                        {(['Areas', 'Notes'] as const).map((group) => {
                            const groupMatches = matches.filter((match) => match.group === group);
                            if (!groupMatches.length) return null;
                            return (
                                <li key={group} role="group" aria-labelledby={`${listId}-${group}`}>
                                    <Text
                                        id={`${listId}-${group}`}
                                        as="p"
                                        variant="label"
                                        tone="tertiary"
                                        className="px-3 py-2"
                                    >
                                        {group}
                                    </Text>
                                    <ul role="presentation">
                                        {groupMatches.map((match) => {
                                            const index = matches.indexOf(match);
                                            return (
                                                <li key={match.key} role="presentation">
                                                    <button
                                                        ref={(element) => {
                                                            optionRefs.current[index] = element;
                                                        }}
                                                        id={`${listId}-${match.key}`}
                                                        type="button"
                                                        role="option"
                                                        aria-label={`${match.title} · ${match.description}`}
                                                        aria-selected={index === activeIndex}
                                                        tabIndex={-1}
                                                        onMouseDown={(event) => event.preventDefault()}
                                                        onClick={() => chooseMatch(match)}
                                                        className={classNames(
                                                            'flex min-h-11 w-full min-w-0 flex-col rounded-md px-3 py-2 text-left',
                                                            index === activeIndex
                                                                ? 'bg-accent-soft-primary text-accent-primary'
                                                                : 'text-fg-default hover:bg-hover-subtle',
                                                        )}
                                                    >
                                                        <Text
                                                            as="span"
                                                            variant="meta"
                                                            tone="current"
                                                            className="w-full"
                                                            truncate
                                                        >
                                                            {match.title}
                                                        </Text>
                                                        <Text
                                                            as="span"
                                                            variant="label"
                                                            tone="tertiary"
                                                            className="w-full"
                                                            truncate
                                                        >
                                                            {match.description}
                                                        </Text>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                </li>
                            );
                        })}
                    </ul>
                    {matches.length === 0 && (
                        <Text as="p" variant="meta" tone="tertiary" role="status" className="px-3 py-4">
                            No matching notes or areas
                        </Text>
                    )}
                </div>
            )}
        </div>
    );
}
