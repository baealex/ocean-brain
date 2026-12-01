import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NoteListFilter } from '~/models/note-list.model';
import { ALL_LISTED_WORKSPACES } from '~/modules/workspace-scope';
import { createTestQueryClient } from '~/test/test-utils';

import NoteListFilterBar from './NoteListFilterBar';

const filter: NoteListFilter = {
    workspaceId: null,
    query: '',
    tagNames: [],
    mode: 'and',
    propertyFilters: [],
    pinned: false,
    updatedWithinDays: null,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    pinnedFirst: false,
};

const renderBar = (current: NoteListFilter, onChange = vi.fn()) => {
    render(
        <QueryClientProvider client={createTestQueryClient()}>
            <NoteListFilterBar
                filter={current}
                tagScope={ALL_LISTED_WORKSPACES}
                onChange={onChange}
                onClear={vi.fn()}
                panel={null}
                onPanelChange={vi.fn()}
                saveForm={null}
                displaySettings={null}
            />
        </QueryClientProvider>,
    );
    return onChange;
};

describe('<NoteListFilterBar />', () => {
    it('replaces the history entry while the user types a query', async () => {
        const user = userEvent.setup();
        const onChange = renderBar(filter);

        await user.type(screen.getByRole('searchbox', { name: 'Filter notes by words' }), 'review');

        await waitFor(() => expect(onChange).toHaveBeenCalledWith({ query: 'review' }, { replace: true }));
    });

    it('keeps a new history entry when the query filter is removed', async () => {
        const user = userEvent.setup();
        const onChange = renderBar({ ...filter, query: 'review' });

        await user.click(screen.getByRole('button', { name: 'Remove filter Words: review' }));

        expect(onChange).toHaveBeenCalledWith({ query: '' });
    });
});
