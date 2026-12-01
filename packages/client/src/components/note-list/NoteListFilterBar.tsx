import { useEffect, useRef, useState } from 'react';
import * as Icon from '~/components/icon';
import { Button, Input } from '~/components/ui';
import type { NoteListFilter } from '~/models/note-list.model';
import type { WorkspaceScope } from '~/models/workspace.model';
import { describeFieldFilter, hasNoteListConditions, UPDATED_PERIODS } from '~/modules/note-list-filter';
import NoteFilterPanel from './NoteFilterPanel';
import NoteListPopover from './NoteListPopover';
import { useWorkspaceFields } from './useWorkspaceFields';

const QUERY_DEBOUNCE_MS = 350;
const toolbarPopoverButtonClass = 'group min-h-10 aria-expanded:bg-accent-soft-primary';
const disclosureIconClass = 'size-3 shrink-0 text-fg-tertiary group-aria-expanded:rotate-180';

interface NoteListFilterBarProps {
    filter: NoteListFilter;
    tagScope: WorkspaceScope;
    onChange: (changes: Partial<NoteListFilter>) => void;
    onClear: () => void;
    panel: 'filters' | 'sort' | 'save' | null;
    onPanelChange: (panel: NoteListFilterBarProps['panel']) => void;
    saveForm: React.ReactNode;
    displaySettings: React.ReactNode;
}

const Chip = ({ label, onRemove }: { label: string; onRemove: () => void }) => (
    <span className="inline-flex h-7 max-w-full items-center gap-1 rounded-md bg-muted pl-2.5 pr-1 text-xs font-medium text-fg-default">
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

export default function NoteListFilterBar({
    filter,
    tagScope,
    onChange,
    onClear,
    panel,
    onPanelChange,
    saveForm,
    displaySettings,
}: NoteListFilterBarProps) {
    const [draftQuery, setDraftQuery] = useState(filter.query);
    const [isComposing, setIsComposing] = useState(false);

    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const { data: fields = [] } = useWorkspaceFields(filter.propertyFilters.length ? filter.workspaceId : null);

    useEffect(() => {
        setDraftQuery(filter.query);
    }, [filter.query]);

    useEffect(() => {
        if (isComposing || draftQuery.trim() === filter.query) return;
        const timer = setTimeout(() => onChangeRef.current({ query: draftQuery.trim() }), QUERY_DEBOUNCE_MS);
        return () => clearTimeout(timer);
    }, [draftQuery, filter.query, isComposing]);

    const period = UPDATED_PERIODS.find((item) => item.days === filter.updatedWithinDays);
    const tagJoiner = filter.mode === 'or' ? ' or ' : ' + ';

    return (
        <section aria-label="Note filters" className="flex flex-col items-start gap-3">
            <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-1.5 rounded-[16px] border border-border-subtle bg-surface p-1.5 max-[540px]:grid-cols-1">
                <div className="relative min-w-0">
                    <Icon.Search
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-tertiary"
                    />
                    <Input
                        type="search"
                        size="md"
                        variant="ghost"
                        aria-label="Filter notes by words"
                        placeholder="Search notes"
                        className="min-h-10 min-w-0 pl-9"
                        value={draftQuery}
                        onChange={(event) => setDraftQuery(event.target.value)}
                        onCompositionStart={() => setIsComposing(true)}
                        onCompositionEnd={() => setIsComposing(false)}
                    />
                </div>
                <div className="flex justify-end gap-1.5">
                    <NoteListPopover
                        label="Note filters"
                        open={panel === 'filters'}
                        onOpenChange={(open) => onPanelChange(open ? 'filters' : null)}
                        trigger={
                            <Button
                                variant="subtle"
                                size="md"
                                aria-label="Filters"
                                title="Filters"
                                className={toolbarPopoverButtonClass}
                            >
                                <Icon.Filter aria-hidden="true" className="size-4 shrink-0" />
                                Filters
                                <Icon.ChevronDown aria-hidden="true" className={disclosureIconClass} />
                            </Button>
                        }
                    >
                        <NoteFilterPanel
                            filter={filter}
                            tagScope={tagScope}
                            onChange={onChange}
                            onApply={(changes) => {
                                onChange(changes);
                                onPanelChange(null);
                            }}
                        />
                    </NoteListPopover>
                    <NoteListPopover
                        label="Sort and display"
                        open={panel === 'sort'}
                        onOpenChange={(open) => onPanelChange(open ? 'sort' : null)}
                        trigger={
                            <Button
                                variant="subtle"
                                size="md"
                                aria-label="Sort and display settings"
                                title="Sort and display settings"
                                className={toolbarPopoverButtonClass}
                            >
                                <Icon.SortAscending aria-hidden="true" className="size-4 shrink-0" />
                                Sort
                                <Icon.ChevronDown aria-hidden="true" className={disclosureIconClass} />
                            </Button>
                        }
                    >
                        {displaySettings}
                    </NoteListPopover>
                </div>
            </div>
            {hasNoteListConditions(filter) && (
                <div className="flex max-w-full flex-wrap items-center gap-1.5">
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
                    <Button variant="ghost" size="sm" onClick={onClear}>
                        Clear filters
                    </Button>
                    <NoteListPopover
                        label="Save as view"
                        open={panel === 'save'}
                        onOpenChange={(open) => onPanelChange(open ? 'save' : null)}
                        trigger={
                            <Button variant="subtle" size="sm">
                                <Icon.Bookmark aria-hidden="true" className="h-4 w-4 shrink-0" />
                                Save as view
                            </Button>
                        }
                    >
                        {saveForm}
                    </NoteListPopover>
                </div>
            )}
        </section>
    );
}
