import { type RefObject, useLayoutEffect } from 'react';

function firstVisibleCard(grid: HTMLElement, viewportTop: number, viewportBottom: number) {
    let start = 0;
    let end = grid.children.length;
    while (start < end) {
        const middle = Math.floor((start + end) / 2);
        if (grid.children[middle].getBoundingClientRect().top < viewportTop) {
            start = middle + 1;
        } else {
            end = middle;
        }
    }
    const card = grid.children.item(start);
    if (card && card.getBoundingClientRect().top < viewportBottom) return card;
    const partialCard = start > 0 ? grid.children.item(start - 1) : null;
    return partialCard && partialCard.getBoundingClientRect().bottom > viewportTop ? partialCard : null;
}

export default function useNoteGridScrollAnchor(gridRef: RefObject<HTMLElement | null>, hasNotes: boolean) {
    useLayoutEffect(() => {
        if (!hasNotes) return;
        const grid = gridRef.current;
        const scrollRoot = grid?.closest('main');
        if (!grid || !scrollRoot || typeof ResizeObserver === 'undefined') return;

        let width = grid.clientWidth;
        let anchor: { card: Element; offset: number } | null = null;
        const viewportTop = () => {
            const top = scrollRoot.getBoundingClientRect().top;
            return Math.max(top, scrollRoot.firstElementChild?.getBoundingClientRect().bottom ?? top);
        };
        const rememberAnchor = () => {
            if (grid.clientWidth !== width) return;
            const top = viewportTop();
            const card =
                grid.getBoundingClientRect().top <= top
                    ? firstVisibleCard(grid, top, scrollRoot.getBoundingClientRect().bottom)
                    : null;
            anchor = card ? { card, offset: card.getBoundingClientRect().top - top } : null;
        };

        const observer = new ResizeObserver(() => {
            const nextWidth = grid.clientWidth;
            if (nextWidth === width) return;
            width = nextWidth;
            if (anchor?.card.parentElement === grid) {
                const offset = anchor.card.getBoundingClientRect().top - viewportTop();
                scrollRoot.scrollTop += offset - anchor.offset;
            }
            rememberAnchor();
        });

        rememberAnchor();
        observer.observe(grid);
        scrollRoot.addEventListener('scroll', rememberAnchor, { passive: true });
        return () => {
            observer.disconnect();
            scrollRoot.removeEventListener('scroll', rememberAnchor);
        };
    }, [gridRef, hasNotes]);
}
