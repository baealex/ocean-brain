import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { GraphNoteSearch } from './GraphNoteSearch';
import type { GraphVisualNode } from './graph-data';

const node = (id: string, title: string): GraphVisualNode => ({
    id,
    title,
    connections: 1,
    updatedAt: '1',
    tags: [],
    clusterId: 'work',
    clusterLabel: 'Work',
    clusterColorIndex: 0,
    clusterX: 0,
    clusterY: 0,
    isClusterHub: false,
    isIsolated: false,
    x: 0,
    y: 0,
});

const nodes = [node('1', 'API response'), node('2', 'api design'), node('3', '주간 팀 미팅'), node('4', '결제 모듈')];

describe('<GraphNoteSearch />', () => {
    it('filters titles case-insensitively and supports Korean text', async () => {
        const user = userEvent.setup();
        render(<GraphNoteSearch nodes={nodes} onSelectNode={vi.fn()} />);
        const search = screen.getByRole('combobox', { name: 'Find a note' });
        await user.type(search, 'aPi');
        expect(screen.getAllByRole('option')).toHaveLength(2);
        expect(screen.getByRole('option', { name: /API response/ })).toHaveTextContent('Work area');
        expect(screen.queryByRole('option', { name: /결제/ })).not.toBeInTheDocument();
        await user.clear(search);
        await user.type(search, '팀 미팅');
        expect(screen.getAllByRole('option')).toHaveLength(1);
        expect(screen.getByRole('option')).toHaveTextContent('주간 팀 미팅');
        await user.clear(search);
        await user.type(search, 'missing');
        expect(screen.queryAllByRole('option')).toHaveLength(0);
        expect(screen.getByRole('status')).toHaveTextContent('No matching notes');
    });

    it('moves the active descendant with arrows, selects with Enter, and closes with Escape', async () => {
        const user = userEvent.setup();
        const onSelectNode = vi.fn();
        render(<GraphNoteSearch nodes={nodes} onSelectNode={onSelectNode} />);
        const search = screen.getByRole('combobox', { name: 'Find a note' });
        await user.click(search);
        const options = screen.getAllByRole('option');
        expect(search).toHaveAttribute('aria-controls', screen.getByRole('listbox').id);
        expect(search).toHaveAttribute('aria-activedescendant', options[0].id);
        await user.keyboard('{ArrowDown}');
        expect(search).toHaveAttribute('aria-activedescendant', options[1].id);
        expect(options[1]).toHaveAttribute('aria-selected', 'true');
        expect(search).toHaveFocus();
        await user.keyboard('{ArrowUp}{ArrowUp}');
        expect(search).toHaveAttribute('aria-activedescendant', options[3].id);
        await user.keyboard('{Escape}');
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
        expect(search).not.toHaveAttribute('aria-activedescendant');
        expect(search).toHaveFocus();
        await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');
        expect(onSelectNode).toHaveBeenCalledExactlyOnceWith('2');
        expect(search).toHaveValue('api design');
        expect(search).toHaveAttribute('aria-expanded', 'false');
    });

    it('limits the loaded matches to eight and selects a result by pointer', async () => {
        const user = userEvent.setup();
        const onSelectNode = vi.fn();
        render(
            <GraphNoteSearch
                nodes={Array.from({ length: 12 }, (_, index) => node(String(index), `Note ${index}`))}
                onSelectNode={onSelectNode}
            />,
        );
        await user.click(screen.getByRole('combobox'));
        const list = screen.getByRole('listbox', { name: 'Matching notes' });
        expect(within(list).getAllByRole('option')).toHaveLength(8);
        await user.click(within(list).getByRole('option', { name: 'Note 7 · Work area' }));
        expect(onSelectNode).toHaveBeenCalledExactlyOnceWith('7');
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });

    it('closes when focus leaves the field and results', async () => {
        const user = userEvent.setup();
        render(
            <>
                <GraphNoteSearch nodes={nodes} onSelectNode={vi.fn()} />
                <button type="button">Next</button>
            </>,
        );
        await user.click(screen.getByRole('combobox'));
        await user.tab();
        expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
});
