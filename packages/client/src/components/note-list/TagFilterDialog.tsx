import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { fetchTags } from '~/apis/tag.api';
import { ModalActionRow } from '~/components/shared';
import { Button, Checkbox, Input, Modal, Text, ToggleGroup, ToggleGroupItem } from '~/components/ui';
import type { ViewTagFilterMatchMode } from '~/models/view.model';
import type { WorkspaceScope } from '~/models/workspace.model';
import { queryKeys } from '~/modules/query-key-factory';

const TAG_PAGE_SIZE = 50;
const TAG_SEARCH_DEBOUNCE_MS = 250;

interface TagFilterDialogProps {
    open: boolean;
    scope: WorkspaceScope;
    tagNames: string[];
    mode: ViewTagFilterMatchMode;
    onClose: () => void;
    onApply: (tagNames: string[], mode: ViewTagFilterMatchMode) => void;
}

export default function TagFilterDialog({ open, scope, tagNames, mode, onClose, onApply }: TagFilterDialogProps) {
    const [selected, setSelected] = useState(tagNames);
    const [selectedMode, setSelectedMode] = useState(mode);
    const [draftQuery, setDraftQuery] = useState('');
    const [query, setQuery] = useState('');

    useEffect(() => {
        if (!open) return;
        setSelected(tagNames);
        setSelectedMode(mode);
        setDraftQuery('');
        setQuery('');
    }, [open, tagNames, mode]);

    useEffect(() => {
        const timer = setTimeout(() => setQuery(draftQuery.trim()), TAG_SEARCH_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [draftQuery]);

    const params = { scope, query, limit: TAG_PAGE_SIZE };
    const { data, isPending, isError, refetch } = useQuery({
        queryKey: queryKeys.tags.list(params),
        enabled: open,
        async queryFn() {
            const response = await fetchTags(params);
            if (response.type === 'error') throw new Error(response.errors[0].message);
            return response.allTags;
        },
    });
    const toggle = (name: string) =>
        setSelected((current) => (current.includes(name) ? current.filter((tag) => tag !== name) : [...current, name]));

    return (
        <Modal isOpen={open} onClose={onClose} variant="form" className="sm:max-w-[480px]">
            <Modal.Header title="Filter by tags" onClose={onClose} />
            <Modal.Body>
                <div className="flex flex-col gap-3">
                    <Input
                        aria-label="Search tags"
                        placeholder="Search tags"
                        value={draftQuery}
                        onChange={(event) => setDraftQuery(event.target.value)}
                        autoFocus
                    />
                    {selected.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {selected.map((name) => (
                                <button
                                    key={name}
                                    type="button"
                                    aria-label={`Remove ${name}`}
                                    onClick={() => toggle(name)}
                                    className="focus-ring-soft inline-flex h-7 items-center gap-1 rounded-full border border-border-secondary bg-subtle px-2.5 text-xs font-medium text-fg-default outline-none hover:bg-hover-subtle"
                                >
                                    {name}
                                    <span aria-hidden="true">×</span>
                                </button>
                            ))}
                        </div>
                    )}
                    {selected.length > 1 && (
                        <div className="flex items-center gap-2">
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
                    <div className="max-h-[320px] min-h-[160px] overflow-y-auto rounded-[14px] border border-border-subtle">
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
                                                className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5"
                                            >
                                                <Text
                                                    as="span"
                                                    variant="meta"
                                                    weight="medium"
                                                    truncate
                                                    className="flex-1"
                                                >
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
                            Showing the {data.tags.length} most used of {data.totalCount}. Search to find the rest.
                        </Text>
                    )}
                </div>
            </Modal.Body>
            <Modal.Footer>
                <ModalActionRow>
                    <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                            onApply(selected, selectedMode);
                            onClose();
                        }}
                    >
                        Apply
                    </Button>
                </ModalActionRow>
            </Modal.Footer>
        </Modal>
    );
}
