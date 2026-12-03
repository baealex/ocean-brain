import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { NotePropertyKeySummary } from '~/apis/note.api';
import { workspaceScope } from '~/modules/workspace-scope';
import NoteFilterPanel from './NoteFilterPanel';

vi.mock('./useWorkspaceFields', () => ({
    useWorkspaceFields: () => ({
        data: [
            { key: 'due', name: 'Due date', valueType: 'date', options: [], noteCount: 0, updatedAt: '0' },
            { key: 'cost', name: 'Cost', valueType: 'number', options: [], noteCount: 0, updatedAt: '0' },
        ] satisfies NotePropertyKeySummary[],
    }),
}));

const openField = async (name: string) => {
    const user = userEvent.setup();
    const onApply = vi.fn();
    render(
        <NoteFilterPanel
            filter={{
                workspaceId: '1',
                query: '',
                tagNames: [],
                mode: 'and',
                propertyFilters: [],
                pinned: false,
                updatedWithinDays: null,
                sortBy: 'updatedAt',
                sortOrder: 'desc',
                pinnedFirst: false,
            }}
            tagScope={workspaceScope('1')}
            onChange={vi.fn()}
            onApply={onApply}
        />,
    );
    await user.click(screen.getByRole('button', { name: 'Fields' }));
    await user.click(screen.getByRole('button', { name }));
    return { user, onApply };
};

describe('<NoteFilterPanel />', () => {
    it.each([
        ['Before', 'before'],
        ['After', 'after'],
    ])('applies a date filter with %s', async (choice, operator) => {
        const { user, onApply } = await openField('Due date');

        await user.click(screen.getByRole('button', { name: choice }));
        await user.type(screen.getByLabelText('Date'), '2026-01-01');
        await user.click(screen.getByRole('button', { name: 'Apply' }));

        expect(onApply).toHaveBeenCalledWith({
            propertyFilters: [{ key: 'due', name: 'Due date', valueType: 'date', operator, value: '2026-01-01' }],
        });
    });

    it.each([
        ['Less than', 'before', '-3.5'],
        ['Greater than', 'after', '0'],
    ])('applies a number filter with %s', async (choice, operator, value) => {
        const { user, onApply } = await openField('Cost');

        await user.click(screen.getByRole('button', { name: choice }));
        await user.type(screen.getByRole('spinbutton', { name: 'Number' }), value);
        await user.keyboard('{Enter}');

        expect(onApply).toHaveBeenCalledWith({
            propertyFilters: [{ key: 'cost', name: 'Cost', valueType: 'number', operator, value }],
        });
    });

    it('does not apply an empty or non-numeric threshold', async () => {
        const { user, onApply } = await openField('Cost');
        await user.click(screen.getByRole('button', { name: 'Less than' }));
        const apply = screen.getByRole('button', { name: 'Apply' });
        const input = screen.getByRole('spinbutton', { name: 'Number' });

        expect(apply).toBeDisabled();
        await user.type(input, 'abc');
        await user.keyboard('{Enter}');

        expect(apply).toBeDisabled();
        expect(onApply).not.toHaveBeenCalled();
    });

    it('focuses Back on entry and restores the choice, field, and category when going back', async () => {
        const { user } = await openField('Due date');
        expect(screen.getByRole('button', { name: 'Back to fields' })).toHaveFocus();
        expect(screen.getAllByRole('button').map((button) => button.textContent?.trim())).toEqual([
            '',
            'Before',
            'After',
            'Has a value',
            'Is empty',
        ]);

        await user.tab();
        await user.keyboard('{Enter}');
        expect(screen.getByRole('button', { name: 'Back to Due date' })).toHaveFocus();
        await user.keyboard('{Enter}');
        expect(screen.getByRole('button', { name: 'Before' })).toHaveFocus();

        await user.tab({ shift: true });
        await user.keyboard('{Enter}');
        expect(screen.getByRole('button', { name: 'Due date' })).toHaveFocus();

        await user.tab({ shift: true });
        await user.keyboard('{Enter}');
        expect(screen.getByRole('button', { name: 'Fields' })).toHaveFocus();
    });
});
