import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import type { SearchMode } from '~/apis/search.api';
import SearchModeControl from './SearchModeControl';

it('selects search methods with arrow keys and keeps their accessible names', async () => {
    const user = userEvent.setup();
    const Control = () => {
        const [mode, setMode] = useState<SearchMode>('hybrid');
        return <SearchModeControl value={mode} onChange={setMode} />;
    };
    render(<Control />);

    await user.tab();
    expect(screen.getByRole('radio', { name: 'All' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Keyword' })).toBeChecked();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Meaning' })).toBeChecked();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'All' })).toBeChecked();
});
