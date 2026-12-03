import { useEffect, useMemo, useState } from 'react';
import type { NotePropertyKeySummary } from '~/apis/note.api';
import * as Icon from '~/components/icon';
import { ModalActionRow } from '~/components/shared';
import {
    Button,
    Checkbox,
    Input,
    Label,
    Modal,
    Select,
    SelectItem,
    Text,
    Textarea,
    ToggleGroup,
    ToggleGroupItem,
} from '~/components/ui';
import type { Tag } from '~/models/tag.model';
import type {
    View,
    ViewDisplayOptions,
    ViewDisplayType,
    ViewPropertyFilter,
    ViewPropertyFilterOperator,
    ViewSortBy,
    ViewSortOrder,
    ViewTableColumn,
    ViewTagFilterMatchMode,
} from '~/models/view.model';
import { UPDATED_CHOICES } from '~/modules/note-list-filter';
import {
    DEFAULT_VIEW_CALENDAR_DATE_FIELD,
    DEFAULT_VIEW_TABLE_COLUMNS,
    getViewPropertyOperatorLabel,
    getViewSortSummary,
    getViewTagFilterMatchLabel,
    normalizeViewCalendarDateField,
    normalizeViewDisplayOptions,
    normalizeViewTableColumns,
    normalizeViewTablePropertyKeys,
    normalizeViewTagFilterNames,
} from '~/modules/view-dashboard';

import ViewTableColumnsEditor from './ViewTableColumnsEditor';
import ViewTemplatePicker from './ViewTemplatePicker';

export interface ViewDialogDraft {
    defaultTemplateNoteId?: string | null;
    title: string;
    displayType: ViewDisplayType;
    displayOptions: ViewDisplayOptions;
    tagNames: string[];
    mode: ViewTagFilterMatchMode;
    propertyFilters: Array<Pick<ViewPropertyFilter, 'key' | 'valueType' | 'operator' | 'value'>>;
    query: string;
    pinned: boolean;
    updatedWithinDays: number | null;
    sortBy: ViewSortBy;
    sortOrder: ViewSortOrder;
    limit: number;
}

interface PropertyFilterDraft {
    id: string;
    key: string;
    operator: ViewPropertyFilterOperator;
    value: string;
}

interface ViewDialogProps {
    open: boolean;
    mode: 'create' | 'edit';
    initialView?: View | null;
    availableTags: Pick<Tag, 'id' | 'name'>[];
    availableProperties: NotePropertyKeySummary[];
    isTagsLoading?: boolean;
    isPropertiesLoading?: boolean;
    onClose: () => void;
    onSubmit: (draft: ViewDialogDraft) => void;
}

const PROPERTY_PLACEHOLDER_VALUE = '__choose_property__';
const BOARD_GROUP_PLACEHOLDER_VALUE = '__choose_board_group__';
const ANY_UPDATED_PERIOD = 'any';

const getInitialLimitValue = (view?: View | null) => String(view?.limit ?? 5);
const getInitialDisplayTypeValue = (view?: View | null): ViewDisplayType => view?.displayType ?? 'list';
const getInitialTableColumnsValue = (view?: View | null): ViewTableColumn[] =>
    normalizeViewTableColumns(view?.displayOptions?.tableColumns ?? DEFAULT_VIEW_TABLE_COLUMNS);
const getInitialTablePropertyKeysValue = (view?: View | null) =>
    normalizeViewTablePropertyKeys(view?.displayOptions?.tablePropertyKeys);
const getInitialBoardGroupValue = (view?: View | null) => view?.displayOptions?.boardGroupByPropertyKey ?? '';
const getInitialCalendarDateFieldValue = (view?: View | null) =>
    normalizeViewCalendarDateField(view?.displayOptions?.calendarDateField ?? DEFAULT_VIEW_CALENDAR_DATE_FIELD);
const getInitialCalendarDatePropertyKeyValue = (view?: View | null) =>
    view?.displayOptions?.calendarDatePropertyKey ?? '';
const getInitialModeValue = (view?: View | null): ViewTagFilterMatchMode => view?.mode ?? 'and';
const getInitialTagsValue = (view?: View | null) => (view ? view.tagNames.join(', ') : '');
const getInitialTitleValue = (view?: View | null) => view?.title ?? '';
const getInitialSortByValue = (view?: View | null): ViewSortBy => view?.sortBy ?? 'updatedAt';
const getInitialSortOrderValue = (view?: View | null): ViewSortOrder => view?.sortOrder ?? 'desc';

const createFilterId = (index: number) => `property-filter-${Date.now()}-${index}`;

