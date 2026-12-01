import {
    createRootRoute,
    createRoute,
    createRouter,
    defaultStringifySearch,
    lazyRouteComponent,
    Outlet,
    redirect,
} from '@tanstack/react-router';
import { fetchView } from '~/apis/view.api';
import { RouteErrorView, RouteNotFoundView, RoutePendingView } from '~/components/app';
import { SiteLayout } from '~/components/layout';
import {
    stripDefaultPagination,
    stripDefaultTagPagination,
    validateCalendarSearch,
    validateGraphSearch,
    validateHomeSearch,
    validateIntegrationSearch,
    validateIntegrationSettingsSearch,
    validateIntegrationsSearch,
    validateNoteSearch,
    validatePaginationSearch,
    validateReminderSearch,
    validateSearchPageSearch,
    validateTagSearch,
    validateViewNotesSearch,
    validateViewsSearch,
} from '~/modules/route-search';
import {
    CALENDAR_ROUTE,
    GRAPH_ROUTE,
    HOME_ROUTE,
    INTEGRATION_ROUTE,
    NOTE_ROUTE,
    REMINDERS_ROUTE,
    SEARCH_ROUTE,
    SETTINGS_IMPORT_ROUTE,
    SETTINGS_INTEGRATION_CONNECT_ROUTE,
    SETTINGS_INTEGRATION_DETAIL_ROUTE,
    SETTINGS_INTEGRATIONS_ROUTE,
    SETTINGS_MANAGE_IMAGE_DETAIL_ROUTE,
    SETTINGS_MANAGE_IMAGE_ROUTE,
    SETTINGS_MCP_ROUTE,
    SETTINGS_NAVIGATION_ROUTE,
    SETTINGS_PLACEHOLDER_ROUTE,
    SETTINGS_PROPERTIES_ROUTE,
    SETTINGS_ROUTE,
    SETTINGS_SEARCH_ROUTE,
    SETTINGS_TRASH_ROUTE,
    SETTINGS_WORKSPACE_ROUTE,
    SETTINGS_WORKSPACES_ROUTE,
    TAG_NOTES_ROUTE,
    TAG_ROUTE,
    VIEW_NOTES_ROUTE,
    VIEWS_ROUTE,
} from '~/modules/url';
import { buildLegacyViewNotesRouteState } from '~/modules/view-route-state';
import { validateWorkspaceSearch } from '~/modules/workspace-scope';
import Home from '~/pages/Home';
import { WorkspaceProvider } from '~/store/workspace';

const rootRoute = createRootRoute({
    validateSearch: validateWorkspaceSearch,
    component: () => (
        <WorkspaceProvider>
            <SiteLayout>
                <Outlet />
            </SiteLayout>
        </WorkspaceProvider>
    ),
    errorComponent: RouteErrorView,
    notFoundComponent: RouteNotFoundView,
});

const homeRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: HOME_ROUTE,
    component: Home,
    validateSearch: validateHomeSearch,
});

const calendarRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: CALENDAR_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/Calendar')),
    pendingComponent: () => (
        <RoutePendingView title="Loading calendar" description="Preparing note and reminder snapshots." />
    ),
    validateSearch: validateCalendarSearch,
});

const viewsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: VIEWS_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/Views')),
    pendingComponent: () => <RoutePendingView title="Loading views" description="Preparing your saved dashboards." />,
    validateSearch: validateViewsSearch,
});

const remindersRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: REMINDERS_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/Reminders')),
    pendingComponent: () => (
        <RoutePendingView title="Loading reminders" description="Preparing your reminder workspace." />
    ),
    validateSearch: validateReminderSearch,
});

const graphRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: GRAPH_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/Graph')),
    pendingComponent: () => (
        <RoutePendingView title="Loading graph" description="Preparing the linked note constellation." />
    ),
    validateSearch: validateGraphSearch,
});

const searchRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SEARCH_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/Search')),
    pendingComponent: () => <RoutePendingView title="Loading search" description="Preparing indexed note results." />,
    validateSearch: validateSearchPageSearch,
});

const tagRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: TAG_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/Tag')),
    pendingComponent: () => <RoutePendingView title="Loading tags" description="Preparing the tag catalog." />,
    validateSearch: validateTagSearch,
    search: { middlewares: [stripDefaultTagPagination] },
});

const noteRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: NOTE_ROUTE,
    validateSearch: validateNoteSearch,
    component: lazyRouteComponent(() => import('~/pages/Note')),
    pendingComponent: () => (
        <RoutePendingView title="Loading note" description="Preparing the editor and note content." />
    ),
});

const tagNotesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: TAG_NOTES_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/TagNotes')),
    pendingComponent: () => (
        <RoutePendingView title="Loading tagged notes" description="Preparing notes for the selected tag." />
    ),
    validateSearch: validatePaginationSearch,
    search: { middlewares: [stripDefaultPagination] },
});

const viewNotesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: VIEW_NOTES_ROUTE,
    validateSearch: validateViewNotesSearch,
    beforeLoad: async ({ search }) => {
        const viewResponse = search.viewId ? await fetchView(search.viewId).catch(() => null) : null;
        const view = viewResponse?.type === 'success' ? viewResponse.view : null;

        throw redirect({
            to: VIEWS_ROUTE,
            search: {
                workspace: view?.workspaceId,
                group: view?.groupId,
                state: view ? buildLegacyViewNotesRouteState(view.id, search.page, view.limit) : undefined,
            },
            replace: true,
        });
    },
});

const settingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting')),
    pendingComponent: () => (
        <RoutePendingView title="Loading settings" description="Preparing workspace preferences." />
    ),
});

const integrationsSettingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_INTEGRATIONS_ROUTE,
    validateSearch: validateIntegrationsSearch,
    beforeLoad: ({ search }) => {
        if (search.connection)
            throw redirect({
                to: SETTINGS_INTEGRATION_DETAIL_ROUTE,
                params: { connectionId: search.connection },
                replace: true,
            });
    },
    component: lazyRouteComponent(() => import('~/pages/setting/integrations')),
});
const integrationConnectRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_INTEGRATION_CONNECT_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/integration-connect')),
});
const integrationSettingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_INTEGRATION_DETAIL_ROUTE,
    validateSearch: validateIntegrationSettingsSearch,
    component: lazyRouteComponent(() => import('~/pages/setting/integration-detail')),
});
const navigationSettingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_NAVIGATION_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/navigation')),
});

const markdownImportRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_IMPORT_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/import')),
});
const integrationRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: INTEGRATION_ROUTE,
    validateSearch: validateIntegrationSearch,
    component: lazyRouteComponent(() => import('~/pages/Integration')),
});

const mcpRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_MCP_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/mcp')),
    pendingComponent: () => (
        <RoutePendingView title="Loading MCP settings" description="Preparing MCP access controls." />
    ),
});

const searchSettingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_SEARCH_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/search')),
    pendingComponent: () => (
        <RoutePendingView title="Loading search settings" description="Preparing semantic search controls." />
    ),
});

const trashRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_TRASH_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/trash')),
    pendingComponent: () => (
        <RoutePendingView title="Loading trash" description="Preparing deleted notes for restore." />
    ),
    validateSearch: validatePaginationSearch,
});

const manageImageRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_MANAGE_IMAGE_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/manage-image')),
    pendingComponent: () => (
        <RoutePendingView title="Loading image manager" description="Preparing uploaded image metadata." />
    ),
    validateSearch: validatePaginationSearch,
});

const manageImageDetailRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_MANAGE_IMAGE_DETAIL_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/manage-image-detail')),
    pendingComponent: () => (
        <RoutePendingView title="Loading image detail" description="Preparing references for the selected image." />
    ),
    validateSearch: validatePaginationSearch,
});

const propertiesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_PROPERTIES_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/properties')),
    pendingComponent: () => (
        <RoutePendingView title="Loading properties" description="Preparing shared property definitions." />
    ),
    validateSearch: validatePaginationSearch,
});

const placeholderRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_PLACEHOLDER_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/placeholder')),
    pendingComponent: () => (
        <RoutePendingView title="Loading placeholders" description="Preparing template replacement rules." />
    ),
    validateSearch: validatePaginationSearch,
});

const workspacesRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_WORKSPACES_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/workspaces')),
});

const workspaceSettingsRoute = createRoute({
    getParentRoute: () => rootRoute,
    path: SETTINGS_WORKSPACE_ROUTE,
    component: lazyRouteComponent(() => import('~/pages/setting/workspace')),
});

const routeTree = rootRoute.addChildren([
    workspacesRoute,
    workspaceSettingsRoute,
    homeRoute,
    viewsRoute,
    calendarRoute,
    remindersRoute,
    graphRoute,
    searchRoute,
    tagRoute,
    noteRoute,
    tagNotesRoute,
    viewNotesRoute,
    settingsRoute,
    markdownImportRoute,
    navigationSettingsRoute,
    searchSettingsRoute,
    mcpRoute,
    integrationsSettingsRoute,
    integrationConnectRoute,
    integrationSettingsRoute,
    integrationRoute,
    trashRoute,
    manageImageRoute,
    manageImageDetailRoute,
    placeholderRoute,
    propertiesRoute,
]);

export const router = createRouter({
    routeTree,
    stringifySearch: (search) =>
        defaultStringifySearch({
            ...search,
            ...(typeof search.workspace === 'string' && /^[1-9]\d*$/.test(search.workspace)
                ? { workspace: Number(search.workspace) }
                : {}),
        }),
    defaultPreload: 'intent',
    scrollRestoration: true,
    defaultPendingComponent: () => <RoutePendingView title="Loading page" description="Preparing the next route." />,
});

declare module '@tanstack/react-router' {
    interface Register {
        router: typeof router;
    }
}
