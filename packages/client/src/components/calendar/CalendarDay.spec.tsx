import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { CalendarDay } from './CalendarDay';

describe('<CalendarDay />', () => {
    it('summarizes the day and selects it from the month overview', async () => {
        const user = userEvent.setup();
        const handleSelect = vi.fn();

        render(
            <CalendarDay
                year={2026}
                month={4}
                day={2}
                isCurrentMonth
                isSunday={false}
                isToday={false}
                isSelected={false}
                isPast={false}
                notes={
                    [
                        { id: 'n1', title: 'Note one' },
                        { id: 'n2', title: 'Note two' },
                        { id: 'n3', title: 'Note three' },
                    ] as never[]
                }
                reminders={[{ id: 'r1', content: 'Reminder one', completed: true }] as never[]}
                onSelect={handleSelect}
            />,
        );

        const dayButton = screen.getByRole('button', {
            name: 'Thursday, April 2, 2026, 3 notes, 1 reminder',
        });

        expect(dayButton).toHaveAttribute('aria-pressed', 'false');
        expect(dayButton).toHaveClass('min-h-[52px]', 'min-[641px]:min-h-24', 'min-[1024px]:min-h-28');
        expect(dayButton.querySelectorAll('[data-day-dot]')).toHaveLength(3);
        expect(screen.getByText('Reminder one')).toHaveClass('line-through');
        expect(screen.getByText('Note one')).toBeInTheDocument();
        expect(screen.getByText('Note two')).toBeInTheDocument();
        expect(screen.queryByText('Note three')).not.toBeInTheDocument();
        expect(screen.getByText('+1 more')).toBeInTheDocument();

        await user.click(dayButton);

        expect(handleSelect).toHaveBeenCalledTimes(1);
    });

    it('lets an adjacent-month date open its own month', async () => {
        const user = userEvent.setup();
        const handleSelect = vi.fn();

        render(
            <CalendarDay
                year={2026}
                month={3}
                day={29}
                isCurrentMonth={false}
                isSunday
                isToday={false}
                isSelected={false}
                isPast
                notes={[]}
                reminders={[]}
                onSelect={handleSelect}
            />,
        );

        await user.click(
            screen.getByRole('button', { name: 'Sunday, March 29, 2026, go to March, 0 notes, 0 reminders' }),
        );

        expect(handleSelect).toHaveBeenCalledTimes(1);
    });

    it('caps mobile indicators at three and uses each reminder state instead of numeric summaries', () => {
        render(
            <CalendarDay
                year={2026}
                month={12}
                day={3}
                isCurrentMonth
                isSunday={false}
                isToday={false}
                isSelected
                isPast={false}
                notes={[{ id: 'n1', title: 'Note' }] as never[]}
                reminders={
                    [
                        { id: 'r1', content: 'High reminder', priority: 'high', completed: false },
                        { id: 'r2', content: 'Completed reminder', priority: 'medium', completed: true },
                    ] as never[]
                }
                onSelect={vi.fn()}
            />,
        );

        const dayButton = screen.getByRole('button', {
            name: 'Thursday, December 3, 2026, 1 note, 2 reminders',
        });
        const dots = dayButton.querySelectorAll('[data-day-dot]');

        expect(dots).toHaveLength(3);
        expect(dots[0]).toHaveClass('size-[5px]', 'bg-priority-high');
        expect(dots[1]).toHaveClass('bg-fg-tertiary');
        expect(dots[2]).toHaveClass('bg-accent-primary');
        expect(dots[0].parentElement?.textContent).toBe('');
        expect(screen.getByText('3')).toHaveClass('max-[640px]:bg-accent-soft-primary');
        expect(dayButton).not.toHaveClass('bg-accent-soft-primary');
    });

    it.each([
        false,
        true,
    ])('marks today with a filled circle and adds a mobile ring only when selected (%s)', (isSelected) => {
        render(
            <CalendarDay
                year={2026}
                month={12}
                day={1}
                isCurrentMonth
                isSunday={false}
                isToday
                isSelected={isSelected}
                isPast={false}
                notes={[]}
                reminders={[]}
                onSelect={vi.fn()}
            />,
        );

        expect(screen.getByRole('button')).toHaveAttribute('aria-current', 'date');
        expect(screen.getByText('1')).toHaveClass('size-8', 'bg-accent-primary', 'text-fg-on-filled');
        if (isSelected) {
            expect(screen.getByText('1')).toHaveClass('max-[640px]:ring-2', 'max-[640px]:ring-accent-soft-primary');
        } else {
            expect(screen.getByText('1')).not.toHaveClass('max-[640px]:ring-2');
        }
    });
});
