import { useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useCallback, useMemo, useRef, useState } from 'react';
import { fetchNoteGraph } from '~/apis/note.api';
import { QueryBoundary, QueryErrorView } from '~/components/app';
import { Empty, PageLayout, Skeleton } from '~/components/shared';
import { Text } from '~/components/ui';
import { useWorkspaceScope } from '~/hooks/useWorkspaceScope';
import { queryKeys } from '~/modules/query-key-factory';
import { GraphCanvas } from './GraphCanvas';
import { GraphAreaControl, GraphCanvasControls } from './GraphCanvasControls';
import { GraphInsights } from './GraphInsights';
import {
    createAdjacencyMap,
    createConnectionMapData,
    getConnectedGraphNodes,
    getSelectedGraphNode,
    sortGraphNodes,
} from './graph-data';
import { useGraphSelection } from './useGraphSelection';

function GraphHeader({ description, controls }: { description?: ReactNode; controls?: ReactNode }) {
    return (
        <header className="mb-4 flex items-start justify-between gap-3 min-[1000px]:items-center">
            <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                <Text as="h1" variant="display" weight="bold" tracking="tighter" aria-label="Knowledge Graph">
                    Graph
                </Text>
                {description ? (
                    <Text as="span" variant="meta" tone="secondary">
                        {description}
                    </Text>
                ) : null}
            </div>
            {controls}
        </header>
    );
}

const graphPageFallback = (
    <PageLayout title="Knowledge Graph" variant="none">
        <GraphHeader description={<Skeleton width={184} height={16} className="rounded-full" />} />
        <div className="surface-base graph-viewport relative w-full overflow-hidden">
            <Skeleton width="100%" height="100%" />
        </div>
    </PageLayout>
);

function GraphContent() {
    const notePanelRef = useRef<HTMLDivElement>(null);
    const scope = useWorkspaceScope();
    const [focusedClusterId, setFocusedClusterId] = useState<string | null>(null);
    const { clearSelection, openNode, selectNode, selectedNodeId } = useGraphSelection();

    const { data } = useSuspenseQuery({
        queryKey: queryKeys.notes.graph(scope),
        queryFn: async () => {
            const response = await fetchNoteGraph(scope);
            if (response.type === 'error') {
                throw response;
            }
            return response.noteGraph;
        },
    });

    const graphData = useMemo(() => createConnectionMapData(data), [data]);
    const adjacencyMap = useMemo(
        () => (graphData ? createAdjacencyMap(graphData.links) : new Map<string, Set<string>>()),
        [graphData],
    );
    const graphNodes = useMemo(() => (graphData ? sortGraphNodes(graphData.nodes) : []), [graphData]);
    const selectableNodes = useMemo(
        () => (graphData ? [...graphNodes, ...sortGraphNodes(graphData.isolatedNodes)] : []),
        [graphData, graphNodes],
    );
    const selectedNode = useMemo(
        () => getSelectedGraphNode(selectableNodes, selectedNodeId),
        [selectableNodes, selectedNodeId],
    );
    const selectedConnectedNodes = useMemo(
        () => getConnectedGraphNodes(selectableNodes, adjacencyMap, selectedNode?.id ?? null),
        [adjacencyMap, selectableNodes, selectedNode],
    );
    const hubNode = graphNodes[0] ?? null;
    const hubConnectedNodes = useMemo(
        () => getConnectedGraphNodes(selectableNodes, adjacencyMap, hubNode?.id ?? null),
        [adjacencyMap, hubNode, selectableNodes],
    );
    const activeClusterId = graphData?.clusters.some((cluster) => cluster.id === focusedClusterId)
        ? focusedClusterId
        : null;

    const handleSelectNode = useCallback(
        (nodeId: string) => {
            setFocusedClusterId(null);
            selectNode(nodeId);
        },
        [selectNode],
    );

    const handleFocusCluster = useCallback(
        (clusterId: string) => {
            clearSelection();
            setFocusedClusterId((currentClusterId) => (currentClusterId === clusterId ? null : clusterId));
        },
        [clearSelection],
    );

    const handleClearMapFocus = useCallback(() => {
        setFocusedClusterId(null);
        clearSelection();
    }, [clearSelection]);

    if (!graphData) {
        return (
            <PageLayout title="Knowledge Graph" variant="none">
                <GraphHeader description="0 notes · 0 connections · 0 areas" />
                <Empty title="No notes yet" />
            </PageLayout>
        );
    }

    const totalNodeCount = graphData.nodes.length + graphData.isolatedNodes.length;
    const graphDescription = [
        `${totalNodeCount} notes`,
        `${graphData.links.length} ${graphData.links.length === 1 ? 'connection' : 'connections'}`,
        graphData.clusters.length > 1 ? `${graphData.clusters.length} areas` : null,
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <PageLayout title="Knowledge Graph" variant="none">
            <GraphHeader
                description={graphDescription}
                controls={
                    graphData.clusters.length > 0 ? (
                        <GraphAreaControl
                            clusters={graphData.clusters}
                            focusedClusterId={activeClusterId}
                            onFocusCluster={handleFocusCluster}
                        />
                    ) : null
                }
            />
            <div className="relative min-w-0">
                {graphData.nodes.length > 0 ? (
                    <>
                        <GraphCanvas
                            adjacencyMap={adjacencyMap}
                            focusedClusterId={activeClusterId}
                            graphData={graphData}
                            notePanelRef={notePanelRef}
                            onClearFocus={handleClearMapFocus}
                            onOpenNode={openNode}
                            onSelectNode={handleSelectNode}
                            selectedNodeId={selectedNode?.id ?? null}
                        />
                        <div
                            ref={notePanelRef}
                            className="graph-note-panel mt-4 min-[1000px]:absolute min-[1000px]:top-4 min-[1000px]:left-4 min-[1000px]:z-10 min-[1000px]:mt-0 min-[1000px]:max-h-[calc(100%-2rem)] min-[1000px]:w-[280px] min-[1000px]:overflow-y-auto min-[1000px]:overscroll-contain"
                        >
                            <GraphCanvasControls
                                clusters={graphData.clusters}
                                focusedClusterId={activeClusterId}
                                hubConnectedNodes={hubConnectedNodes}
                                hubNode={hubNode}
                                onClearSelection={clearSelection}
                                onSelectNode={handleSelectNode}
                                selectedConnectedNodes={selectedConnectedNodes}
                                selectedNode={selectedNode}
                            />
                        </div>
                    </>
                ) : (
                    <div className="surface-base graph-viewport flex w-full items-center justify-center p-6">
                        <Empty title="No connections yet" />
                    </div>
                )}
            </div>
            <GraphInsights isolatedNodes={graphData.isolatedNodes} />
        </PageLayout>
    );
}

export default function Graph() {
    const scope = useWorkspaceScope();
    return (
        <QueryBoundary
            fallback={graphPageFallback}
            resetKeys={[scope.kind, scope.kind === 'workspace' ? scope.workspaceId : null]}
            errorTitle="Failed to load graph"
            errorDescription="Retry loading your linked note constellation"
            renderError={({ error, retry }) => (
                <PageLayout title="Knowledge Graph" variant="none">
                    <GraphHeader />
                    <QueryErrorView
                        title="Failed to load graph"
                        description="Retry loading your linked note constellation"
                        error={error}
                        onRetry={retry}
                    />
                </PageLayout>
            )}
        >
            <GraphContent />
        </QueryBoundary>
    );
}
