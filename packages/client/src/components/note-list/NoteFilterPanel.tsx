import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { NotePropertyKeySummary } from '~/apis/note.api';
import * as Icon from '~/components/icon';
import { Button, Input, Label, Text } from '~/components/ui';
import type { NoteListFilter } from '~/models/note-list.model';
import type { ViewPropertyFilterOperator } from '~/models/view.model';
import type { WorkspaceScope } from '~/models/workspace.model';
import { UPDATED_CHOICES } from '~/modules/note-list-filter';
import TagFilterPanel from './TagFilterPanel';
import { useWorkspaceFields } from './useWorkspaceFields';

interface Props {
    filter: NoteListFilter;
    tagScope: WorkspaceScope;
    onChange: (changes: Partial<NoteListFilter>) => void;
    onApply: (changes: Partial<NoteListFilter>) => void;
}

const sectionTitles = { tags: 'Tags', updated: 'Updated', fields: 'Fields' };
type Section = keyof typeof sectionTitles;
const comparisonOperators = ['before', 'after'] as const;
type ComparisonOperator = (typeof comparisonOperators)[number];
const comparisonLabels = {
    date: { before: 'Before', after: 'After' },
    number: { before: 'Less than', after: 'Greater than' },
};
type ComparisonType = keyof typeof comparisonLabels;
type Page = Section | { field: NotePropertyKeySummary; comparison?: ComparisonOperator } | null;

const categoryButtonClass =
    'focus-ring-soft flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-md px-2 text-left text-sm font-medium text-fg-default hover:bg-hover-subtle';
const detailIconClass = 'ml-auto size-3.5 shrink-0 text-fg-tertiary';

const fieldChoices = (field: NotePropertyKeySummary) => {
    if (field.valueType === 'select') return field.options;
    if (field.valueType === 'boolean') {
        return [
            { value: 'true', label: 'Yes' },
            { value: 'false', label: 'No' },
        ];
    }
    return [];
};

const ComparisonForm = ({ type, onApply }: { type: ComparisonType; onApply: (value: string) => void }) => {
    const inputId = useId();
    const [value, setValue] = useState('');
    const canApply =
        type === 'date' ? /^\d{4}-\d{2}-\d{2}$/.test(value) : value !== '' && Number.isFinite(Number(value));

    return (
        <form
            className="grid gap-2"
            onSubmit={(event) => {
                event.preventDefault();
                if (canApply) onApply(value);
            }}
        >
            <Label htmlFor={inputId}>{type === 'date' ? 'Date' : 'Number'}</Label>
            <Input
                id={inputId}
                type={type}
                step={type === 'number' ? 'any' : undefined}
                required
                value={value}
                onChange={(event) => setValue(event.currentTarget.value)}
            />
            <Button type="submit" size="sm" className="justify-self-end" disabled={!canApply}>
                Apply
            </Button>
        </form>
    );
};

