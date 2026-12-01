import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { CalendarMonth } from './CalendarMonth';
import type { CalendarDayData } from './types';

const days = [
    {
        key: '2026-4-1',
        year: 2026,
        month: 4,
        day: 1,
        isCurrentMonth: true,
        isSunday: false,
        isToday: false,
        isPast: false,
        notes: [],
        reminders: [],
    },
    {
        key: '2026-4-2',
        year: 2026,
        month: 4,
        day: 2,
        isCurrentMonth: true,
        isSunday: false,
        isToday: false,
        isPast: false,
        notes: [],
        reminders: [],
    },
] as CalendarDayData[];

const CalendarMonthHarness = () => {
    const [selectedDayKey, setSelectedDayKey] = useState<string | undefined>('2026-4-1');

    return (
        <CalendarMonth
            days={days}
            type="create"
            isLoading={false}
            selectedDayKey={selectedDayKey}
            onSelectedDayChange={setSelectedDayKey}
        />
    );
};

const positionDetailHeading = (top: number) => {
    const heading = screen.getByRole('heading', { name: 'Wednesday, April 1' });
    const scrollIntoView = vi.fn();
    heading.scrollIntoView = scrollIntoView;
    vi.spyOn(heading, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, top, 240, 24));
    return { heading, scrollIntoView };
};

describe('<CalendarMonth />', () => {
    it('renders the month dates immediately while activity is loading', () => {
        render(
            <CalendarMonth
                days={days}
                type="create"
                isLoading
                selectedDayKey="2026-4-1"
                onSelectedDayChange={vi.fn()}
            />,
        );

        expect(
            screen.getByRole('button', {
                name: 'Wednesday, April 1, 2026, 0 notes, 0 reminders',
            }),
        ).toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Month overview' })).toHaveAttribute('aria-busy', 'true');
    });

    it('updates the focused detail when a date is selected', async () => {
        const user = userEvent.setup();

        render(<CalendarMonthHarness />);

        await user.click(
            screen.getByRole('button', {
                name: 'Thursday, April 2, 2026, 0 notes, 0 reminders',
            }),
        );

        const detail = screen.getByRole('complementary', { name: 'Selected day' });

        expect(within(detail).getByRole('heading', { name: 'Thursday, April 2' })).toBeVisible();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByRole('region', { name: 'Month overview' }).compareDocumentPosition(detail)).toBe(
            Node.DOCUMENT_POSITION_FOLLOWING,
        );
    });

    it.each([
        'below',
        'above',
        'partially visible',
    ])('scrolls and focuses details only when the heading is %s the viewport', async (position) => {
        const user = userEvent.setup();
        render(<CalendarMonthHarness />);
        const top =
            position === 'below' ? window.innerHeight + 20 : position === 'above' ? -30 : window.innerHeight - 10;
        const { heading, scrollIntoView } = positionDetailHeading(top);

        await user.click(screen.getByRole('button', { name: 'Thursday, April 2, 2026, 0 notes, 0 reminders' }));

        const detail = screen.getByRole('complementary', { name: 'Selected day' });
        await waitFor(() => expect(within(detail).getByRole('heading', { name: 'Thursday, April 2' })).toHaveFocus());
        expect(heading).toHaveTextContent('Thursday, April 2');
        expect(scrollIntoView).toHaveBeenCalledWith({ block: 'start', behavior: 'smooth' });
    });

    it('keeps focus and scroll position when the details heading is already visible', async () => {
        const user = userEvent.setup();
        render(<CalendarMonthHarness />);
        const { heading, scrollIntoView } = positionDetailHeading(100);
        const dayButton = screen.getByRole('button', { name: 'Thursday, April 2, 2026, 0 notes, 0 reminders' });

        await user.click(dayButton);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        expect(heading).toHaveTextContent('Thursday, April 2');
        expect(dayButton).toHaveFocus();
        expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it('keeps focus in the month on a wide screen even when details are offscreen', async () => {
        const user = userEvent.setup();
        render(<CalendarMonthHarness />);
        const { heading, scrollIntoView } = positionDetailHeading(window.innerHeight + 20);
        vi.mocked(window.matchMedia).mockReturnValueOnce({ ...window.matchMedia(''), matches: true });
        const dayButton = screen.getByRole('button', { name: 'Thursday, April 2, 2026, 0 notes, 0 reminders' });

        await user.click(dayButton);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

        expect(heading).toHaveTextContent('Thursday, April 2');
        expect(dayButton).toHaveFocus();
        expect(scrollIntoView).not.toHaveBeenCalled();
    });
});
