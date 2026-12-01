interface GraphCardPlacementOptions {
    node: { x: number; y: number; radius: number };
    card: { width: number; height: number };
    canvas: { width: number; height: number };
}

export function getGraphCardPlacement({ node, card, canvas }: GraphCardPlacementOptions) {
    const gap = 12;
    const margin = 8;
    const right = node.x + node.radius + gap;

    return {
        x: right + card.width <= canvas.width ? right : node.x - node.radius - gap - card.width,
        y: Math.max(margin, Math.min(node.y - card.height / 2, canvas.height - card.height - margin)),
        visible:
            node.x + node.radius >= 0 &&
            node.x - node.radius <= canvas.width &&
            node.y + node.radius >= 0 &&
            node.y - node.radius <= canvas.height,
    };
}
