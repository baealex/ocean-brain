import type { Theme } from '~/store/theme';

export interface GraphTheme {
    background: string;
    clusterNode: string[];
    clusterNodeDimmed: string[];
    clusterLabel: string[];
    nodeStroke: string;
    nodeSelectedStroke: string;
    nodeConnectedStroke: string;
    labelBackground: string;
    labelText: string;
    labelFontFamily: string;
    linkIdle: string;
    linkConnected: string;
    linkDimmed: string;
}

interface GraphNodeFillOptions {
    colorIndex: number;
    isDimmed: boolean;
}

interface GraphLinkColorOptions {
    isConnected: boolean;
    isDimmed: boolean;
}

interface GraphLabelFontOptions {
    fontSize: number;
    emphasize: boolean;
}

const withOpacity = (color: string, opacity: number) => {
    const channels = [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16));
    return `rgba(${channels.join(',')},${opacity})`;
};

const createClusterPalette = (colors: string[], labelColor: string) => ({
    clusterNode: colors,
    clusterNodeDimmed: colors.map((color) => withOpacity(color, 0.2)),
    clusterLabel: colors.map(() => labelColor),
});

const LIGHT_THEME: GraphTheme = {
    ...createClusterPalette(['#2f86e8', '#5e6b82', '#426e5c', '#af475c'], '#5e6b82'),
    background: '#ffffff',
    nodeStroke: '#ffffff',
    nodeSelectedStroke: '#1663c7',
    nodeConnectedStroke: '#878f9b',
    labelBackground: 'rgba(255,255,255,0.96)',
    labelText: '#14213a',
    labelFontFamily: 'Pretendard, system-ui, sans-serif',
    linkIdle: 'rgba(94,107,130,0.28)',
    linkConnected: '#2f86e8',
    linkDimmed: 'rgba(94,107,130,0.08)',
};

const DARK_THEME: GraphTheme = {
    ...createClusterPalette(['#57abff', '#9a9aa3', '#90aea4', '#f19aa9'], '#9a9aa3'),
    background: '#242428',
    nodeStroke: '#242428',
    nodeSelectedStroke: '#57abff',
    nodeConnectedStroke: '#75757f',
    labelBackground: 'rgba(36,36,40,0.96)',
    labelText: '#e4e4e7',
    labelFontFamily: 'Pretendard, system-ui, sans-serif',
    linkIdle: 'rgba(154,154,163,0.34)',
    linkConnected: '#57abff',
    linkDimmed: 'rgba(154,154,163,0.08)',
};

export function getGraphTheme(theme: Theme): GraphTheme {
    return theme === 'dark' ? DARK_THEME : LIGHT_THEME;
}

export function getGraphClusterColor(theme: Theme, colorIndex: number) {
    const palette = getGraphTheme(theme);
    return palette.clusterNode[colorIndex % palette.clusterNode.length];
}

export function getGraphNodeFill(theme: Theme, options: GraphNodeFillOptions) {
    const palette = getGraphTheme(theme);
    const colors = options.isDimmed ? palette.clusterNodeDimmed : palette.clusterNode;
    return colors[options.colorIndex % colors.length];
}

export function getGraphClusterLabelColor(theme: Theme, colorIndex: number) {
    const palette = getGraphTheme(theme);
    return palette.clusterLabel[colorIndex % palette.clusterLabel.length];
}

export function getGraphLinkColor(theme: Theme, options: GraphLinkColorOptions): string {
    const palette = getGraphTheme(theme);

    if (options.isDimmed) {
        return palette.linkDimmed;
    }

    return options.isConnected ? palette.linkConnected : palette.linkIdle;
}

export function getGraphLabelFont(theme: Theme, options: GraphLabelFontOptions): string {
    const palette = getGraphTheme(theme);
    const weight = options.emphasize ? '700' : '400';

    return `${weight} ${options.fontSize}px ${palette.labelFontFamily}`;
}
