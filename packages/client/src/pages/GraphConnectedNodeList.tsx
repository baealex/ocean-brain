import classNames from 'classnames';

import * as Icon from '~/components/icon';
import { Text } from '~/components/ui';
import { useTheme } from '~/store/theme';
import type { GraphVisualNode } from './graph-data';
import { getGraphClusterColor } from './graph-theme';

interface GraphConnectedNodeListProps {
    className?: string;
    nodes: GraphVisualNode[];
    onSelectNode: (nodeId: string) => void;
}

export function GraphConnectedNodeList({ className, nodes, onSelectNode }: GraphConnectedNodeListProps) {
    const { theme } = useTheme((state) => state);

    return (
        <div className={classNames('w-full overflow-x-auto overscroll-contain pb-1', className)}>
            <ul className="flex w-max min-w-full gap-2" aria-label="Connected notes">
                {nodes.map((node) => (
                    <li key={node.id}>
                        <button
                            type="button"
                            onClick={() => onSelectNode(node.id)}
                            className="soft-chip focus-ring-soft min-h-10 max-w-52 min-w-28 shrink-0 gap-2 text-left outline-none transition-colors hover:bg-emphasis max-[999px]:min-h-11"
                            title={node.title || 'Untitled'}
                        >
                            <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: getGraphClusterColor(theme, node.clusterColorIndex) }}
                                aria-hidden="true"
                            />
                            <Text as="span" variant="label" tone="current" truncate>
                                {node.title || 'Untitled'}
                            </Text>
                            <Icon.ArrowRight className="h-3.5 w-3.5 shrink-0 text-fg-tertiary" aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>
        </div>
    );
}
