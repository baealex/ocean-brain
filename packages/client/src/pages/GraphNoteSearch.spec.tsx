import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { GraphNoteSearch } from './GraphNoteSearch';
import type { GraphCluster, GraphVisualNode } from './graph-data';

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
    it.each(['', '   '])('finds a blank title %j by its displayed Untitled name', async (title) => {
        const user = userEvent.setup();
        const onSelectNode = vi.fn();
        render(
            <GraphNoteSearch
                clusters={[]}
                onFocusCluster={vi.fn()}
                nodes={[node('blank', title), ...nodes]}
                onSelectNode={onSelectNode}
            />,
        );

        await user.type(screen.getByRole('combobox', { name: 'Find a note' }), 'uNtItLeD');

        expect(screen.getAllByRole('option')).toHaveLength(1);
        expect(screen.getByRole('option', { name: 'Untitled · Work area' })).toBeInTheDocument();
        await user.keyboard('{Enter}');
        expect(onSelectNode).toHaveBeenCalledExactlyOnceWith('blank');
        expect(screen.getByRole('combobox')).toHaveValue('Untitled');
    });

    it('filters titles case-insensitively and supports Korean text', async () => {
        const user = userEvent.setup();
        render(<GraphNoteSearch clusters={[]} onFocusCluster={vi.fn()} nodes={nodes} onSelectNode={vi.fn()} />);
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
        expect(screen.getByRole('status')).toHaveTextContent('No matching notes or areas');
    });

    it('moves the active descendant with arrows, selects with Enter, and closes with Escape', async () => {
        const user = userEvent.setup();
        const onSelectNode = vi.fn();
        render(<GraphNoteSearch clusters={[]} onFocusCluster={vi.fn()} nodes={nodes} onSelectNode={onSelectNode} />);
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
                clusters={[]}
                onFocusCluster={vi.fn()}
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

    it('groups area matches before notes within the eight-result limit and keeps their IDs distinct', async () => {
        const user = userEvent.setup();
        const onFocusCluster = vi.fn();
        const onSelectNode = vi.fn();
        const clusters: GraphCluster[] = [
            {
                id: '1',
                label: 'API work',
                nodeIds: ['1', '2'],
                hubNodeId: '1',
                colorIndex: 0,
                tagNames: [],
                isIsolated: false,
                x: 0,
                y: 0,
            },
            {
                id: 'korean',
                label: '주간 팀 미팅',
                nodeIds: ['3'],
                hubNodeId: '3',
                colorIndex: 1,
                tagNames: [],
                isIsolated: false,
                x: 0,
                y: 0,
            },
        ];
        render(
            <GraphNoteSearch
                clusters={clusters}
                nodes={Array.from({ length: 12 }, (_, index) => node(String(index), `API note ${index}`))}
                onFocusCluster={onFocusCluster}
                onSelectNode={onSelectNode}
            />,
        );
        const search = screen.getByRole('combobox', { name: 'Find a note' });
        await user.type(search, 'aPi');
        const list = screen.getByRole('listbox', { name: 'Matching notes' });
        expect(
            within(list)
                .getAllByRole('group')
                .map((group) => group.textContent?.startsWith('Areas')),
        ).toEqual([true, false]);
        const area = within(list).getByRole('group', { name: 'Areas' });
        const notes = within(list).getByRole('group', { name: 'Notes' });
        expect(within(area).getByRole('option', { name: 'API work · 2 notes' })).toBeInTheDocument();
        expect(within(notes).getAllByRole('option')).toHaveLength(7);
        const options = within(list).getAllByRole('option');
        expect(new Set(options.map((option) => option.id)).size).toBe(8);
        await user.keyboard('{ArrowUp}');
        expect(search).toHaveAttribute('aria-activedescendant', options[7].id);
        await user.keyboard('{ArrowDown}{Enter}');
        expect(onFocusCluster).toHaveBeenCalledExactlyOnceWith('1');
        expect(onSelectNode).not.toHaveBeenCalled();
        expect(search).toHaveValue('API work');
        expect(search).toHaveFocus();
        expect(search).toHaveAttribute('aria-expanded', 'false');
        await user.clear(search);
        await user.type(search, '팀 미팅');
        await user.click(screen.getByRole('option', { name: '주간 팀 미팅 · 1 note' }));
        expect(onFocusCluster).toHaveBeenLastCalledWith('korean');
    });

    it('closes when focus leaves the field and results', async () => {
        const user = userEvent.setup();
        render(
            <>
                <GraphNoteSearch clusters={[]} onFocusCluster={vi.fn()} nodes={nodes} onSelectNode={vi.fn()} />
                <button type="button">Next</button>
            </>,
        );
        await user.click(screen.getByRole('combobox'));
        await user.tab();
        expect(screen.getByRole('button', { name: 'Next' })).toHaveFocus();
        expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    });
});
