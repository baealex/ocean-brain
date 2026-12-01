import { describe, expect, it } from 'vitest';

import { getGraphCardPlacement } from './graph-card-placement';

const viewport = { canvas: { width: 900, height: 600 }, card: { width: 280, height: 180 } };

describe('graph note card placement', () => {
    it('sits twelve pixels to the right of the drawn node and centers vertically', () => {
        expect(getGraphCardPlacement({ ...viewport, node: { x: 300, y: 300, radius: 12 } })).toEqual({
            x: 324,
            y: 210,
            visible: true,
        });
    });

    it('uses the right side up to the edge and flips left when the card would overflow', () => {
        expect(getGraphCardPlacement({ ...viewport, node: { x: 596, y: 300, radius: 12 } }).x).toBe(620);
        expect(getGraphCardPlacement({ ...viewport, node: { x: 597, y: 300, radius: 12 } }).x).toBe(293);
        expect(getGraphCardPlacement({ ...viewport, node: { x: 880, y: 300, radius: 12 } }).x).toBe(576);
    });

    it.each([
        { y: 20, expected: 8 },
        { y: 580, expected: 412 },
    ])('clamps the card inside the canvas with an eight pixel margin at y=$y', ({ y, expected }) => {
        expect(getGraphCardPlacement({ ...viewport, node: { x: 300, y, radius: 12 } }).y).toBe(expected);
    });

    it.each([
        { x: -13, y: 300 },
        { x: 913, y: 300 },
        { x: 300, y: -13 },
        { x: 300, y: 613 },
    ])('hides the card when the drawn node is outside the canvas at $x,$y', (point) => {
        expect(getGraphCardPlacement({ ...viewport, node: { ...point, radius: 12 } }).visible).toBe(false);
    });

    it('keeps the card visible while part of the drawn node is still in view', () => {
        expect(getGraphCardPlacement({ ...viewport, node: { x: -10, y: 300, radius: 12 } }).visible).toBe(true);
    });
});
