import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import NoteFilters from './NoteFilters';

describe('<NoteFilters />', () => {
    it('applies the sort field and pinned-first preference', async () => {
        const onPinnedFirstChange = vi.fn();
        const onSortByChange = vi.fn();
        render(
            <NoteFilters
                sortBy="updatedAt"
                onSortByChange={onSortByChange}
                sortOrder="desc"
                onSortOrderChange={vi.fn()}
                pinnedFirst={false}
                onPinnedFirstChange={onPinnedFirstChange}
            />,
        );
        expect(screen.getByRole('radio', { name: 'Updated' })).toBeChecked();
        await userEvent.click(screen.getByRole('radio', { name: 'Title' }));
        expect(onSortByChange).toHaveBeenCalledWith('title');
        await userEvent.click(screen.getByRole('checkbox', { name: 'Pinned First' }));
        expect(onPinnedFirstChange).toHaveBeenCalledWith(true);
    });
});
