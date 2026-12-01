import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Reminder } from '~/models/reminder.model';
import ReminderCard from './ReminderCard';

vi.mock('@tanstack/react-router', () => ({
    Link: ({ children, params }: { children: React.ReactNode; params: { id: string } }) => (
        <a href={`/${params.id}`}>{children}</a>
    ),
}));

const createReminder = (patch: Partial<Reminder> = {}): Reminder => ({
    id: 'reminder-1',
    noteId: 1,
    reminderDate: String(Date.now() + 60_000),
    completed: false,
    priority: 'medium',
    content: 'Follow up',
    createdAt: '2026-06-23T00:00:00.000Z',
    updatedAt: '2026-06-23T00:00:00.000Z',
    ...patch,
});

describe('<ReminderCard />', () => {
    it('labels the completion checkbox with reminder context', () => {
        render(<ReminderCard reminder={createReminder()} onUpdate={vi.fn()} onDelete={vi.fn()} />);

        expect(screen.getByRole('checkbox', { name: 'Complete reminder: Follow up' })).toBeInTheDocument();
    });

    it('names the reminder priority in visible text', () => {
        render(<ReminderCard reminder={createReminder({ priority: 'high' })} onUpdate={vi.fn()} onDelete={vi.fn()} />);

        expect(screen.getByText('High')).toBeVisible();
    });

    it('counts remaining time beyond a day in days and hours', () => {
        const almostTwoDaysAway = String(Date.now() + 48 * 60 * 60_000 - 30_000);

        render(
            <ReminderCard
                reminder={createReminder({ reminderDate: almostTwoDaysAway })}
                onUpdate={vi.fn()}
                onDelete={vi.fn()}
            />,
        );

        expect(screen.getByText('1d 23h remaining')).toBeInTheDocument();
    });

    it('presents completed reminders as reopenable history', async () => {
        const user = userEvent.setup();
        const onUpdate = vi.fn();

        render(<ReminderCard reminder={createReminder({ completed: true })} onUpdate={onUpdate} onDelete={vi.fn()} />);

        expect(screen.getByText('Completed')).toBeInTheDocument();

        await user.click(screen.getByRole('checkbox', { name: 'Reopen reminder: Follow up' }));

        expect(onUpdate).toHaveBeenCalledWith('reminder-1', '1', { completed: false });
    });

    it('links an untitled source note below the reminder text', () => {
        render(<ReminderCard reminder={createReminder()} onUpdate={vi.fn()} onDelete={vi.fn()} />);

        expect(screen.getByText('Follow up')).toBeVisible();
        expect(screen.getByRole('link', { name: 'Untitled note' })).toHaveAttribute('href', '/1');
    });

    it('opens the selected reminder for editing from its actions menu', async () => {
        const user = userEvent.setup();
        const reminder = createReminder();
        const onEdit = vi.fn();
        render(<ReminderCard reminder={reminder} onUpdate={vi.fn()} onDelete={vi.fn()} onEdit={onEdit} />);

        await user.click(screen.getByRole('button', { name: 'Reminder actions' }));
        await user.click(screen.getByRole('menuitem', { name: 'Edit' }));

        expect(onEdit).toHaveBeenCalledWith(reminder);
    });
});