export default function NoteFilterPanel({ filter, tagScope, onChange, onApply }: Props) {
    const [page, setPage] = useState<Page>(null);
    const backButton = useRef<HTMLButtonElement>(null);
    const categoryButtons = useRef<Partial<Record<Section, HTMLButtonElement | null>>>({});
    const fieldButtons = useRef(new Map<string, HTMLButtonElement>());
    const comparisonButtons = useRef<Partial<Record<ComparisonOperator, HTMLButtonElement | null>>>({});
    const previousPage = useRef<Page>(null);
    const fieldPage = typeof page === 'object' ? page : null;
    const field = fieldPage?.field;
    const comparison = fieldPage?.comparison;
    const fieldType = field?.valueType;
    const comparisonType = fieldType === 'date' || fieldType === 'number' ? fieldType : undefined;
    const {
        data: fields = [],
        isPending,
        isError,
        refetch,
    } = useWorkspaceFields(page === 'fields' || field ? filter.workspaceId : null);

    useLayoutEffect(() => {
        const previous = previousPage.current;
        let focusTarget = backButton.current;
        if (previous && typeof previous === 'object') {
            if (page === 'fields') focusTarget = fieldButtons.current.get(previous.field.key) ?? focusTarget;
            if (field && !comparison && previous.comparison) {
                focusTarget = comparisonButtons.current[previous.comparison] ?? focusTarget;
            }
        } else if (!page && previous) {
            focusTarget = categoryButtons.current[previous] ?? null;
        }
        focusTarget?.focus({ preventScroll: focusTarget === backButton.current || page !== 'fields' });
        previousPage.current = page;
    }, [page, field, comparison]);

    if (!page) {
        const period = UPDATED_CHOICES.find((item) => item.days === filter.updatedWithinDays);
        return (
            <div className="grid gap-0.5">
                <button
                    ref={(button) => {
                        categoryButtons.current.tags = button;
                    }}
                    type="button"
                    className={categoryButtonClass}
                    onClick={() => setPage('tags')}
                >
                    <Icon.Tag aria-hidden="true" className="size-4 shrink-0" />
                    Tags
                    <Icon.ChevronRight aria-hidden="true" className={detailIconClass} />
                </button>
                <button
                    ref={(button) => {
                        categoryButtons.current.updated = button;
                    }}
                    type="button"
                    className={categoryButtonClass}
                    onClick={() => setPage('updated')}
                >
                    <Icon.Clock aria-hidden="true" className="size-4 shrink-0" />
                    Updated
                    <span className="ml-auto text-xs font-normal text-fg-secondary">{period?.label}</span>
                    <Icon.ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-fg-tertiary" />
                </button>
                {filter.workspaceId && (
                    <button
                        ref={(button) => {
                            categoryButtons.current.fields = button;
                        }}
                        type="button"
                        className={categoryButtonClass}
                        onClick={() => setPage('fields')}
                    >
                        <Icon.Filter aria-hidden="true" className="size-4 shrink-0" />
                        Fields
                        <Icon.ChevronRight aria-hidden="true" className={detailIconClass} />
                    </button>
                )}
                <button
                    type="button"
                    className={categoryButtonClass}
                    aria-pressed={filter.pinned}
                    onClick={() => onChange({ pinned: !filter.pinned })}
                >
                    <Icon.Pin aria-hidden="true" className="size-4 shrink-0" />
                    Pinned only
                    {filter.pinned && <Icon.Check aria-hidden="true" className={detailIconClass} />}
                </button>
            </div>
        );
    }

    const setFieldFilter = (
        selectedField: NotePropertyKeySummary,
        operator: ViewPropertyFilterOperator,
        value: string | null,
    ) => {
        onApply({
            propertyFilters: [
                ...filter.propertyFilters.filter((item) => item.key !== selectedField.key),
                {
                    key: selectedField.key,
                    name: selectedField.name,
                    valueType: selectedField.valueType,
                    operator,
                    value,
                },
            ],
        });
    };

    const backPage = field ? (comparison ? { field } : 'fields') : null;
    const backLabel = comparison && field ? `Back to ${field.name}` : field ? 'Back to fields' : 'Back to filters';

    return (
        <div className="grid gap-3">
            <div className="flex min-w-0 items-center gap-2">
                <Button
                    ref={backButton}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={backLabel}
                    onClick={() => setPage(backPage)}
                >
                    <Icon.ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
                </Button>
                <h2 className="min-w-0 break-words text-sm font-semibold text-fg-default">
                    {typeof page === 'string' ? sectionTitles[page] : page.field.name}
                    {comparison && comparisonType && ` · ${comparisonLabels[comparisonType][comparison]}`}
                </h2>
            </div>
            {page === 'tags' && (
                <TagFilterPanel
                    scope={tagScope}
                    tagNames={filter.tagNames}
                    mode={filter.mode}
                    onApply={(tagNames, mode) => onApply({ tagNames, mode: tagNames.length > 1 ? mode : 'and' })}
                />
            )}
            {page === 'updated' && (
                <div className="grid gap-0.5" role="group" aria-label="Updated period">
                    {UPDATED_CHOICES.map(({ days, label }) => (
                        <button
                            key={label}
                            type="button"
                            className={categoryButtonClass}
                            aria-pressed={filter.updatedWithinDays === days}
                            onClick={() => onApply({ updatedWithinDays: days })}
                        >
                            {label}
                            {filter.updatedWithinDays === days && (
                                <Icon.Check aria-hidden="true" className={detailIconClass} />
                            )}
                        </button>
                    ))}
                </div>
            )}
            {page === 'fields' && (
                <div className="grid max-h-56 gap-0.5 overflow-y-auto">
                    {isPending && (
                        <Text as="p" variant="meta" role="status">
                            Loading fields…
                        </Text>
                    )}
                    {isError && (
                        <div className="flex items-center gap-2">
                            <Text as="p" variant="meta">
                                Could not load fields.
                            </Text>
                            <Button type="button" variant="subtle" size="sm" onClick={() => void refetch()}>
                                Retry
                            </Button>
                        </div>
                    )}
                    {!isPending && !isError && fields.length === 0 && (
                        <Text as="p" variant="meta">
                            This workspace has no fields yet.
                        </Text>
                    )}
                    {fields.map((item) => (
                        <button
                            key={item.key}
                            ref={(button) => {
                                if (button) fieldButtons.current.set(item.key, button);
                                else fieldButtons.current.delete(item.key);
                            }}
                            type="button"
                            className={categoryButtonClass}
                            onClick={() => setPage({ field: item })}
                        >
                            <span className="min-w-0 break-words">{item.name}</span>
                            <Icon.ChevronRight aria-hidden="true" className={detailIconClass} />
                        </button>
                    ))}
                </div>
            )}
            {field && comparison && comparisonType && (
                <ComparisonForm type={comparisonType} onApply={(value) => setFieldFilter(field, comparison, value)} />
            )}
            {field && !comparison && (
                <div className="grid max-h-56 gap-0.5 overflow-y-auto">
                    {fieldChoices(field).map(({ value, label }) => (
                        <button
                            key={value}
                            type="button"
                            className={categoryButtonClass}
                            onClick={() => setFieldFilter(field, 'equals', value)}
                        >
                            {label}
                        </button>
                    ))}
                    {comparisonType &&
                        comparisonOperators.map((operator) => (
                            <button
                                key={operator}
                                ref={(button) => {
                                    comparisonButtons.current[operator] = button;
                                }}
                                type="button"
                                className={categoryButtonClass}
                                onClick={() => setPage({ field, comparison: operator })}
                            >
                                {comparisonLabels[comparisonType][operator]}
                                <Icon.ChevronRight aria-hidden="true" className={detailIconClass} />
                            </button>
                        ))}
                    <button
                        type="button"
                        className={categoryButtonClass}
                        onClick={() => setFieldFilter(field, 'exists', null)}
                    >
                        Has a value
                    </button>
                    <button
                        type="button"
                        className={categoryButtonClass}
                        onClick={() => setFieldFilter(field, 'notExists', null)}
                    >
                        Is empty
                    </button>
                </div>
            )}
        </div>
    );
}
