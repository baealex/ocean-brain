import { Checkbox, Label, Text, ToggleGroup, ToggleGroupItem } from '~/components/ui';

export type SortBy = 'updatedAt' | 'createdAt' | 'title';
export type SortOrder = 'asc' | 'desc';

interface Props {
    sortBy: SortBy;
    onSortByChange: (sortBy: SortBy) => void;
    sortOrder: SortOrder;
    onSortOrderChange: (order: SortOrder) => void;
    pinnedFirst: boolean;
    onPinnedFirstChange: (enabled: boolean) => void;
}

export default function NoteFilters({
    sortBy,
    onSortByChange,
    sortOrder,
    onSortOrderChange,
    pinnedFirst,
    onPinnedFirstChange,
}: Props) {
    return (
        <div className="grid gap-3">
            <fieldset className="min-w-0">
                <legend className="mb-1.5 text-sm font-semibold text-fg-default">Sort by</legend>
                <ToggleGroup
                    aria-label="Sort field"
                    variant="quiet"
                    type="single"
                    value={sortBy}
                    onValueChange={(value) => {
                        if (value === 'updatedAt' || value === 'createdAt' || value === 'title') onSortByChange(value);
                    }}
                    className="w-full"
                >
                    <ToggleGroupItem className="flex-1" value="updatedAt">
                        Updated
                    </ToggleGroupItem>
                    <ToggleGroupItem className="flex-1" value="createdAt">
                        Created
                    </ToggleGroupItem>
                    <ToggleGroupItem className="flex-1" value="title">
                        Title
                    </ToggleGroupItem>
                </ToggleGroup>
            </fieldset>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <Text as="span" variant="meta" weight="medium" tone="secondary">
                    Order
                </Text>
                <ToggleGroup
                    aria-label="Sort order"
                    variant="quiet"
                    size="sm"
                    type="single"
                    value={sortOrder}
                    onValueChange={(value) => {
                        if (value === 'asc' || value === 'desc') onSortOrderChange(value);
                    }}
                >
                    <ToggleGroupItem value="desc">{sortBy === 'title' ? 'Z to A' : 'Newest'}</ToggleGroupItem>
                    <ToggleGroupItem value="asc">{sortBy === 'title' ? 'A to Z' : 'Oldest'}</ToggleGroupItem>
                </ToggleGroup>
            </div>
            <Label
                htmlFor="pinnedFirst"
                size="sm"
                className="flex min-h-11 cursor-pointer items-center gap-2 border-t border-border-subtle pt-3"
            >
                <Checkbox
                    id="pinnedFirst"
                    size="sm"
                    checked={pinnedFirst}
                    onChange={(e) => onPinnedFirstChange(e.target.checked)}
                />
                <Text as="span" variant="meta" weight="medium" tone="secondary">
                    Pinned First
                </Text>
            </Label>
        </div>
    );
}
