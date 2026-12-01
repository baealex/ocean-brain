import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ReminderModal from './ReminderModal';

describe('<ReminderModal />', () => {
    it('saves the selected priority from the dialog controls', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        const onSave = vi.fn().mockResolvedValue(true);

        render(<ReminderModal isOpen mode="create" onClose={onClose} onSave={onSave} />);

        const mediumPriority = screen.getByRole('radio', { name: 'Medium' });

        expect(mediumPriority).toHaveAttribute('aria-checked', 'true');

        await user.click(screen.getByRole('radio', { name: 'High' }));

        const highPriority = screen.getByRole('radio', { name: 'High' });

        expect(highPriority).toHaveAttribute('aria-checked', 'true');

        await user.click(screen.getByRole('button', { name: 'Create' }));

        expect(onSave.mock.calls[0]?.[1]).toBe('high');
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('waits for a successful save and prevents duplicate submissions', async () => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        let finishSave!: (success: boolean) => void;
        const onSave = vi.fn(
            () =>
                new Promise<boolean>((resolve) => {
                    finishSave = resolve;
                }),
        );
        render(<ReminderModal isOpen mode="edit" onClose={onClose} onSave={onSave} />);

        await user.click(screen.getByRole('button', { name: 'Save', exact: true }));

        const saveButton = screen.getByRole('button', { name: 'Save', exact: true });
        expect(saveButton).toBeDisabled();
        expect(saveButton).toHaveAttribute('aria-busy', 'true');
        expect(onClose).not.toHaveBeenCalled();
        await user.click(saveButton);
        expect(onSave).toHaveBeenCalledTimes(1);
        await act(async () => finishSave(true));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it.each(['failure signal', 'rejection'])('keeps the draft after a save %s and allows retry', async (failure) => {
        const user = userEvent.setup();
        const onClose = vi.fn();
        const onSave = vi.fn();
        if (failure === 'rejection') onSave.mockRejectedValueOnce(new Error('Offline'));
        else onSave.mockResolvedValueOnce(false);
        onSave.mockResolvedValueOnce(true);
        render(<ReminderModal isOpen mode="create" onClose={onClose} onSave={onSave} />);
        await user.type(screen.getByPlaceholderText('Enter reminder content (optional)'), 'Keep my draft');
        await user.click(screen.getByRole('radio', { name: 'High' }));
        fireEvent.change(screen.getByLabelText('Date & Time'), { target: { value: '2026-08-08T12:30' } });

        await user.click(screen.getByRole('button', { name: 'Create', exact: true }));

        expect(screen.getByRole('dialog', { name: 'Create Reminder' })).toBeVisible();
        expect(screen.getByPlaceholderText('Enter reminder content (optional)')).toHaveValue('Keep my draft');
        expect(screen.getByRole('radio', { name: 'High' })).toHaveAttribute('aria-checked', 'true');
        expect(screen.getByLabelText('Date & Time')).toHaveValue('2026-08-08T12:30');
        expect(screen.getByRole('alert')).toHaveTextContent(failure === 'rejection' ? 'Offline' : /save/i);
        expect(onClose).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'Create', exact: true }));
        expect(onSave.mock.calls[1]?.slice(1)).toEqual(['high', 'Keep my draft']);
        expect(onSave.mock.calls[1]?.[0]).toEqual(new Date(2026, 7, 8, 12, 30));
        expect(onClose).toHaveBeenCalledTimes(1);
    });
});
