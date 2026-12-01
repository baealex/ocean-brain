import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { CalendarHeader } from './CalendarHeader';

describe('<CalendarHeader />', () => {
    it('labels icon-only month navigation buttons', async () => {
        const user = userEvent.setup();
        const handlePrevMonth = vi.fn();
        const handleNextMonth = vi.fn();

        render(
            <CalendarHeader
                month={6}
                year={2026}
                type="create"
                onPrevMonth={handlePrevMonth}
                onNextMonth={handleNextMonth}
                onToday={vi.fn()}
                onTypeChange={vi.fn()}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Previous month' }));
        await user.click(screen.getByRole('button', { name: 'Next month' }));

        expect(handlePrevMonth).toHaveBeenCalledTimes(1);
        expect(handleNextMonth).toHaveBeenCalledTimes(1);
    });

    it('names the last-updated placement explicitly', () => {
        render(
            <CalendarHeader
                month={6}
                year={2026}
                type="update"
                onPrevMonth={vi.fn()}
                onNextMonth={vi.fn()}
                onToday={vi.fn()}
                onTypeChange={vi.fn()}
            />,
        );

        expect(screen.getByRole('button', { name: 'Note date' })).toHaveTextContent('Last updated');
        expect(screen.getByRole('button', { name: 'Note date' })).toHaveAccessibleDescription('Last updated');
    });

    it('keeps arrow selection open, closes on Enter or Escape, and focuses the current date field', async () => {
        const user = userEvent.setup();
        const onTypeChange = vi.fn();
        const Harness = () => {
            const [type, setType] = useState<'create' | 'update'>('create');
            return (
                <CalendarHeader
                    month={6}
                    year={2026}
                    type={type}
                    onPrevMonth={vi.fn()}
                    onNextMonth={vi.fn()}
                    onToday={vi.fn()}
                    onTypeChange={(value) => {
                        setType(value);
                        onTypeChange(value);
                    }}
                />
            );
        };
        render(<Harness />);

        const trigger = screen.getByRole('button', { name: 'Note date' });
        await user.click(trigger);
        expect(screen.getByRole('radio', { name: 'Created' })).toHaveFocus();

        await user.keyboard('{ArrowDown}');
        expect(screen.getByRole('radio', { name: 'Last updated' })).toHaveFocus();
        expect(screen.getByRole('radio', { name: 'Last updated' })).toHaveAttribute('aria-checked', 'true');
        expect(onTypeChange).toHaveBeenLastCalledWith('update');
        expect(screen.getByRole('dialog', { name: 'Note date' })).toBeInTheDocument();

        await user.keyboard('{Enter}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();

        await user.click(trigger);
        expect(screen.getByRole('radio', { name: 'Last updated' })).toHaveFocus();
        await user.keyboard('{ArrowUp}');
        expect(screen.getByRole('radio', { name: 'Created' })).toHaveFocus();
        expect(onTypeChange).toHaveBeenLastCalledWith('create');
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(trigger).toHaveFocus();
    });

    it('applies a pointer selection and closes the date popover', async () => {
        const user = userEvent.setup();
        const onTypeChange = vi.fn();
        render(
            <CalendarHeader
                month={6}
                year={2026}
                type="create"
                onPrevMonth={vi.fn()}
                onNextMonth={vi.fn()}
                onToday={vi.fn()}
                onTypeChange={onTypeChange}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Note date' }));
        await user.click(screen.getByRole('radio', { name: 'Last updated' }));

        expect(onTypeChange).toHaveBeenCalledWith('update');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
});