const toFilterDrafts = (view?: View | null): PropertyFilterDraft[] => {
    return (view?.propertyFilters ?? []).map((filter, index) => ({
        id: createFilterId(index),
        key: filter.key,
        operator: filter.operator,
        value: filter.value ?? '',
    }));
};

const createViewDraft = (view?: View | null) => ({
    defaultTemplateNoteId: view?.defaultTemplateNoteId ?? null,
    title: getInitialTitleValue(view),
    displayType: getInitialDisplayTypeValue(view),
    tableColumns: getInitialTableColumnsValue(view),
    tablePropertyKeys: getInitialTablePropertyKeysValue(view),
    boardGroupByPropertyKey: getInitialBoardGroupValue(view),
    calendarDateField: getInitialCalendarDateFieldValue(view),
    calendarDatePropertyKey: getInitialCalendarDatePropertyKeyValue(view),
    tagInput: getInitialTagsValue(view),
    matchMode: getInitialModeValue(view),
    query: view?.query ?? '',
    pinned: view?.pinned ?? false,
    updatedWithinDays: view?.updatedWithinDays ?? null,
    sortBy: getInitialSortByValue(view),
    sortOrder: getInitialSortOrderValue(view),
    limit: getInitialLimitValue(view),
    filters: toFilterDrafts(view),
});

const getOperatorsForProperty = (property?: NotePropertyKeySummary): ViewPropertyFilterOperator[] => {
    if (!property) {
        return ['exists', 'notExists'];
    }

    if (property.valueType === 'date' || property.valueType === 'number') {
        return ['equals', 'notEquals', 'before', 'after', 'exists', 'notExists'];
    }

    if (property.valueType === 'text' || property.valueType === 'url') {
        return ['equals', 'notEquals', 'contains', 'notContains', 'exists', 'notExists'];
    }

    return ['equals', 'notEquals', 'exists', 'notExists'];
};

const getDefaultOperator = (property?: NotePropertyKeySummary): ViewPropertyFilterOperator => {
    return property ? 'equals' : 'exists';
};

const getDefaultValue = (property?: NotePropertyKeySummary) => {
    if (!property) {
        return '';
    }

    if (property.valueType === 'boolean') {
        return 'true';
    }

    if (property.valueType === 'select') {
        return property.options[0]?.value ?? '';
    }

    return '';
};

const shouldShowFilterValue = (operator: ViewPropertyFilterOperator) =>
    operator !== 'exists' && operator !== 'notExists';

const isSearchTextOperator = (operator: ViewPropertyFilterOperator) =>
    operator === 'contains' || operator === 'notContains';

const getFilterInputType = (property: NotePropertyKeySummary, operator: ViewPropertyFilterOperator) => {
    if (property.valueType === 'date') {
        return 'date';
    }

    if (property.valueType === 'number') {
        return 'number';
    }

    if (property.valueType === 'url' && !isSearchTextOperator(operator)) {
        return 'url';
    }

    return 'text';
};

const getFilterInputPlaceholder = (property: NotePropertyKeySummary, operator: ViewPropertyFilterOperator) => {
    if (property.valueType === 'url') {
        return isSearchTextOperator(operator) ? 'example.com' : 'https://example.com';
    }

    if (property.valueType === 'text') {
        return 'Value';
    }

    return undefined;
};

