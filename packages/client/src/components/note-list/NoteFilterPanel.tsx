import { useLayoutEffect, useRef, useState } from 'react';
import type { NotePropertyKeySummary } from '~/apis/note.api';
import * as Icon from '~/components/icon';
import { Button, Text } from '~/components/ui';
import type { NoteListFilter } from '~/models/note-list.model';
import type { ViewPropertyFilterOperator } from '~/models/view.model';
import type { WorkspaceScope } from '~/models/workspace.model';
import { UPDATED_PERIODS } from '~/modules/note-list-filter';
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
type Page = Section | { field: NotePropertyKeySummary } | null;

const categoryButtonClass =
    'focus-ring-soft flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-md px-2 text-left text-sm font-medium text-fg-default hover:bg-hover-subtle';
const detailIconClass = 'ml-auto size-3.5 shrink-0 text-fg-tertiary';
const updatedChoices = [{ days: null, label: 'Any time' }, ...UPDATED_PERIODS];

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

export default function NoteFilterPanel({ filter, tagScope, onChange, onApply }: Props) {
    const [page, setPage] = useState<Page>(null);
    const backButton = useRef<HTMLButtonElement>(null);
    const categoryButtons = useRef<Partial<Record<Section, HTMLButtonElement | null>>>({});
    const previousPage = useRef<Page>(null);
    const field = typeof page === 'object' ? page?.field : undefined;
    const {
        data: fields = [],
        isPending,
        isError,
        refetch,
    } = useWorkspaceFields(page === 'fields' || field ? filter.workspaceId : null);

    useLayoutEffect(() => {
        if (page) {
            backButton.current?.focus({ preventScroll: true });
        } else if (previousPage.current) {
            const section = typeof previousPage.current === 'string' ? previousPage.current : 'fields';
            categoryButtons.current[section]?.focus({ preventScroll: true });
        }
        previousPage.current = page;
    }, [page]);

    if (!page) {
        const period = updatedChoices.find((item) => item.days === filter.updatedWithinDays);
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

    return (
        <div className="grid gap-3">
            <div className="flex min-w-0 items-center gap-2">
                <Button
                    ref={backButton}
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={field ? 'Back to fields' : 'Back to filters'}
                    onClick={() => setPage(field ? 'fields' : null)}
                >
                    <Icon.ChevronLeft aria-hidden="true" className="size-4 shrink-0" />
                </Button>
                <h2 className="min-w-0 break-words text-sm font-semibold text-fg-default">
                    {typeof page === 'string' ? sectionTitles[page] : page.field.name}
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
                    {updatedChoices.map(({ days, label }) => (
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
            {field && (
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
