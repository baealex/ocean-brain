import { getRoutePreloadTarget } from './modules/route-preload';

const preloadTarget = getRoutePreloadTarget(window.location.pathname);

if (preloadTarget === 'note') {
    void import('./pages/Note').catch(() => undefined);
} else if (preloadTarget === 'graph') {
    void import('./pages/Graph').catch(() => undefined);
}