const ViewDialog = ({
    open,
    mode,
    initialView = null,
    availableTags,
    availableProperties,
    isTagsLoading = false,
    isPropertiesLoading = false,
    onClose,
    onSubmit,
}: ViewDialogProps) => {
    const [draft, setDraft] = useState(() => createViewDraft(initialView));
    const {
        defaultTemplateNoteId,
        title,
        displayType,
        tableColumns,
        tablePropertyKeys,
        boardGroupByPropertyKey,
        calendarDateField,
        calendarDatePropertyKey,
        tagInput,
        matchMode,
        query,
        pinned,
        updatedWithinDays,
        sortBy,
        sortOrder,
        limit,
        filters,
    } = draft;
    const updateDraft = (patch: Partial<typeof draft>) => setDraft((current) => ({ ...current, ...patch }));
    const [isTagFilterOpen, setIsTagFilterOpen] = useState((initialView?.tagNames.length ?? 0) > 0);
    const [formError, setFormError] = useState('');

    const propertyByKey = useMemo(
        () => new Map(availableProperties.map((property) => [property.key, property])),
        [availableProperties],
    );

    useEffect(() => {
        if (!open) {
            return;
        }

        setDraft(createViewDraft(initialView));
        setIsTagFilterOpen((initialView?.tagNames.length ?? 0) > 0);
        setFormError('');
    }, [initialView, open]);

    const selectedTagNames = normalizeViewTagFilterNames([tagInput]);
    const showTagFilter = isTagFilterOpen || selectedTagNames.length > 0;
    const isAllNotesView =
        !showTagFilter && filters.length === 0 && !query.trim() && !pinned && updatedWithinDays === null;
    const savedUpdatedPeriod = initialView?.updatedWithinDays ?? null;
    const hasCustomUpdatedPeriod = !UPDATED_CHOICES.some(({ days }) => days === savedUpdatedPeriod);
    const boardGroupProperties = availableProperties.filter(
        (property) => property.valueType === 'select' && property.options.length > 0,
    );
    const calendarDateProperties = availableProperties.filter((property) => property.valueType === 'date');
    const isCalendarDatePropertyUnavailable =
        calendarDateField === 'property' &&
        Boolean(calendarDatePropertyKey) &&
        !calendarDateProperties.some((property) => property.key === calendarDatePropertyKey);

    const toggleTagName = (tagName: string) => {
        const nextTagNames = selectedTagNames.includes(tagName)
            ? selectedTagNames.filter((value) => value !== tagName)
            : [...selectedTagNames, tagName];

        updateDraft({ tagInput: nextTagNames.join(', ') });
        setFormError('');
    };

    const handleAddTagFilter = () => {
        setIsTagFilterOpen(true);
        setFormError('');
    };

    const removeTagFilter = () => {
        updateDraft({ tagInput: '', matchMode: 'and' });
        setIsTagFilterOpen(false);
        setFormError('');
    };

    const handleAddPropertyFilter = () => {
        if (availableProperties.length === 0) {
            setFormError('Create a shared property before adding a filter.');
            return;
        }

        updateDraft({
            filters: [
                ...filters,
                {
                    id: createFilterId(filters.length),
                    key: '',
                    operator: 'exists',
                    value: '',
                },
            ],
        });
        setFormError('');
    };

    const updateFilter = (id: string, patch: Partial<PropertyFilterDraft>) => {
        setDraft((current) => ({
            ...current,
            filters: current.filters.map((filter) => {
                if (filter.id !== id) {
                    return filter;
                }

                const nextFilter = { ...filter, ...patch };
                const property = propertyByKey.get(nextFilter.key);
                const operators = getOperatorsForProperty(property);

                if (!operators.includes(nextFilter.operator)) {
                    nextFilter.operator = getDefaultOperator(property);
                }

                if ('key' in patch) {
                    nextFilter.value = getDefaultValue(property);
                    nextFilter.operator = getDefaultOperator(property);
                }

                return nextFilter;
            }),
        }));
        setFormError('');
    };

    const removeFilter = (id: string) => {
        updateDraft({ filters: filters.filter((filter) => filter.id !== id) });
        setFormError('');
    };

    return (
        <Modal isOpen={open} onClose={onClose} variant="form" className="sm:max-w-[720px]">
            <Modal.Header title={mode === 'create' ? 'Create view' : 'Edit view'} onClose={onClose} />
            <Modal.Body>
                <form
                    id="view-form"
                    className="flex flex-col gap-5"
                    onSubmit={(event) => {
                        event.preventDefault();

                        const tagNames = normalizeViewTagFilterNames([tagInput]);

                        if (showTagFilter && tagNames.length === 0) {
                            setFormError('Choose at least one tag, or remove this tag filter.');
                            return;
                        }

                        const missingPropertyFilter = filters.find(
                            (filter) => !filter.key || !propertyByKey.has(filter.key),
                        );

                        if (missingPropertyFilter) {
                            setFormError('Choose a property for every filter.');
                            return;
                        }

                        const boardGroupProperty = propertyByKey.get(boardGroupByPropertyKey);

                        if (
                            displayType === 'board' &&
                            (!boardGroupProperty ||
                                boardGroupProperty.valueType !== 'select' ||
                                boardGroupProperty.options.length === 0)
                        ) {
                            setFormError('Choose a select property with at least one option for the board columns.');
                            return;
                        }

                        const calendarDateProperty = propertyByKey.get(calendarDatePropertyKey);

                        if (
                            displayType === 'calendar' &&
                            calendarDateField === 'property' &&
                            (!calendarDateProperty || calendarDateProperty.valueType !== 'date')
                        ) {
                            setFormError('Choose a date property for the calendar.');
                            return;
                        }

                        const propertyFilters = filters.map((filter) => {
                            const property = propertyByKey.get(filter.key);

                            return {
                                key: property?.key ?? filter.key,
                                valueType: property?.valueType ?? 'text',
                                operator: filter.operator,
                                value: shouldShowFilterValue(filter.operator) ? filter.value : null,
                            };
                        });

                        const hasIncompleteFilter = propertyFilters.some(
                            (filter) => shouldShowFilterValue(filter.operator) && !filter.value?.trim(),
                        );

                        if (hasIncompleteFilter) {
                            setFormError('Fill every filter value, or switch it to is set / is empty.');
                            return;
                        }

                        onSubmit({
                            defaultTemplateNoteId,
                            title,
                            displayType,
                            displayOptions: normalizeViewDisplayOptions({
                                tableColumns,
                                tablePropertyKeys,
                                boardGroupByPropertyKey,
                                calendarDateField,
                                calendarDatePropertyKey,
                            }),
                            tagNames,
                            mode: matchMode,
                            propertyFilters,
                            query: query.trim(),
                            pinned,
                            updatedWithinDays,
                            sortBy,
                            sortOrder,
                            limit: Number(limit),
                        });
                    }}
                >
                    <div className="flex flex-col gap-2">
                        <Label htmlFor="view-title" size="md">
                            View name
                        </Label>
                        <Input
                            variant="raised"
                            id="view-title"
                            value={title}
                            onChange={(event) => updateDraft({ title: event.target.value })}
                            placeholder="View name"
                            autoFocus
                        />
                    </div>

                    <section className="flex flex-col gap-3 border-b border-border-subtle pb-5">
                        <div className="min-w-0">
                            <Label size="md">Display format</Label>
                            <Text as="p" variant="meta" tone="tertiary" className="mt-1">
                                Show the same note set as a list, table, property board, or calendar.
                            </Text>
                        </div>
                        <ToggleGroup
                            type="single"
                            value={displayType}
                            onValueChange={(value) => {
                                if (
                                    value === 'list' ||
                                    value === 'table' ||
                                    value === 'board' ||
                                    value === 'calendar'
                                ) {
                                    updateDraft({ displayType: value });

                                    if (
                                        value === 'board' &&
                                        !boardGroupProperties.some(
                                            (property) => property.key === boardGroupByPropertyKey,
                                        )
                                    ) {
                                        updateDraft({ boardGroupByPropertyKey: boardGroupProperties[0]?.key ?? '' });
                                    }

                                    setFormError('');
                                }
                            }}
                            variant="quiet"
                            size="sm"
                            className="self-start"
                        >
                            <ToggleGroupItem value="list" aria-label="Show as list">
                                List
                            </ToggleGroupItem>
                            <ToggleGroupItem value="table" aria-label="Show as table">
                                Table
                            </ToggleGroupItem>
                            <ToggleGroupItem value="board" aria-label="Show as board">
                                Board
                            </ToggleGroupItem>
                            <ToggleGroupItem value="calendar" aria-label="Show as calendar">
                                Calendar
                            </ToggleGroupItem>
                        </ToggleGroup>
                        {displayType === 'table' ? (
                            <details className="border-t border-border-subtle/80 pt-3">
                                <summary className="focus-ring-soft cursor-pointer rounded-[8px] text-sm font-medium text-fg-secondary outline-none">
                                    Table columns
                                </summary>
                                <div className="mt-3">
                                    <ViewTableColumnsEditor
                                        columns={tableColumns}
                                        propertyKeys={tablePropertyKeys}
                                        availableProperties={availableProperties}
                                        onColumnsChange={(tableColumns) => updateDraft({ tableColumns })}
                                        onPropertyKeysChange={(tablePropertyKeys) => updateDraft({ tablePropertyKeys })}
                                    />
                                </div>
                            </details>
                        ) : null}
                        {displayType === 'board' ? (
                            <div className="border-t border-border-subtle/80 pt-3">
                                <div className="flex flex-col gap-2">
                                    <Label id="view-board-group-label" htmlFor="view-board-group" size="sm">
                                        Board columns
                                    </Label>
                                    <Select
                                        variant="raised"
                                        id="view-board-group"
                                        value={boardGroupByPropertyKey || BOARD_GROUP_PLACEHOLDER_VALUE}
                                        aria-labelledby="view-board-group-label"
                                        className="w-full"
                                        onValueChange={(value) => {
                                            if (value !== BOARD_GROUP_PLACEHOLDER_VALUE) {
                                                updateDraft({ boardGroupByPropertyKey: value });
                                                setFormError('');
                                            }
                                        }}
                                    >
                                        <SelectItem value={BOARD_GROUP_PLACEHOLDER_VALUE} disabled>
                                            Choose a select property
                                        </SelectItem>
                                        {boardGroupProperties.map((property) => (
                                            <SelectItem key={property.key} value={property.key}>
                                                {property.name} · {property.options.length} columns
                                            </SelectItem>
                                        ))}
                                    </Select>
                                    <Text as="p" variant="meta" tone="tertiary">
                                        Moving a card changes this property. Notes without a value stay in Unassigned.
                                    </Text>
                                    {boardGroupProperties.length === 0 && !isPropertiesLoading ? (
                                        <Text as="p" variant="meta" tone="error">
                                            Create a shared select property with options before using a board.
                                        </Text>
                                    ) : null}
                                </div>
                                <details className="mt-3 border-t border-border-subtle/80 pt-3">
                                    <summary className="focus-ring-soft cursor-pointer rounded-[8px] text-sm font-medium text-fg-secondary outline-none">
                                        Card fields
                                    </summary>
                                    <div className="mt-3">
                                        <ViewTableColumnsEditor
                                            target="board"
                                            columns={tableColumns}
                                            propertyKeys={tablePropertyKeys}
                                            availableProperties={availableProperties.filter(
                                                (property) => property.key !== boardGroupByPropertyKey,
                                            )}
                                            onColumnsChange={(tableColumns) => updateDraft({ tableColumns })}
                                            onPropertyKeysChange={(tablePropertyKeys) =>
                                                updateDraft({ tablePropertyKeys })
                                            }
                                        />
                                    </div>
                                </details>
                            </div>
                        ) : null}
                        {displayType === 'calendar' ? (
                            <div className="border-t border-border-subtle/80 pt-3">
                                <div className="flex flex-col gap-2">
                                    <Label id="view-calendar-date-label" htmlFor="view-calendar-date" size="sm">
                                        Place notes by
                                    </Label>
                                    <Select
                                        variant="raised"
                                        id="view-calendar-date"
                                        value={
                                            calendarDateField === 'property' && calendarDatePropertyKey
                                                ? `property:${calendarDatePropertyKey}`
                                                : calendarDateField
                                        }
                                        aria-labelledby="view-calendar-date-label"
                                        className="w-full"
                                        onValueChange={(value) => {
                                            if (value === 'createdAt' || value === 'updatedAt') {
                                                updateDraft({ calendarDateField: value, calendarDatePropertyKey: '' });
                                                setFormError('');
                                                return;
                                            }

                                            if (value.startsWith('property:')) {
                                                const propertyKey = value.slice('property:'.length);
                                                const property = propertyByKey.get(propertyKey);

                                                if (property?.valueType === 'date') {
                                                    updateDraft({
                                                        calendarDateField: 'property',
                                                        calendarDatePropertyKey: property.key,
                                                    });
                                                    setFormError('');
                                                }
                                            }
                                        }}
                                    >
                                        <SelectItem value="createdAt">Created date</SelectItem>
                                        <SelectItem value="updatedAt">Updated date</SelectItem>
                                        {isCalendarDatePropertyUnavailable ? (
                                            <SelectItem value={`property:${calendarDatePropertyKey}`} disabled>
                                                {calendarDatePropertyKey} · unavailable
                                            </SelectItem>
                                        ) : null}
                                        {calendarDateProperties.map((property) => (
                                            <SelectItem key={property.key} value={`property:${property.key}`}>
                                                {property.name} · date property
                                            </SelectItem>
                                        ))}
                                    </Select>
                                    <Text as="p" variant="meta" tone="tertiary">
                                        The calendar loads every matching note in the visible month. Date properties use
                                        their saved day; reminders are not included.
                                    </Text>
                                </div>
                            </div>
                        ) : null}
                    </section>

                    <section className="flex flex-col gap-3 border-b border-border-subtle pb-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0">
                                <Label size="md">Filters</Label>
                                <Text as="p" variant="meta" tone="tertiary" className="mt-1">
                                    Use properties for structured fields, and tags for loose topics or context.
                                </Text>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <Button type="button" variant="raised" size="sm" onClick={handleAddPropertyFilter}>
                                    Add property filter
                                </Button>
                                {!showTagFilter && (
                                    <Button type="button" variant="raised" size="sm" onClick={handleAddTagFilter}>
                                        Add tag filter
                                    </Button>
                                )}
                            </div>
                        </div>

                        <div className="grid gap-3 sm:grid-cols-2">
                            <div className="flex flex-col gap-2">
                                <Label htmlFor="view-words" size="sm">
                                    Words
                                </Label>
                                <Input
                                    variant="raised"
                                    id="view-words"
                                    value={query}
                                    onChange={(event) => updateDraft({ query: event.target.value })}
                                />
                            </div>
                            <div className="flex flex-col gap-2">
                                <Label id="view-updated-label" htmlFor="view-updated" size="sm">
                                    Updated
                                </Label>
                                <Select
                                    variant="raised"
                                    id="view-updated"
                                    aria-labelledby="view-updated-label"
                                    className="w-full"
                                    value={String(updatedWithinDays ?? ANY_UPDATED_PERIOD)}
                                    onValueChange={(value) =>
                                        updateDraft({
                                            updatedWithinDays: value === ANY_UPDATED_PERIOD ? null : Number(value),
                                        })
                                    }
                                >
                                    {UPDATED_CHOICES.map(({ days, label }) => (
                                        <SelectItem key={label} value={String(days ?? ANY_UPDATED_PERIOD)}>
                                            {label}
                                        </SelectItem>
                                    ))}
                                    {hasCustomUpdatedPeriod && (
                                        <SelectItem value={String(savedUpdatedPeriod)}>
                                            Last {savedUpdatedPeriod} {savedUpdatedPeriod === 1 ? 'day' : 'days'}
                                        </SelectItem>
                                    )}
                                </Select>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <Checkbox
                                id="view-pinned-only"
                                size="sm"
                                checked={pinned}
                                onChange={(event) => updateDraft({ pinned: event.target.checked })}
                            />
                            <Label htmlFor="view-pinned-only" size="sm" className="cursor-pointer">
                                Pinned only
                            </Label>
                        </div>

                        {isAllNotesView ? (
                            <div className="rounded-[16px] border border-dashed border-border-subtle bg-elevated/60 px-4 py-3">
                                <Text as="p" variant="label" tone="default">
                                    All notes
                                </Text>
                                <Text as="p" variant="meta" tone="tertiary" className="mt-1">
                                    Add a property filter, a tag filter, or leave this view open to all notes.
                                </Text>
                            </div>
                        ) : null}

                        {filters.length > 0 ? (
                            <div className="flex flex-col gap-2.5">
                                {filters.map((filter) => {
                                    const property = propertyByKey.get(filter.key);
                                    const operators = getOperatorsForProperty(property);

                                    return (
                                        <div
                                            key={filter.id}
                                            className="grid gap-2 rounded-[16px] border border-border-subtle p-3 md:grid-cols-[minmax(0,1fr)_minmax(10.5rem,12rem)_minmax(0,1fr)_auto] md:items-center"
                                        >
                                            <Select
                                                variant="raised"
                                                value={filter.key || PROPERTY_PLACEHOLDER_VALUE}
                                                ariaLabel="Property filter property"
                                                className="w-full min-w-0"
                                                onValueChange={(value) => {
                                                    if (value === PROPERTY_PLACEHOLDER_VALUE) {
                                                        return;
                                                    }

                                                    updateFilter(filter.id, { key: value });
                                                }}
                                            >
                                                <SelectItem value={PROPERTY_PLACEHOLDER_VALUE} disabled>
                                                    Choose property
                                                </SelectItem>
                                                {availableProperties.map((propertyOption) => (
                                                    <SelectItem key={propertyOption.key} value={propertyOption.key}>
                                                        {propertyOption.name}
                                                    </SelectItem>
                                                ))}
                                            </Select>

                                            <Select
                                                variant="raised"
                                                value={filter.operator}
                                                disabled={!property}
                                                ariaLabel="Property filter operator"
                                                className="w-full min-w-0"
                                                onValueChange={(value) =>
                                                    updateFilter(filter.id, {
                                                        operator: value as ViewPropertyFilterOperator,
                                                    })
                                                }
                                            >
                                                {operators.map((operator) => (
                                                    <SelectItem key={operator} value={operator}>
                                                        {getViewPropertyOperatorLabel(operator)}
                                                    </SelectItem>
                                                ))}
                                            </Select>

                                            {shouldShowFilterValue(filter.operator) && property ? (
                                                property.valueType === 'select' ? (
                                                    <Select
                                                        variant="raised"
                                                        value={filter.value}
                                                        ariaLabel="Property filter value"
                                                        className="w-full min-w-0"
                                                        onValueChange={(value) => updateFilter(filter.id, { value })}
                                                    >
                                                        {property.options.map((option) => (
                                                            <SelectItem key={option.value} value={option.value}>
                                                                {option.label}
                                                            </SelectItem>
                                                        ))}
                                                    </Select>
                                                ) : property.valueType === 'boolean' ? (
                                                    <Select
                                                        variant="raised"
                                                        value={filter.value || 'true'}
                                                        ariaLabel="Property filter value"
                                                        className="w-full min-w-0"
                                                        onValueChange={(value) => updateFilter(filter.id, { value })}
                                                    >
                                                        <SelectItem value="true">True</SelectItem>
                                                        <SelectItem value="false">False</SelectItem>
                                                    </Select>
                                                ) : (
                                                    <Input
                                                        variant="raised"
                                                        type={getFilterInputType(property, filter.operator)}
                                                        value={filter.value}
                                                        onChange={(event) =>
                                                            updateFilter(filter.id, { value: event.target.value })
                                                        }
                                                        placeholder={getFilterInputPlaceholder(
                                                            property,
                                                            filter.operator,
                                                        )}
                                                        aria-label="Property filter value"
                                                    />
                                                )
                                            ) : (
                                                <Text as="span" variant="label" tone="tertiary">
                                                    {property ? 'No value needed' : 'Choose a property first'}
                                                </Text>
                                            )}

                                            <Button
                                                type="button"
                                                variant="raised"
                                                size="sm"
                                                onClick={() => removeFilter(filter.id)}
                                            >
                                                Remove
                                            </Button>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : null}

                        {showTagFilter ? (
                            <div className="flex flex-col gap-3 rounded-[16px] border border-border-subtle p-3">
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <Text as="p" variant="label" tone="default">
                                            Tag filter
                                        </Text>
                                        <Text as="p" variant="meta" tone="tertiary" className="mt-1">
                                            Match notes by selected tags.
                                        </Text>
                                    </div>
                                    <Button type="button" variant="raised" size="sm" onClick={removeTagFilter}>
                                        Remove
                                    </Button>
                                </div>

                                <div className="flex flex-col gap-2">
                                    <Label htmlFor="view-tags" size="sm">
                                        Tag names
                                    </Label>
                                    <Textarea
                                        id="view-tags"
                                        value={tagInput}
                                        onChange={(event) => {
                                            updateDraft({ tagInput: event.target.value });
                                            setFormError('');
                                        }}
                                        placeholder="Enter tag names"
                                        size="sm"
                                    />
                                    <Text as="p" variant="meta" tone="tertiary">
                                        You can use tags only, properties only, both together, or no filters.
                                    </Text>
                                </div>

                                {selectedTagNames.length > 1 ? (
                                    <div className="flex flex-col gap-2">
                                        <Label size="sm">Tag match</Label>
                                        <ToggleGroup
                                            type="single"
                                            value={matchMode}
                                            onValueChange={(value) => {
                                                if (value === 'and' || value === 'or') {
                                                    updateDraft({ matchMode: value });
                                                }
                                            }}
                                            variant="quiet"
                                            size="sm"
                                            className="self-start"
                                        >
                                            <ToggleGroupItem value="and" aria-label={getViewTagFilterMatchLabel('and')}>
                                                AND
                                            </ToggleGroupItem>
                                            <ToggleGroupItem value="or" aria-label={getViewTagFilterMatchLabel('or')}>
                                                OR
                                            </ToggleGroupItem>
                                        </ToggleGroup>
                                        <Text as="p" variant="meta" tone="tertiary">
                                            AND requires every selected tag. OR accepts any selected tag.
                                        </Text>
                                    </div>
                                ) : null}

                                <div className="flex items-center justify-between gap-3">
                                    <Label size="sm">Existing tags</Label>
                                    <Text as="span" variant="meta" tone="tertiary">
                                        {isTagsLoading ? 'Loading...' : `${availableTags.length} available`}
                                    </Text>
                                </div>
                                {availableTags.length > 0 ? (
                                    <div className="max-h-44 overflow-y-auto rounded-[16px] border border-border-subtle bg-hover-subtle/60 p-3">
                                        <div className="flex flex-wrap gap-2">
                                            {availableTags.map((tag) => {
                                                const isSelected = selectedTagNames.includes(tag.name);

                                                return (
                                                    <button
                                                        key={tag.id}
                                                        type="button"
                                                        className={`focus-ring-soft inline-flex min-h-8 max-[999px]:min-h-10 items-center rounded-md border px-3 py-1.5 text-sm font-medium transition-colors ${
                                                            isSelected
                                                                ? 'border-border-secondary bg-elevated text-fg-default'
                                                                : 'border-border-subtle bg-transparent text-fg-secondary hover:border-border-secondary hover:bg-elevated hover:text-fg-default'
                                                        }`}
                                                        aria-pressed={isSelected}
                                                        onClick={() => toggleTagName(tag.name)}
                                                    >
                                                        {tag.name}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <Text as="p" variant="meta" tone="tertiary">
                                        No tags yet. You can still type tag names manually.
                                    </Text>
                                )}
                            </div>
                        ) : null}

                        <Text as="p" variant="meta" tone={formError ? 'error' : 'tertiary'}>
                            {formError ||
                                (isPropertiesLoading || isTagsLoading
                                    ? 'Loading filter options...'
                                    : `${availableProperties.length} properties · ${availableTags.length} tags available`)}
                        </Text>
                    </section>

                    {displayType === 'calendar' ? (
                        <div className="rounded-[16px] border border-dashed border-border-subtle bg-subtle/40 px-4 py-3">
                            <Text as="p" variant="label" weight="semibold">
                                Month view
                            </Text>
                            <Text as="p" variant="meta" tone="tertiary" className="mt-1">
                                Calendar views use month navigation instead of row sorting or pagination.
                            </Text>
                        </div>
                    ) : (
                        <details className="group pb-1">
                            <summary className="focus-ring-soft -mx-2 flex cursor-pointer list-none items-center justify-between gap-3 rounded-[12px] px-2 py-1.5 outline-none transition-colors hover:bg-hover-subtle [&::-webkit-details-marker]:hidden">
                                <span className="min-w-0">
                                    <Text as="span" variant="meta" weight="bold" tone="muted" className="block">
                                        Sort and page size
                                    </Text>
                                    <Text as="span" variant="meta" tone="tertiary" className="mt-1 block">
                                        {getViewSortSummary(sortBy, sortOrder)} ·{' '}
                                        {displayType === 'board'
                                            ? `${limit} ${Number(limit) === 1 ? 'card' : 'cards'} per column`
                                            : `${limit} ${Number(limit) === 1 ? 'row' : 'rows'}`}
                                    </Text>
                                </span>
                                <Icon.ChevronDown
                                    aria-hidden="true"
                                    className="size-4 shrink-0 text-fg-tertiary transition-transform duration-200 group-open:rotate-180"
                                />
                            </summary>

                            <Text as="p" variant="meta" tone="tertiary" className="mt-3">
                                {displayType === 'board'
                                    ? 'Controls how many cards each board column loads at a time.'
                                    : 'Controls how many matching notes appear on each view page.'}
                            </Text>
                            <div className="mt-4 grid gap-4 md:grid-cols-3">
                                <div className="flex flex-col gap-2">
                                    <Label id="view-sort-by-label" htmlFor="view-sort-by" size="sm">
                                        Sort by
                                    </Label>
                                    <Select
                                        variant="raised"
                                        id="view-sort-by"
                                        value={sortBy}
                                        aria-labelledby="view-sort-by-label"
                                        onValueChange={(value) => updateDraft({ sortBy: value as ViewSortBy })}
                                    >
                                        <SelectItem value="updatedAt">Updated time</SelectItem>
                                        <SelectItem value="createdAt">Created time</SelectItem>
                                        <SelectItem value="title">Title</SelectItem>
                                    </Select>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <Label id="view-sort-order-label" htmlFor="view-sort-order" size="sm">
                                        Order
                                    </Label>
                                    <Select
                                        variant="raised"
                                        id="view-sort-order"
                                        value={sortOrder}
                                        aria-labelledby="view-sort-order-label"
                                        onValueChange={(value) => updateDraft({ sortOrder: value as ViewSortOrder })}
                                    >
                                        <SelectItem value="desc">Descending</SelectItem>
                                        <SelectItem value="asc">Ascending</SelectItem>
                                    </Select>
                                </div>
                                <div className="flex flex-col gap-2">
                                    <Label id="view-limit-label" htmlFor="view-limit" size="sm">
                                        {displayType === 'board' ? 'Cards per load' : 'Rows per page'}
                                    </Label>
                                    <Select
                                        variant="raised"
                                        id="view-limit"
                                        value={limit}
                                        aria-labelledby="view-limit-label"
                                        onValueChange={(limit) => updateDraft({ limit })}
                                    >
                                        <SelectItem value="3">
                                            3 {displayType === 'board' ? 'cards' : 'rows'}
                                        </SelectItem>
                                        <SelectItem value="5">
                                            5 {displayType === 'board' ? 'cards' : 'rows'}
                                        </SelectItem>
                                        <SelectItem value="8">
                                            8 {displayType === 'board' ? 'cards' : 'rows'}
                                        </SelectItem>
                                        <SelectItem value="10">
                                            10 {displayType === 'board' ? 'cards' : 'rows'}
                                        </SelectItem>
                                        <SelectItem value="12">
                                            12 {displayType === 'board' ? 'cards' : 'rows'}
                                        </SelectItem>
                                    </Select>
                                </div>
                            </div>
                        </details>
                    )}
                    <ViewTemplatePicker
                        workspaceId={initialView?.workspaceId}
                        value={defaultTemplateNoteId}
                        onChange={(defaultTemplateNoteId) => updateDraft({ defaultTemplateNoteId })}
                    />
                </form>
            </Modal.Body>
            <Modal.Footer>
                <ModalActionRow>
                    <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" size="sm" form="view-form">
                        {mode === 'create' ? 'Create view' : 'Save view'}
                    </Button>
                </ModalActionRow>
            </Modal.Footer>
        </Modal>
    );
};

export default ViewDialog;
