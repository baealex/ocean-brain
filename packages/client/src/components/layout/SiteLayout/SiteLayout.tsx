import { useQuery } from '@tanstack/react-query';
import { useMatches } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { fetchNavigationSettings } from '~/apis/navigation-settings.api';
import DemoSidebarPromoSlot from '~/components/demo/DemoSidebarPromoSlot';
import { isCoreMenuVisible } from '~/modules/navigation-preferences';
import { queryKeys } from '~/modules/query-key-factory';
import { INTEGRATION_ROUTE } from '~/modules/url';
import { useWorkspace } from '~/store/workspace';

import LayoutShell from './LayoutShell';
import MobileCaptureButton from './MobileCaptureButton';
import SidebarHeroBanner from './SidebarHeroBanner';
import SidebarPinnedNotes from './SidebarPinnedNotes';
import SidebarPrimaryActions from './SidebarPrimaryActions';
import SidebarSearch from './SidebarSearch';
import SidebarWorkspaces from './SidebarWorkspaces';
import TopNavigation from './TopNavigation';

interface SiteLayoutProps {
    children?: ReactNode;
}

const SiteLayout = ({ children }: SiteLayoutProps) => {
    const isAppRoute = useMatches({
        select: (matches) => matches.some((match) => match.routeId === INTEGRATION_ROUTE),
    });
    const { multiple } = useWorkspace();
    const { data: navigationSettings } = useQuery({
        queryKey: queryKeys.navigation.settings(),
        queryFn: fetchNavigationSettings,
    });
    const isSearchInNavigation = isCoreMenuVisible('core:search', navigationSettings?.preferences);

    return (
        <LayoutShell
            contentMode={isAppRoute ? 'app' : 'page'}
            sidebar={
                <>
                    <SidebarHeroBanner />
                    <SidebarPrimaryActions />
                    {!isSearchInNavigation && <SidebarSearch />}
                    {multiple ? <SidebarWorkspaces /> : <SidebarPinnedNotes />}
                    <DemoSidebarPromoSlot />
                </>
            }
            topNavigation={<TopNavigation />}
            mobileAction={<MobileCaptureButton />}
        >
            {children}
        </LayoutShell>
    );
};

export default SiteLayout;
