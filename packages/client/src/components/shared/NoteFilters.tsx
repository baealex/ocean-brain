import { useState } from 'react';
import * as Icon from '~/components/icon';
import { Button, Checkbox, Label, Select, SelectItem, Text } from '~/components/ui';
import { HOME_LIMIT_OPTIONS, type HomeLimit, isHomeLimit } from '~/modules/home-pagination';

export type SortBy = 'updatedAt' | 'createdAt' | 'title';
export type SortOrder = 'asc' | 'desc';

interface Props {
    itemsPerPage: number;
    onItemsPerPageChange: (count: HomeLimit) => void;
    sortBy: SortBy;
    onSortByChange: (sortBy: SortBy) => void;
    sortOrder: SortOrder;
    onSortOrderChange: (order: SortOrder) => void;
    pinnedFirst: boolean;
    onPinnedFirstChange: (enabled: boolean) => void;
}

const toolbarDividerClassName = 'hidden h-5 w-px bg-divider sm:block';

export default function NoteFilters({
    itemsPerPage,
    onItemsPerPageChange,
    sortBy,
    onSortByChange,
    sortOrder,
    onSortOrderChange,
    pinnedFirst,
    onPinnedFirstChange,
}: Props) {
    const [isOpen, setIsOpen] = useState(false);

    return (
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:justify-end">
            <div className="sm:hidden">
                <Button
                    variant="subtle"
                    size="sm"
                    aria-expanded={isOpen}
                    aria-controls="note-filters-panel"
                    onClick={() => setIsOpen((open) => !open)}
                >
                    <Icon.SortAscending className="h-4 w-4 shrink-0" />
                    Display settings
                </Button>
            </div>
            <div
                id="note-filters-panel"
                className={`surface-base ${isOpen ? 'flex' : 'hidden'} w-full flex-wrap items-center gap-3 rounded-[16px] px-3.5 py-2.5 sm:inline-flex sm:w-auto`}
            >
                <div className="flex items-center gap-2">
                    <Icon.Grid className="h-4 w-4 shrink-0 text-fg-tertiary" />
                    <Text id="note-filters-limit-label" as="span" variant="label" weight="medium" tone="tertiary">
                        Per page
                    </Text>
                    <Select
                        value={String(itemsPerPage)}
                        aria-labelledby="note-filters-limit-label"
                        onValueChange={(value) => {
                            const nextItemsPerPage = Number(value);

                            if (isHomeLimit(nextItemsPerPage)) {
                                onItemsPerPageChange(nextItemsPerPage);
                            }
                        }}
                        variant="soft"
                        size="sm"
                    >
                        {HOME_LIMIT_OPTIONS.map((option) => (
                            <SelectItem key={option} value={String(option)}>
                                {option}
                            </SelectItem>
                        ))}
                    </Select>
                </div>

                <div className={toolbarDividerClassName} aria-hidden="true" />

                <div className="flex items-center gap-2">
                    <Icon.SortAscending className="h-4 w-4 shrink-0 text-fg-tertiary" />
                    <Text as="span" variant="label" weight="medium" tone="tertiary">
                        Sort
                    </Text>
                    <Select
                        value={sortBy}
                        ariaLabel="Sort field"
                        onValueChange={(value) => onSortByChange(value as SortBy)}
                        variant="soft"
                        size="sm"
                    >
                        <SelectItem value="updatedAt">Updated</SelectItem>
                        <SelectItem value="createdAt">Created</SelectItem>
                        <SelectItem value="title">Title</SelectItem>
                    </Select>
                    <Select
                        value={sortOrder}
                        ariaLabel="Sort order"
                        onValueChange={(value) => onSortOrderChange(value as SortOrder)}
                        variant="soft"
                        size="sm"
                    >
                        <SelectItem value="desc">{sortBy === 'title' ? 'Z to A' : 'Newest'}</SelectItem>
                        <SelectItem value="asc">{sortBy === 'title' ? 'A to Z' : 'Oldest'}</SelectItem>
                    </Select>
                </div>

                <div className={toolbarDividerClassName} aria-hidden="true" />

                <Label htmlFor="pinnedFirst" size="sm" className="flex cursor-pointer items-center gap-1.5">
                    <Checkbox
                        id="pinnedFirst"
                        size="sm"
                        checked={pinnedFirst}
                        onChange={(e) => onPinnedFirstChange(e.target.checked)}
                    />
                    <Text as="span" variant="label" weight="medium" tone="secondary">
                        Pinned First
                    </Text>
                </Label>
            </div>
        </div>
    );
}
