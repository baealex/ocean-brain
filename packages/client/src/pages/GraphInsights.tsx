import { useState } from 'react';
import { Button, Text } from '~/components/ui';
import { GraphUnlinkedNotesPanel } from './GraphUnlinkedNotesPanel';
import type { GraphVisualNode } from './graph-data';

interface GraphInsightsProps {
    isolatedNodes: GraphVisualNode[];
}

export function GraphInsights({ isolatedNodes }: GraphInsightsProps) {
    const [isReviewOpen, setIsReviewOpen] = useState(false);

    return (
        <section
            aria-labelledby="graph-insights-heading"
            className="mt-4 rounded-lg bg-elevated p-4 shadow-[var(--surface-shadow)]"
        >
            <Text id="graph-insights-heading" as="h2" className="sr-only">
                Next steps
            </Text>
            {isolatedNodes.length > 0 ? (
                <>
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <Text as="h3" variant="meta" weight="bold">
                                Notes without connections
                            </Text>
                            <Text as="p" variant="label" tone="tertiary" className="mt-1">
                                {isolatedNodes.length} {isolatedNodes.length === 1 ? 'note has' : 'notes have'} no links
                                yet.
                            </Text>
                        </div>
                        <Button
                            type="button"
                            variant="raised"
                            size="sm"
                            aria-expanded={isReviewOpen}
                            aria-controls="graph-unlinked-review"
                            onClick={() => setIsReviewOpen((open) => !open)}
                        >
                            {isReviewOpen ? 'Hide review' : 'Review notes'}
                        </Button>
                    </div>
                    {isReviewOpen && <GraphUnlinkedNotesPanel nodes={isolatedNodes} />}
                </>
            ) : (
                <Text as="p" variant="meta" tone="tertiary">
                    No follow-up items right now.
                </Text>
            )}
        </section>
    );
}
