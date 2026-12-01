import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Suspense } from 'react';
import { createReminder, deleteReminder, fetchNoteReminders, updateReminder } from '~/apis/reminder.api';
import { ToastProvider } from '~/components/ui';
import type { Reminder } from '~/models/reminder.model';
import { createQueryClientWrapper } from '~/test/test-utils';
import ReminderPanel from './ReminderPanel';

vi.mock('~/apis/reminder.api', () => ({
    createReminder: vi.fn(),
    deleteReminder: vi.fn(),
    fetchNoteReminders: vi.fn(),
    updateReminder: vi.fn(),
}));

const reminderFixture = (patch: Partial<Reminder> = {}): Reminder => ({
    id: 'reminder-1',
    noteId: 7,
    reminderDate: String(Date.now() + 60_000),
    completed: false,
    content: 'Follow up',
    priority: 'high',
    createdAt: '2026-06-23T00:00:00.000Z',
    updatedAt: '2026-06-23T00:00:00.000Z',
    ...patch,
});

const response = (reminders: Reminder[]) => ({
    type: 'success' as const,
    noteReminders: { reminders, totalCount: reminders.length },
});

const renderPanel = (addRequest = 0, readOnly = false) => {
    const { Wrapper } = createQueryClientWrapper();
    return render(
        <ToastProvider>
            <Suspense fallback="Loading">
                <ReminderPanel noteId="7" addRequest={addRequest} readOnly={readOnly} />
            </Suspense>
        </ToastProvider>,
        { wrapper: Wrapper },
    );
};

