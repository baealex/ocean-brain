import type { Theme } from '~/store/theme';

export interface GraphTheme {
    background: string;
    clusterNode: string[];
    clusterNodeDimmed: string[];
    clusterArea: string[];
    clusterAreaFocused: string[];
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

interface GraphClusterAreaFillOptions {
    isFocused: boolean;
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
    clusterArea: colors.map((color) => withOpacity(color, 0.04)),
    clusterAreaFocused: colors.map((color) => withOpacity(color, 0.08)),
    clusterLabel: colors.map(() => labelColor),
});

const LIGHT_THEME: GraphTheme = {
    ...createClusterPalette(['#08697a', '#506a75', '#426e5c', '#af475c'], '#58717b'),
    background: '#ffffff',
    nodeStroke: '#ffffff',
    nodeSelectedStroke: '#08697a',
    nodeConnectedStroke: '#758d98',
    labelBackground: 'rgba(255,255,255,0.96)',
    labelText: '#183641',
    labelFontFamily: 'Pretendard, system-ui, sans-serif',
    linkIdle: 'rgba(88,113,123,0.28)',
    linkConnected: '#08697a',
    linkDimmed: 'rgba(88,113,123,0.08)',
};

const DARK_THEME: GraphTheme = {
    ...createClusterPalette(['#86d4db', '#b0c7d1', '#90aea4', '#f19aa9'], '#a4bdc8'),
    background: '#1b303f',
    nodeStroke: '#1b303f',
    nodeSelectedStroke: '#86d4db',
    nodeConnectedStroke: '#7c9aa8',
    labelBackground: 'rgba(27,48,63,0.96)',
    labelText: '#e9f3f6',
    labelFontFamily: 'Pretendard, system-ui, sans-serif',
    linkIdle: 'rgba(164,189,200,0.34)',
    linkConnected: '#86d4db',
    linkDimmed: 'rgba(164,189,200,0.08)',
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

export function getGraphClusterAreaFill(theme: Theme, colorIndex: number, options: GraphClusterAreaFillOptions) {
    const palette = getGraphTheme(theme);
    if (options.isDimmed) {
        return 'transparent';
    }

    const colors = options.isFocused ? palette.clusterAreaFocused : palette.clusterArea;
    return colors[colorIndex % colors.length];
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
