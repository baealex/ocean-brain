import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchTags } from '~/apis/tag.api';
import { ModalActionRow } from '~/components/shared';
import { Button, Checkbox, Input, Text, ToggleGroup, ToggleGroupItem } from '~/components/ui';
import type { ViewTagFilterMatchMode } from '~/models/view.model';
import type { WorkspaceScope } from '~/models/workspace.model';
import { queryKeys } from '~/modules/query-key-factory';

const TAG_PAGE_SIZE = 50;
const TAG_SEARCH_DEBOUNCE_MS = 250;

interface TagFilterPanelProps {
    scope: WorkspaceScope;
    tagNames: string[];
    mode: ViewTagFilterMatchMode;
    onApply: (tagNames: string[], mode: ViewTagFilterMatchMode) => void;
}

export default function TagFilterPanel({ scope, tagNames, mode, onApply }: TagFilterPanelProps) {
    const [selected, setSelected] = useState(tagNames);
    const [selectedMode, setSelectedMode] = useState(mode);
    const [draftQuery, setDraftQuery] = useState('');
    const [query, setQuery] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => setQuery(draftQuery.trim()), TAG_SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [draftQuery]);

    const params = { scope, query, limit: TAG_PAGE_SIZE };
    const { data, isPending, isError, refetch } = useQuery({
        queryKey: queryKeys.tags.list(params),
        async queryFn() {
            const response = await fetchTags(params);
            if (response.type === 'error') throw new Error(response.errors[0].message);
            return response.allTags;
        },
    });
    const toggle = (name: string) =>
        setSelected((current) => (current.includes(name) ? current.filter((tag) => tag !== name) : [...current, name]));

    return (
        <div className="grid gap-3">
            <div className="flex flex-col gap-3">
                <Input
                    aria-label="Search tags"
                    placeholder="Search tags"
                    value={draftQuery}
                    onChange={(event) => setDraftQuery(event.target.value)}
                />
                {selected.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        {selected.map((name) => (
                            <button
                                key={name}
                                type="button"
                                aria-label={`Remove ${name}`}
                                onClick={() => toggle(name)}
                                className="focus-ring-soft inline-flex min-h-8 max-[999px]:min-h-10 items-center gap-1 rounded-sm bg-accent-soft-primary px-2.5 text-xs text-accent-primary outline-none hover:bg-hover-subtle"
                            >
                                {name}
                                <span aria-hidden="true">×</span>
                            </button>
                        ))}
                    </div>
                )}
                {selected.length > 1 && (
                    <div className="flex flex-wrap items-center gap-2">
                        <Text as="span" variant="label" tone="secondary" weight="medium">
                            Show notes with
                        </Text>
                        <ToggleGroup
                            type="single"
                            size="sm"
                            aria-label="Tag match"
                            value={selectedMode}
                            onValueChange={(value) => {
                                if (value === 'and' || value === 'or') setSelectedMode(value);
                            }}
                        >
                            <ToggleGroupItem value="and">All of these</ToggleGroupItem>
                            <ToggleGroupItem value="or">Any of these</ToggleGroupItem>
                        </ToggleGroup>
                    </div>
                )}
                <div className="max-h-48 min-h-[72px] overflow-y-auto border-y border-border-subtle">
                    {isPending ? (
                        <Text as="p" variant="meta" tone="tertiary" className="p-4">
                            Loading tags…
                        </Text>
                    ) : isError ? (
                        <div className="flex items-center justify-between gap-3 p-4">
                            <Text as="p" variant="meta" tone="secondary">
                                Could not load tags.
                            </Text>
                            <Button variant="subtle" size="sm" onClick={() => void refetch()}>
                                Retry
                            </Button>
                        </div>
                    ) : data.tags.length === 0 ? (
                        <Text as="p" variant="meta" tone="tertiary" className="p-4">
                            {query ? `No tags match "${query}".` : 'No tags yet.'}
                        </Text>
                    ) : (
                        <ul className="flex flex-col p-1">
                            {data.tags.map((tag) => (
                                <li key={tag.id}>
                                    <div className="flex items-center gap-2.5 rounded-[10px] px-3 py-2 hover:bg-hover-subtle">
                                        <Checkbox
                                            id={`tag-filter-${tag.id}`}
                                            size="sm"
                                            checked={selected.includes(tag.name)}
                                            onChange={() => toggle(tag.name)}
                                        />
                                        <label
                                            htmlFor={`tag-filter-${tag.id}`}
                                            className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5"
                                        >
                                            <Text as="span" variant="meta" weight="medium" truncate className="flex-1">
                                                {tag.name}
                                            </Text>
                                            <Text as="span" variant="label" tone="tertiary">
                                                {tag.referenceCount}
                                            </Text>
                                        </label>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
                {data && data.totalCount > data.tags.length && (
                    <Text as="p" variant="label" tone="tertiary">
                        Showing {data.tags.length} of {data.totalCount} tags. Search for more.
                    </Text>
                )}
            </div>

            <ModalActionRow>
                <Button type="button" size="sm" onClick={() => onApply(selected, selectedMode)}>
                    Apply
                </Button>
            </ModalActionRow>
        </div>
    );
}
