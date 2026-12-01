import { useState } from 'react';
import * as Icon from '~/components/icon';
import { Button, Text } from '~/components/ui';
import { GraphUnlinkedNotesPanel } from './GraphUnlinkedNotesPanel';
import type { GraphVisualNode } from './graph-data';

interface GraphInsightsProps {
    isolatedNodes: GraphVisualNode[];
}

export function GraphInsights({ isolatedNodes }: GraphInsightsProps) {
    const [isReviewOpen, setIsReviewOpen] = useState(false);

    return (
        <section aria-labelledby="graph-insights-heading" className="surface-base mt-4 overflow-hidden">
            <div className="flex flex-col gap-1 border-b border-border-subtle px-4 py-3.5 sm:px-5">
                <div className="flex min-w-0 items-start gap-2.5">
                    <Icon.Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-tertiary" aria-hidden="true" />
                    <div className="min-w-0">
                        <Text id="graph-insights-heading" as="h2" variant="heading" weight="bold">
                            Next steps
                        </Text>
                    </div>
                </div>
            </div>

            {isolatedNodes.length > 0 ? (
                <>
                    <div className="p-3 sm:p-4">
                        <article className="flex min-w-0 flex-col">
                            <div className="flex items-start gap-2.5">
                                <Icon.LinkSimple
                                    className="mt-0.5 h-4 w-4 shrink-0 text-fg-tertiary"
                                    aria-hidden="true"
                                />
                                <div className="min-w-0">
                                    <Text as="h3" variant="label" weight="semibold">
                                        Notes without connections
                                    </Text>
                                    <Text as="p" variant="meta" tone="tertiary" className="mt-1">
                                        {isolatedNodes.length} {isolatedNodes.length === 1 ? 'note has' : 'notes have'}{' '}
                                        no links yet.
                                    </Text>
                                </div>
                            </div>
                            <Button
                                type="button"
                                variant="raised"
                                size="lg"
                                aria-expanded={isReviewOpen}
                                onClick={() => setIsReviewOpen((open) => !open)}
                                className="mt-3 self-start"
                            >
                                {isReviewOpen ? 'Hide review' : 'Review notes'}
                                <Icon.ArrowRight className="h-4 w-4" aria-hidden="true" />
                            </Button>
                        </article>
                    </div>
                    {isReviewOpen && <GraphUnlinkedNotesPanel nodes={isolatedNodes} />}
                </>
            ) : (
                <Text as="p" variant="meta" tone="tertiary" className="px-4 py-6 text-center sm:px-5">
                    No follow-up items right now.
                </Text>
            )}
        </section>
    );
}
