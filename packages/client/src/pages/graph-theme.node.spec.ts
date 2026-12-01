import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
    getGraphClusterAreaFill,
    getGraphClusterColor,
    getGraphLinkColor,
    getGraphNodeFill,
    getGraphTheme,
} from './graph-theme';

const luminance = (hex: string) => {
    const channels = [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
    const [red, green, blue] = channels.map((value) =>
        value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
    );
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};
const contrast = (first: string, second: string) => {
    const values = [luminance(first), luminance(second)].sort((left, right) => right - left);
    return (values[0] + 0.05) / (values[1] + 0.05);
};

describe('graph theme', () => {
    it('keeps connection colors distinct and aligned across visual states', () => {
        const light = getGraphTheme('light');
        const dark = getGraphTheme('dark');

        for (const palette of [light, dark]) {
            expect(new Set(palette.clusterNode).size).toBe(palette.clusterNode.length);
            expect(palette.clusterNode.length).toBeGreaterThan(1);
            expect(palette.clusterNodeDimmed).toHaveLength(palette.clusterNode.length);
            expect(palette.clusterArea).toHaveLength(palette.clusterNode.length);
            expect(palette.clusterAreaFocused).toHaveLength(palette.clusterNode.length);
            expect(palette.clusterLabel).toHaveLength(palette.clusterNode.length);
        }
    });

    it('keeps cluster identity while dimming nodes outside the current focus', () => {
        expect(getGraphNodeFill('light', { colorIndex: 2, isDimmed: false })).toBe(getGraphClusterColor('light', 2));
        expect(getGraphNodeFill('light', { colorIndex: 2, isDimmed: true })).toContain('rgba');
    });

    it('strengthens only the focused interest area', () => {
        expect(
            getGraphClusterAreaFill('light', 1, {
                isFocused: true,
                isDimmed: false,
            }),
        ).not.toBe(
            getGraphClusterAreaFill('light', 1, {
                isFocused: false,
                isDimmed: false,
            }),
        );
        expect(
            getGraphClusterAreaFill('light', 1, {
                isFocused: false,
                isDimmed: true,
            }),
        ).toBe('transparent');
    });

    it('maps links to idle, connected, and dimmed states', () => {
        const palette = getGraphTheme('dark');

        expect(getGraphLinkColor('dark', { isConnected: false, isDimmed: false })).toBe(palette.linkIdle);
        expect(getGraphLinkColor('dark', { isConnected: true, isDimmed: false })).toBe(palette.linkConnected);
        expect(getGraphLinkColor('dark', { isConnected: true, isDimmed: true })).toBe(palette.linkDimmed);
    });

    it.each([
        'light',
        'dark',
    ] as const)('keeps %s canvas colors in the system palette with readable labels', (theme) => {
        const stylesheet = readFileSync(new URL('../styles/tailwind.css', import.meta.url), 'utf8');
        const palette = getGraphTheme(theme);

        for (const color of [
            palette.background,
            palette.labelText,
            palette.nodeSelectedStroke,
            ...palette.clusterNode,
        ]) {
            expect(stylesheet).toContain(color);
        }
        expect(contrast(palette.labelText, palette.background)).toBeGreaterThanOrEqual(4.5);
        for (const color of palette.clusterLabel) {
            expect(contrast(color, palette.background)).toBeGreaterThanOrEqual(4.5);
        }
        for (const color of palette.clusterNode) {
            expect(contrast(color, palette.background)).toBeGreaterThanOrEqual(3);
        }
    });
});
