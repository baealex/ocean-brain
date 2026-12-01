import { useState } from 'react';
import type { NotePropertyKeySummary } from '~/apis/note.api';
import * as Icon from '~/components/icon';
import { Dropdown, Pagination, SurfaceCard } from '~/components/shared';
import { Button, MoreButton, Text } from '~/components/ui';
import type { View, ViewDisplayOptions, ViewSortBy, ViewSortOrder } from '~/models/view.model';
import {
    formatViewPropertyFilter,
    formatViewTagFilterName,
    getViewTagFilterMatchToken,
} from '~/modules/view-dashboard';
import type { ViewNavigationState, ViewRouteStateUpdater } from '~/modules/view-route-state';
import useViewNotes from './useViewNotes';
import ViewHeader from './ViewHeader';
import ViewNoteCreateButton from './ViewNoteCreateButton';
import ViewRenderer from './ViewRenderer';
import ViewSortMenu from './ViewSortMenu';
import ViewTableColumnsDialog from './ViewTableColumnsDialog';

interface ViewCardProps {
    readOnly?: boolean;
    view: View;
    onEdit: () => void;
    onDuplicate?: () => void;
    onDelete?: () => void;
    onSaveSort?: (sortBy: ViewSortBy, sortOrder: ViewSortOrder) => Promise<void>;
    onSaveColumns?: (options: ViewDisplayOptions) => Promise<boolean>;
    onMoveUp?: () => void;
    onMoveDown?: () => void;
    dragHandle?: React.ReactNode;
    availableProperties?: NotePropertyKeySummary[];
    isPropertiesLoading?: boolean;
    isPropertiesError?: boolean;
    onRetryProperties?: () => void;
    navigationState?: ViewNavigationState;
    onNavigationStateChange?: (updater: ViewRouteStateUpdater) => void;
}

