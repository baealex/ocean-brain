import { useEffect, useRef, useState } from 'react';
import * as Icon from '~/components/icon';
import {
    Button,
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuTrigger,
    Input,
} from '~/components/ui';
import type { NoteListFilter } from '~/models/note-list.model';
import type { WorkspaceScope } from '~/models/workspace.model';
import { describeFieldFilter, hasNoteListConditions, UPDATED_PERIODS } from '~/modules/note-list-filter';
import FieldFilterMenu, { useWorkspaceFields } from './FieldFilterMenu';
import TagFilterDialog from './TagFilterDialog';

const QUERY_DEBOUNCE_MS = 350;
const ANY_TIME = 'any';

interface NoteListFilterBarProps {
    filter: NoteListFilter;
    tagScope: WorkspaceScope;
    onChange: (changes: Partial<NoteListFilter>) => void;
    onClear: () => void;
    actions?: React.ReactNode;
}

const Chip = ({ label, onRemove }: { label: string; onRemove: () => void }) => (
    <span className="inline-flex h-7 max-w-full items-center gap-1 rounded-full border border-border-secondary bg-subtle pl-2.5 pr-1 text-xs font-medium text-fg-default">
        <span className="truncate">{label}</span>
        <button
            type="button"
            aria-label={`Remove filter ${label}`}
            onClick={onRemove}
            className="focus-ring-soft inline-flex size-5 shrink-0 items-center justify-center rounded-full text-fg-tertiary outline-none hover:bg-hover hover:text-fg-default"
        >
            <Icon.Close className="size-3" weight="bold" />
        </button>
    </span>
);

export default function NoteListFilterBar({ filter, tagScope, onChange, onClear, actions }: NoteListFilterBarProps) {
    const [draftQuery, setDraftQuery] = useState(filter.query);
    const [isComposing, setIsComposing] = useState(false);
    const [isTagDialogOpen, setIsTagDialogOpen] = useState(false);
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const { data: fields = [] } = useWorkspaceFields(filter.propertyFilters.length ? filter.workspaceId : null);

    useEffect(() => {
        setDraftQuery(filter.query);
    }, [filter.query]);

    useEffect(() => {
        // Wait for the input method to finish so half-composed Korean is never searched.
        if (isComposing || draftQuery.trim() === filter.query) return;
        const timer = setTimeout(() => onChangeRef.current({ query: draftQuery.trim() }), QUERY_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [draftQuery, filter.query, isComposing]);

    const period = UPDATED_PERIODS.find((item) => item.days === filter.updatedWithinDays);
    const tagJoiner = filter.mode === 'or' ? ' or ' : ' + ';

    return (
        <section aria-label="Note filters" className="flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                    <Icon.Search
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary"
                        aria-hidden="true"
                    />
                    <Input
                        type="search"
                        size="sm"
                        variant="soft"
                        aria-label="Filter notes by words"
                        placeholder="Filter by title or content"
                        className="w-full pl-9"
                        value={draftQuery}
                        onChange={(event) => setDraftQuery(event.target.value)}
                        onCompositionStart={() => setIsComposing(true)}
                        onCompositionEnd={() => setIsComposing(false)}
                    />
                </div>
                <Button variant="subtle" size="sm" onClick={() => setIsTagDialogOpen(true)}>
                    <Icon.Tag className="h-4 w-4 shrink-0" />
                    Tags
                </Button>
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant="subtle" size="sm">
                            <Icon.Clock className="h-4 w-4 shrink-0" />
                            Updated
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                        <DropdownMenuRadioGroup
                            value={period ? String(period.days) : ANY_TIME}
                            onValueChange={(value) =>
                                onChange({ updatedWithinDays: value === ANY_TIME ? null : Number(value) })
                            }
                        >
                            <DropdownMenuRadioItem value={ANY_TIME}>Any time</DropdownMenuRadioItem>
                            {UPDATED_PERIODS.map((item) => (
                                <DropdownMenuRadioItem key={item.days} value={String(item.days)}>
                                    {item.label}
                                </DropdownMenuRadioItem>
                            ))}
                        </DropdownMenuRadioGroup>
                    </DropdownMenuContent>
                </DropdownMenu>
                <Button
                    variant="subtle"
                    size="sm"
                    aria-pressed={filter.pinned}
                    onClick={() => onChange({ pinned: !filter.pinned })}
                >
                    <Icon.Pin className="h-4 w-4 shrink-0" weight={filter.pinned ? 'fill' : 'regular'} />
                    Pinned
                </Button>
                {filter.workspaceId && (
                    <FieldFilterMenu
                        workspaceId={filter.workspaceId}
                        filters={filter.propertyFilters}
                        onChange={(propertyFilters) => onChange({ propertyFilters })}
                    />
                )}
            </div>
            {(hasNoteListConditions(filter) || actions) && (
                <div className="flex flex-wrap items-center gap-1.5">
                    {filter.query && <Chip label={`Words: ${filter.query}`} onRemove={() => onChange({ query: '' })} />}
                    {filter.tagNames.length > 0 && (
                        <Chip
                            label={`Tags: ${filter.tagNames.join(tagJoiner)}`}
                            onRemove={() => onChange({ tagNames: [], mode: 'and' })}
                        />
                    )}
                    {period && (
                        <Chip
                            label={`Updated: ${period.label}`}
                            onRemove={() => onChange({ updatedWithinDays: null })}
                        />
                    )}
                    {filter.pinned && <Chip label="Pinned only" onRemove={() => onChange({ pinned: false })} />}
                    {filter.propertyFilters.map((fieldFilter) => {
                        const option = fields
                            .find((field) => field.key === fieldFilter.key)
                            ?.options.find((item) => item.value === fieldFilter.value);

                        return (
                            <Chip
                                key={fieldFilter.key}
                                label={describeFieldFilter(fieldFilter, option?.label)}
                                onRemove={() =>
                                    onChange({
                                        propertyFilters: filter.propertyFilters.filter(
                                            (item) => item.key !== fieldFilter.key,
                                        ),
                                    })
                                }
                            />
                        );
                    })}
                    {hasNoteListConditions(filter) && (
                        <Button variant="ghost" size="sm" onClick={onClear}>
                            Clear filters
                        </Button>
                    )}
                    {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
                </div>
            )}
            <TagFilterDialog
                open={isTagDialogOpen}
                scope={tagScope}
                tagNames={filter.tagNames}
                mode={filter.mode}
                onClose={() => setIsTagDialogOpen(false)}
                onApply={(tagNames, mode) => onChange({ tagNames, mode: tagNames.length > 1 ? mode : 'and' })}
            />
        </section>
    );
}
