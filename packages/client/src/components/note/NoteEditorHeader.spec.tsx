import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ComponentProps, createRef } from 'react';
import NoteEditorHeader from './NoteEditorHeader';

const renderHeader = (props: Partial<ComponentProps<typeof NoteEditorHeader>> = {}) => {
    const onTitleEnter = vi.fn();

    render(
        <NoteEditorHeader
            title="Draft"
            titleRef={createRef<HTMLInputElement>()}
            isPinned={false}
            createdAt="2026-10-31 17:34:09"
            saveStatus="saved"
            savedAt=""
            savedVersion=""
            saveConfirmationRevision={0}
            onTitleChange={vi.fn()}
            onTitleEnter={onTitleEnter}
            onAddProperty={vi.fn()}
            onAddReminder={vi.fn()}
            onCopyMarkdown={vi.fn()}
            onDownloadDocument={vi.fn()}
            onTogglePinned={vi.fn()}
            onChangeLayout={vi.fn()}
            onCloneNote={vi.fn()}
            onRestoreVersion={vi.fn()}
            onDelete={vi.fn()}
            onSave={vi.fn()}
            {...props}
        />,
    );

    return { onTitleEnter, title: screen.getByRole('textbox', { name: 'Note title' }) };
};

describe('<NoteEditorHeader />', () => {
    it('stays in the title when Enter confirms an IME composition reported by isComposing', () => {
        const { onTitleEnter, title } = renderHeader();

        fireEvent.keyDown(title, { key: 'Enter', isComposing: true });

        expect(onTitleEnter).not.toHaveBeenCalled();
    });

    it('stays in the title when Enter confirms an IME composition reported by keyCode 229', () => {
        const { onTitleEnter, title } = renderHeader();

        fireEvent.keyDown(title, { key: 'Enter', keyCode: 229 });

        expect(onTitleEnter).not.toHaveBeenCalled();
    });

    it('shows the single Export group without a heading for a new note', async () => {
        const user = userEvent.setup();
        renderHeader({ isNew: true });

        await user.click(screen.getByRole('button', { name: 'Note actions' }));

        expect(screen.getByRole('menuitem', { name: 'Copy Markdown' })).toBeInTheDocument();
        expect(screen.getByRole('menuitem', { name: 'Download document' })).toBeInTheDocument();
        expect(screen.queryByRole('menuitem', { name: /^Add / })).not.toBeInTheDocument();
        expect(screen.queryByText('Export')).not.toBeInTheDocument();
        expect(screen.queryAllByRole('group')).toHaveLength(0);
    });

    it('shows only export actions without a heading for a read-only note', async () => {
        const user = userEvent.setup();
        renderHeader({ readOnly: true });

        await user.click(screen.getByRole('button', { name: 'Note actions' }));

        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'Copy Markdown',
            'Download document',
        ]);
        expect(screen.queryByText('Export')).not.toBeInTheDocument();
        expect(screen.queryAllByRole('group')).toHaveLength(0);
    });

    it('groups note actions in order and keeps Delete destructive and functional', async () => {
        const user = userEvent.setup();
        const onDelete = vi.fn();
        renderHeader({ onMoveWorkspace: vi.fn(), onDelete });

        await user.click(screen.getByRole('button', { name: 'Note actions' }));

        const groups = screen.getAllByRole('group');
        const groupNames = groups.map((group) => {
            const labelId = group.getAttribute('aria-labelledby');
            return labelId ? document.getElementById(labelId)?.textContent : null;
        });
        expect(groupNames).toEqual(['Add', 'Export', 'Note', 'History']);
        expect(
            within(screen.getByRole('group', { name: 'Add' }))
                .getAllByRole('menuitem')
                .map((item) => item.textContent),
        ).toEqual(['Add property', 'Add reminder']);
        expect(
            within(screen.getByRole('group', { name: 'Export' }))
                .getAllByRole('menuitem')
                .map((item) => item.textContent),
        ).toEqual(['Copy Markdown', 'Download document']);
        expect(
            within(screen.getByRole('group', { name: 'Note' }))
                .getAllByRole('menuitem')
                .map((item) => item.textContent),
        ).toEqual(['Pin', 'Change layout', 'Move to workspace', 'Clone this note']);
        expect(
            within(screen.getByRole('group', { name: 'History' }))
                .getAllByRole('menuitem')
                .map((item) => item.textContent),
        ).toEqual(['Restore previous version']);
        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
            'Add property',
            'Add reminder',
            'Copy Markdown',
            'Download document',
            'Pin',
            'Change layout',
            'Move to workspace',
            'Clone this note',
            'Restore previous version',
            'Delete',
        ]);
        expect(screen.getAllByRole('separator')).toHaveLength(4);

        const deleteItem = screen.getByRole('menuitem', { name: 'Delete' });
        expect(deleteItem).toHaveClass('text-fg-error');

        await user.click(deleteItem);

        expect(onDelete).toHaveBeenCalledTimes(1);
    });
});