const ViewCard = ({
    readOnly = false,
    view,
    onEdit,
    onDuplicate,
    onDelete,
    onSaveSort,
    onSaveColumns,
    onMoveUp,
    onMoveDown,
    dragHandle,
    availableProperties = [],
    isPropertiesLoading = false,
    isPropertiesError = false,
    onRetryProperties = () => undefined,
    navigationState = {},
    onNavigationStateChange = () => undefined,
}: ViewCardProps) => {
    const [isSavingSort, setIsSavingSort] = useState(false);
    const [isColumnsOpen, setIsColumnsOpen] = useState(false);
    const isBoard = view.displayType === 'board';
    const isCalendar = view.displayType === 'calendar';
    const {
        page,
        offset,
        sortBy,
        sortOrder,
        hasCustomSort,
        notes,
        totalCount,
        lastPage,
        isPending,
        isError,
        isPlaceholderData,
        refetch,
        setViewSort,
        updateViewSort,
    } = useViewNotes(view, navigationState, onNavigationStateChange);
    const tagMatchToken = getViewTagFilterMatchToken(view.mode);
    const conditionLabels = [
        ...(view.allWorkspaces ? ['All workspaces'] : []),
        ...(view.query ? [`Words: ${view.query}`] : []),
        ...(view.pinned ? ['Pinned only'] : []),
        ...(view.updatedWithinDays ? [`Updated in the last ${view.updatedWithinDays} days`] : []),
    ];
    const hasFilters = view.tagNames.length > 0 || view.propertyFilters.length > 0 || conditionLabels.length > 0;
    const boardGroupProperty = isBoard
        ? availableProperties.find((property) => property.key === view.displayOptions.boardGroupByPropertyKey)
        : null;
    const calendarDateProperty = isCalendar
        ? availableProperties.find((property) => property.key === view.displayOptions.calendarDatePropertyKey)
        : null;
    const calendarDateLabel =
        view.displayOptions.calendarDateField === 'property'
            ? (calendarDateProperty?.name ?? view.displayOptions.calendarDatePropertyKey ?? 'date property')
            : view.displayOptions.calendarDateField === 'updatedAt'
              ? 'updated date'
              : 'created date';
    const boardGroupLabel = boardGroupProperty?.name ?? view.displayOptions.boardGroupByPropertyKey;
    const layoutDetail = isCalendar
        ? `By ${calendarDateLabel}`
        : isBoard && boardGroupLabel
          ? `Grouped by ${boardGroupLabel}`
          : null;
    const filterParts = [
        ...view.tagNames.map((tagName, index) => ({
            key: `tag-${tagName}`,
            separator: index > 0 ? ` ${tagMatchToken} ` : ' · ',
            label: formatViewTagFilterName(tagName),
        })),
        ...view.propertyFilters.map((filter) => ({
            key: `property-${filter.key}-${filter.operator}-${filter.value ?? ''}`,
            separator: ' · ',
            label: formatViewPropertyFilter(filter),
        })),
        ...conditionLabels.map((label) => ({ key: `condition-${label}`, separator: ' · ', label })),
    ];

    const saveSort = async () => {
        if (!onSaveSort) return;
        setIsSavingSort(true);
        try {
            await onSaveSort(sortBy, sortOrder);
        } finally {
            setIsSavingSort(false);
        }
    };

    return (
        <SurfaceCard flush className="flex h-full min-w-0 flex-col">
            <ViewHeader
                title={view.title}
                displayType={view.displayType}
                dragHandle={dragHandle}
                actions={
                    <>
                        {!readOnly && <ViewNoteCreateButton compact viewId={view.id} />}
                        <Dropdown
                            button={
                                <MoreButton label="View actions" className="min-h-11 min-w-11" disabled={readOnly} />
                            }
                            items={[
                                ...(onMoveUp ? [{ name: 'Move up', onClick: onMoveUp }] : []),
                                ...(onMoveDown ? [{ name: 'Move down', onClick: onMoveDown }] : []),
                                ...(onMoveUp || onMoveDown ? [{ type: 'separator' as const }] : []),
                                {
                                    name: 'Edit view',
                                    onClick: onEdit,
                                },
                                ...(isBoard && onSaveColumns
                                    ? [{ name: 'Card fields', onClick: () => setIsColumnsOpen(true) }]
                                    : []),
                                ...(onDuplicate ? [{ name: 'Duplicate view', onClick: onDuplicate }] : []),
                                ...(onDelete
                                    ? [{ type: 'separator' as const }, { name: 'Delete view', onClick: onDelete }]
                                    : []),
                            ]}
                        />
                    </>
                }
                summary={
                    layoutDetail || hasFilters ? (
                        <>
                            {layoutDetail ? <span>{layoutDetail}</span> : null}
                            {layoutDetail && hasFilters ? <span aria-hidden="true"> · </span> : null}
                            {hasFilters ? (
                                <span role="group" aria-label="View filters">
                                    {filterParts.map((part, index) => (
                                        <span key={part.key}>
                                            {index > 0 ? <span aria-hidden="true">{part.separator}</span> : null}
                                            <span>{part.label}</span>
                                        </span>
                                    ))}
                                </span>
                            ) : null}
                        </>
                    ) : null
                }
                controls={
                    !isBoard && !isCalendar ? (
                        <div
                            role="group"
                            aria-label={`${view.title} sort`}
                            className="flex flex-wrap items-center gap-1"
                        >
                            <ViewSortMenu
                                sortBy={sortBy}
                                sortOrder={sortOrder}
                                disabled={isSavingSort}
                                onChange={setViewSort}
                            />
                            {view.displayType === 'table' && onSaveColumns && !readOnly ? (
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    className="min-h-11"
                                    onClick={() => setIsColumnsOpen(true)}
                                    disabled={isSavingSort}
                                >
                                    <Icon.Grid className="size-4" />
                                    Columns
                                </Button>
                            ) : null}
                            {hasCustomSort ? (
                                <>
                                    {onSaveSort && !readOnly ? (
                                        <Button
                                            type="button"
                                            variant="raised"
                                            size="sm"
                                            className="min-h-11"
                                            isLoading={isSavingSort}
                                            onClick={() => void saveSort()}
                                        >
                                            Save default sort
                                        </Button>
                                    ) : null}
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="min-h-11"
                                        disabled={isSavingSort}
                                        onClick={() => setViewSort(view.sortBy, view.sortOrder)}
                                    >
                                        Reset sort
                                    </Button>
                                </>
                            ) : null}
                        </div>
                    ) : null
                }
            />

            <div className="view-body flex min-w-0 flex-1 flex-col">
                <ViewRenderer
                    readOnly={readOnly}
                    view={view}
                    notes={notes}
                    isPending={isPending}
                    isError={isError}
                    onRetry={() => void refetch()}
                    onEdit={onEdit}
                    onSortChange={updateViewSort}
                    isSortPending={isPlaceholderData || isSavingSort}
                    activeSortBy={sortBy}
                    activeSortOrder={sortOrder}
                    availableProperties={availableProperties}
                    isPropertiesLoading={isPropertiesLoading}
                    isPropertiesError={isPropertiesError}
                    onRetryProperties={onRetryProperties}
                    navigationState={navigationState}
                    onNavigationStateChange={onNavigationStateChange}
                />
            </div>

            {!isCalendar ? (
                <div className="flex flex-col gap-3 border-t border-border-subtle px-5 py-3 max-[540px]:px-4 sm:flex-row sm:items-center sm:justify-between">
                    <Text as="p" variant="meta" tone="tertiary">
                        {isBoard
                            ? `${view.limit} cards per column load`
                            : isPending || isPlaceholderData
                              ? 'Loading notes...'
                              : totalCount === 0
                                ? 'No matching notes'
                                : `Showing ${offset + 1}–${Math.min(offset + notes.length, totalCount)} of ${totalCount} notes`}
                    </Text>
                    {!isBoard && lastPage > 1 ? (
                        <Pagination
                            page={Math.min(page, lastPage)}
                            last={lastPage}
                            variant="raised"
                            className="shrink-0 sm:justify-end"
                            onChange={(nextPage) =>
                                onNavigationStateChange((current) => ({ ...current, page: nextPage }))
                            }
                        />
                    ) : null}
                </div>
            ) : null}
            {isColumnsOpen && onSaveColumns ? (
                <ViewTableColumnsDialog
                    view={view}
                    availableProperties={availableProperties}
                    isPropertiesLoading={isPropertiesLoading}
                    isPropertiesError={isPropertiesError}
                    onRetryProperties={onRetryProperties}
                    onClose={() => setIsColumnsOpen(false)}
                    onSave={onSaveColumns}
                />
            ) : null}
        </SurfaceCard>
    );
};

export default ViewCard;
