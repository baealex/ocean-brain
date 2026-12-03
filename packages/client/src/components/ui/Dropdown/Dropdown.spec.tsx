import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dropdown } from './Dropdown';

const renderDropdown = (items: React.ComponentProps<typeof Dropdown>['items']) => {
    render(<Dropdown button={<button type="button">Open menu</button>} items={items} />);
};

describe('<Dropdown /> labels', () => {
    it('renders menus without labels as plain items and separators', async () => {
        const user = userEvent.setup();
        renderDropdown([
            { name: 'Edit', onClick: vi.fn() },
            { type: 'separator' },
            { name: 'Remove', onClick: vi.fn() },
        ]);

        await user.click(screen.getByRole('button', { name: 'Open menu' }));

        expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['Edit', 'Remove']);
        expect(screen.getAllByRole('separator')).toHaveLength(1);
        expect(screen.queryByRole('group')).not.toBeInTheDocument();
    });

    it('shows labels when the menu has multiple groups', async () => {
        const user = userEvent.setup();
        renderDropdown([
            { type: 'label', name: 'First group' },
            { name: 'Create', onClick: vi.fn() },
            { type: 'label', name: 'Second group' },
            { name: 'Archive', onClick: vi.fn() },
        ]);

        await user.click(screen.getByRole('button', { name: 'Open menu' }));

        expect(screen.getByRole('group', { name: 'First group' })).toBeInTheDocument();
        expect(screen.getByRole('group', { name: 'Second group' })).toBeInTheDocument();
    });

    it('renders labels as named groups without making them focusable or selectable', async () => {
        const user = userEvent.setup();
        const onArchive = vi.fn();
        renderDropdown([
            { type: 'label', name: 'Actions' },
            { name: 'Archive', onClick: onArchive },
            { type: 'separator' },
            { name: 'Delete', onClick: vi.fn() },
        ]);

        await user.click(screen.getByRole('button', { name: 'Open menu' }));

        const group = screen.getByRole('group', { name: 'Actions' });
        const label = screen.getByText('Actions');
        const archive = screen.getByRole('menuitem', { name: 'Archive' });

        expect(group).toContainElement(label);
        expect(group).toHaveAttribute('aria-labelledby', label.parentElement?.id);
        expect(label.parentElement).not.toHaveAttribute('tabindex');
        expect(screen.queryByRole('menuitem', { name: 'Actions' })).not.toBeInTheDocument();

        await user.keyboard('{ArrowDown}');

        expect(archive).toHaveFocus();

        await user.keyboard('{Enter}');

        expect(onArchive).toHaveBeenCalledTimes(1);
    });

    it('skips labels while moving through menu items with arrow keys', async () => {
        const user = userEvent.setup();
        renderDropdown([
            { name: 'Create', onClick: vi.fn() },
            { type: 'separator' },
            { type: 'label', name: 'Actions' },
            { name: 'Archive', onClick: vi.fn() },
            { name: 'Clone', onClick: vi.fn() },
        ]);

        await user.click(screen.getByRole('button', { name: 'Open menu' }));

        const create = screen.getByRole('menuitem', { name: 'Create' });
        const archive = screen.getByRole('menuitem', { name: 'Archive' });
        const clone = screen.getByRole('menuitem', { name: 'Clone' });

        await user.keyboard('{ArrowDown}');

        expect(create).toHaveFocus();

        await user.keyboard('{ArrowDown}');

        expect(archive).toHaveFocus();

        await user.keyboard('{ArrowDown}');

        expect(clone).toHaveFocus();

        await user.keyboard('{ArrowUp}');

        expect(archive).toHaveFocus();
    });

    it('skips labels during typeahead matching', async () => {
        const user = userEvent.setup();
        renderDropdown([
            { type: 'label', name: 'Archive section' },
            { name: 'Beta', onClick: vi.fn() },
            { type: 'separator' },
            { name: 'Archive note', onClick: vi.fn() },
        ]);

        await user.click(screen.getByRole('button', { name: 'Open menu' }));

        const archive = screen.getByRole('menuitem', { name: 'Archive note' });

        await user.keyboard('{ArrowDown}');

        await user.keyboard('a');

        expect(archive).toHaveFocus();
    });
});