describe('<ReminderPanel />', () => {
    beforeAll(() => {
        Object.defineProperties(HTMLElement.prototype, {
            hasPointerCapture: { configurable: true, value: () => false },
            setPointerCapture: { configurable: true, value: () => undefined },
            releasePointerCapture: { configurable: true, value: () => undefined },
        });
    });

    beforeEach(() => {
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([]));
        vi.mocked(createReminder).mockResolvedValue({ type: 'success' } as never);
        vi.mocked(updateReminder).mockResolvedValue({ type: 'success' } as never);
        vi.mocked(deleteReminder).mockResolvedValue({ type: 'success' } as never);
    });

    it('shows no reminders panel for a note without reminders', async () => {
        renderPanel();

        await waitFor(() => expect(screen.queryByText('Loading')).not.toBeInTheDocument());
        expect(screen.queryByRole('region', { name: 'Reminders' })).not.toBeInTheDocument();
    });

    it('opens the reminder form when the note asks to add a reminder', async () => {
        renderPanel(1);

        expect(await screen.findByRole('dialog', { name: 'Create Reminder' })).toBeInTheDocument();
    });

    it('renders reminder rows with the shared mobile touch target', async () => {
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([reminderFixture()]));

        renderPanel();

        expect(await screen.findByText('Follow up')).toBeInTheDocument();
        const checkbox = screen.getByRole('checkbox', { name: 'Reminder: Follow up' });
        expect(checkbox).toBeInTheDocument();
        expect(checkbox.closest('label')).toHaveClass('max-[999px]:min-h-10', 'max-[999px]:min-w-10');
        expect(screen.getByRole('button', { name: 'Reminder actions' })).toBeInTheDocument();
    });

    it('shows the reminder priority as a text label', async () => {
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([reminderFixture()]));

        renderPanel();

        expect(await screen.findByText('High')).toBeInTheDocument();
    });

    it('shows multi-day time remaining in days', async () => {
        const reminderDate = String(Date.now() + (2 * 24 + 3) * 60 * 60_000 + 30_000);
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([reminderFixture({ reminderDate })]));

        renderPanel();

        expect(await screen.findByText('2d 3h remaining')).toBeInTheDocument();
    });

    it('completes a reminder and reopens the same reminder with Undo', async () => {
        const reminder = reminderFixture();
        vi.mocked(fetchNoteReminders)
            .mockResolvedValueOnce(response([reminder]))
            .mockResolvedValueOnce(response([{ ...reminder, completed: true }]))
            .mockResolvedValue(response([reminder]));
        const user = userEvent.setup();
        renderPanel();

        await user.click(await screen.findByRole('checkbox', { name: 'Reminder: Follow up' }));

        expect(updateReminder).toHaveBeenCalledWith({ id: reminder.id, completed: true });
        await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Reminder: Follow up' })).toBeChecked());
        const toast = await screen.findByText('Reminder completed');
        await user.click(within(toast.closest('li')!).getByRole('button', { name: 'Undo' }));
        expect(updateReminder).toHaveBeenLastCalledWith({ id: reminder.id, completed: false });
        await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Reminder: Follow up' })).not.toBeChecked());
        expect(screen.getByText('High')).toBeVisible();
        expect(screen.getByText('Follow up')).toBeVisible();
    });

    it('checks immediately and rolls back a failed completion with an error', async () => {
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([reminderFixture()]));
        let failSave!: () => void;
        vi.mocked(updateReminder).mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    failSave = () => resolve({ type: 'error', errors: [{ message: 'Completion failed' }] } as never);
                }),
        );
        const user = userEvent.setup();
        renderPanel();
        const checkbox = await screen.findByRole('checkbox', { name: 'Reminder: Follow up' });

        await user.click(checkbox);

        expect(checkbox).toBeChecked();
        expect(checkbox).toBeDisabled();
        await act(async () => failSave());
        expect(checkbox).not.toBeChecked();
        expect(checkbox).toBeEnabled();
        expect(await screen.findByText('Completion failed')).toBeVisible();
    });

    it.each([
        'In 1 hour',
        'Tomorrow 9:00',
    ])('postpones from the panel with %s and restores the date with Undo', async (menu) => {
        vi.useFakeTimers({ toFake: ['Date'] });
        const now = new Date(2026, 5, 23, 23, 30);
        vi.setSystemTime(now);
        const reminder = reminderFixture();
        const reminderDate = menu === 'In 1 hour' ? new Date(now.getTime() + 60 * 60_000) : new Date(2026, 5, 24, 9);
        vi.mocked(fetchNoteReminders)
            .mockResolvedValueOnce(response([reminder]))
            .mockResolvedValueOnce(response([{ ...reminder, reminderDate: String(reminderDate.getTime()) }]))
            .mockResolvedValue(response([reminder]));
        const user = userEvent.setup();
        renderPanel();
        await user.click(await screen.findByRole('button', { name: 'Reminder actions' }));
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'In 1 hour',
            'Tomorrow 9:00',
            'Edit',
            'Delete',
        ]);

        await user.click(screen.getByRole('menuitem', { name: menu, exact: true }));

        expect(updateReminder).toHaveBeenCalledWith({ id: reminder.id, reminderDate });
        const toast = await screen.findByText(
            menu === 'In 1 hour' ? 'Moved to 1 hour from now' : 'Moved to tomorrow 9:00',
        );
        await user.click(within(toast.closest('li')!).getByRole('button', { name: 'Undo' }));
        expect(updateReminder).toHaveBeenLastCalledWith({
            id: reminder.id,
            reminderDate: new Date(Number(reminder.reminderDate)),
        });
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it.each(['create', 'edit'])('keeps a failed %s draft open and closes after retry succeeds', async (mode) => {
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([reminderFixture()]));
        const mutation = mode === 'create' ? vi.mocked(createReminder) : vi.mocked(updateReminder);
        mutation.mockResolvedValueOnce({ type: 'error', errors: [{ message: 'Save failed' }] } as never);
        const user = userEvent.setup();
        renderPanel(mode === 'create' ? 1 : 0);
        if (mode === 'edit') {
            await user.click(await screen.findByRole('button', { name: 'Reminder actions' }));
            await user.click(screen.getByRole('menuitem', { name: 'Edit', exact: true }));
        }
        const draft = await screen.findByPlaceholderText('Enter reminder content (optional)');
        await user.clear(draft);
        await user.type(draft, 'Keep this draft');
        const saveButton = screen.getByRole('button', { name: mode === 'create' ? 'Create' : 'Save', exact: true });

        await user.click(saveButton);

        expect(screen.getByRole('dialog')).toBeVisible();
        expect(draft).toHaveValue('Keep this draft');
        expect(await screen.findByText('Save failed')).toBeVisible();
        await user.click(saveButton);
        await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
        expect(mutation).toHaveBeenLastCalledWith(expect.objectContaining({ content: 'Keep this draft' }));
    });

    it('keeps read-only reminders and their actions disabled', async () => {
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([reminderFixture()]));

        renderPanel(0, true);

        expect(await screen.findByRole('checkbox', { name: 'Reminder: Follow up' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Reminder actions' })).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'Add', exact: true })).not.toBeInTheDocument();
    });

    it('omits postponement actions for completed reminders', async () => {
        vi.mocked(fetchNoteReminders).mockResolvedValue(response([reminderFixture({ completed: true })]));
        const user = userEvent.setup();
        renderPanel();

        await user.click(await screen.findByRole('button', { name: 'Reminder actions' }));

        expect(screen.queryByRole('menuitem', { name: 'In 1 hour' })).not.toBeInTheDocument();
        expect(screen.queryByRole('menuitem', { name: 'Tomorrow 9:00' })).not.toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: 'Edit', exact: true })).toBeVisible();
        expect(screen.getByRole('menuitem', { name: 'Delete', exact: true })).toBeVisible();
    });
});
