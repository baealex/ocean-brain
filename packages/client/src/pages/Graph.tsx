import { useSuspenseQuery } from '@tanstack/react-query';
import { type ReactNode, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fetchNoteGraph } from '~/apis/note.api';
import { QueryBoundary, QueryErrorView } from '~/components/app';
import * as Icon from '~/components/icon';
import { Empty, PageLayout, Skeleton } from '~/components/shared';
import { Button, Text } from '~/components/ui';
import { useWorkspaceScope } from '~/hooks/useWorkspaceScope';
import { queryKeys } from '~/modules/query-key-factory';
import { GraphCanvas } from './GraphCanvas';
import { GraphCanvasControls } from './GraphCanvasControls';
import { GraphInsights } from './GraphInsights';
import { GraphNoteSearch } from './GraphNoteSearch';
import {
    createAdjacencyMap,
    createConnectionMapData,
    getConnectedGraphNodes,
    getSelectedGraphNode,
    sortGraphNodes,
} from './graph-data';
import { getGraphAreaName } from './graph-labels';
import { useGraphSelection } from './useGraphSelection';

function GraphHeader({ description, controls }: { description?: ReactNode; controls?: ReactNode }) {
    return (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3 min-[1000px]:items-center">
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
    const searchRef = useRef<HTMLInputElement>(null);
    const canvasContainerRef = useRef<HTMLDivElement>(null);
    const pendingNoteFocusRef = useRef<string | null>(null);
    const scope = useWorkspaceScope();
    const [focusedClusterId, setFocusedClusterId] = useState<string | null>(null);
    const [focusRequest, setFocusRequest] = useState(0);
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
    const activeClusterId = graphData?.clusters.some((cluster) => cluster.id === focusedClusterId)
        ? focusedClusterId
        : null;
    const focusedCluster = graphData?.clusters.find((cluster) => cluster.id === activeClusterId);

    const handleSelectNode = useCallback(
        (nodeId: string) => {
            const node = selectableNodes.find((item) => item.id === nodeId);
            setFocusedClusterId((current) => (node?.clusterId === current ? current : null));
            setFocusRequest((request) => request + 1);
            selectNode(nodeId);
        },
        [selectableNodes, selectNode],
    );

    const handleFocusCluster = useCallback(
        (clusterId: string) => {
            clearSelection();
            setFocusedClusterId(clusterId);
            setFocusRequest((request) => request + 1);
        },
        [clearSelection],
    );

    const handleClearMapFocus = useCallback(() => {
        setFocusedClusterId(null);
        setFocusRequest((request) => request + 1);
        clearSelection();
    }, [clearSelection]);

    const handleSelectNodeFromControl = useCallback(
        (nodeId: string) => {
            pendingNoteFocusRef.current = nodeId;
            handleSelectNode(nodeId);
        },
        [handleSelectNode],
    );

    useLayoutEffect(() => {
        if (selectedNode?.id !== pendingNoteFocusRef.current) return;
        const heading = notePanelRef.current?.querySelector<HTMLHeadingElement>('#graph-note-heading');
        if (heading) {
            heading.focus({ preventScroll: true });
            pendingNoteFocusRef.current = null;
        }
    }, [selectedNode?.id, focusRequest]);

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
                    <div className="flex w-full min-w-0 flex-col items-start gap-2 min-[1000px]:w-auto min-[1000px]:flex-row min-[1000px]:items-center">
                        <GraphNoteSearch
                            inputRef={searchRef}
                            clusters={graphData.clusters}
                            nodes={selectableNodes}
                            onFocusCluster={handleFocusCluster}
                            onSelectNode={handleSelectNodeFromControl}
                        />
                        {focusedCluster && (
                            <div className="flex min-h-11 max-w-full items-center gap-2 rounded-full border border-border-raised bg-elevated pr-1 pl-4 shadow-[var(--surface-shadow)]">
                                <Text
                                    as="span"
                                    variant="meta"
                                    className="max-w-48"
                                    truncate
                                    title={focusedCluster.label}
                                >
                                    {focusedCluster.label}
                                </Text>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label="All areas"
                                    onClick={() => {
                                        handleClearMapFocus();
                                        canvasContainerRef.current
                                            ?.querySelector<HTMLElement>('[aria-label="Connection map"]')
                                            ?.focus({ preventScroll: true });
                                    }}
                                >
                                    <Icon.Close className="size-3.5" aria-hidden="true" />
                                </Button>
                            </div>
                        )}
                    </div>
                }
            />
            <div ref={canvasContainerRef} className="relative min-w-0">
                {graphData.nodes.length > 0 ? (
                    <GraphCanvas
                        adjacencyMap={adjacencyMap}
                        focusedClusterId={activeClusterId}
                        graphData={graphData}
                        notePanelRef={notePanelRef}
                        searchInputRef={searchRef}
                        focusRequest={focusRequest}
                        onClearFocus={handleClearMapFocus}
                        onFocusCluster={handleFocusCluster}
                        onOpenNode={openNode}
                        onSelectNode={handleSelectNode}
                        selectedNodeId={selectedNode?.id ?? null}
                    />
                ) : (
                    <div className="surface-base graph-viewport flex w-full items-center justify-center p-6">
                        <Empty title="No connections yet" />
                    </div>
                )}
                {selectedNode && (
                    <div
                        ref={notePanelRef}
                        className={`graph-note-panel mt-4 ${selectedNode.isIsolated ? '' : 'graph-note-panel-anchored min-[1000px]:absolute min-[1000px]:top-0 min-[1000px]:left-0 min-[1000px]:z-10 min-[1000px]:mt-0 min-[1000px]:max-h-[calc(100%-16px)] min-[1000px]:w-[280px] min-[1000px]:overflow-y-auto min-[1000px]:overscroll-contain'}`}
                    >
                        <GraphCanvasControls
                            onClearSelection={() => {
                                clearSelection();
                                searchRef.current?.focus({ preventScroll: true });
                            }}
                            onSelectNode={handleSelectNodeFromControl}
                            selectedConnectedNodes={selectedConnectedNodes}
                            selectedNode={selectedNode}
                        />
                    </div>
                )}
            </div>
            <Text as="p" role="status" aria-live="polite" className="sr-only">
                {selectedNode
                    ? `${selectedNode.title || 'Untitled'} selected in ${getGraphAreaName({ label: selectedNode.clusterLabel, isIsolated: selectedNode.isIsolated })}, with ${selectedConnectedNodes.length} direct connections.`
                    : focusedCluster
                      ? `${getGraphAreaName(focusedCluster)} highlighted.`
                      : `${graphData.clusters.length} connection areas available.`}
            </Text>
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
