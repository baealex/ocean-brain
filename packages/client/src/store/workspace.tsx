import { useQuery } from '@tanstack/react-query';
import { useMatches } from '@tanstack/react-router';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from 'react';
import { fetchWorkspaces } from '~/apis/workspace.api';
import type { Workspace } from '~/models/workspace.model';
import { queryKeys } from '~/modules/query-key-factory';
import { NOTE_ROUTE, SETTINGS_ROUTE } from '~/modules/url';
import { DEFAULT_WORKSPACE_ID, validateWorkspaceId } from '~/modules/workspace-scope';

const STORAGE_KEY = 'ocean-brain:active-workspace';
const ALL_SCOPE_STORAGE_KEY = 'ocean-brain:all-workspaces';
interface WorkspaceContextValue {
    workspaceId: string;
    workspaces: Workspace[];
    activeWorkspace?: Workspace;
    multiple: boolean;
    isAll: boolean;
    isScopedPage: boolean;
    scopeSearch: { workspace?: string };
    ready: boolean;
    error: Error | null;
    followNoteWorkspace: (workspaceId: string) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
    workspaceId: DEFAULT_WORKSPACE_ID,
    workspaces: [],
    multiple: false,
    isAll: false,
    isScopedPage: false,
    scopeSearch: {},
    ready: false,
    error: null,
    followNoteWorkspace: () => undefined,
});

const readLastWorkspace = () => {
    try {
        return window.sessionStorage.getItem(STORAGE_KEY) ?? DEFAULT_WORKSPACE_ID;
    } catch {
        return DEFAULT_WORKSPACE_ID;
    }
};

const readLastAllScope = () => {
    try {
        return window.sessionStorage.getItem(ALL_SCOPE_STORAGE_KEY) !== 'false';
    } catch {
        return true;
    }
};

export const WorkspaceProvider = ({ children }: { children: ReactNode }) => {
    const { search, isSettings, isNote } = useMatches({
        select: (matches) => ({
            search: matches.at(-1)?.search ?? {},
            isSettings: matches.some(
                (match) => match.pathname === SETTINGS_ROUTE || match.pathname.startsWith(`${SETTINGS_ROUTE}/`),
            ),
            isNote: matches.some((match) => match.routeId === NOTE_ROUTE),
        }),
    });
    const [rememberedId, setRememberedId] = useState(readLastWorkspace);
    const [rememberedAll, setRememberedAll] = useState(readLastAllScope);
    const [noteWorkspaceId, setNoteWorkspaceId] = useState<string>();
    const explicitId =
        'workspace' in search && search.workspace !== undefined ? validateWorkspaceId(search.workspace) : undefined;
    const workspaceId = (isNote ? noteWorkspaceId : undefined) ?? explicitId ?? rememberedId;
    const isScopedPage = !isNote && !isSettings;
    const query = useQuery({
        queryKey: queryKeys.workspaces.list(),
        queryFn: async () => {
            const response = await fetchWorkspaces();
            if (response.type === 'error') throw new Error(response.errors[0].message);
            return response.workspaces;
        },
    });
    const followNoteWorkspace = useCallback((id: string) => setNoteWorkspaceId(id), []);
    useEffect(() => {
        if (!isNote) setNoteWorkspaceId(undefined);
    }, [isNote]);
    useEffect(() => {
        setRememberedId(workspaceId);
        try {
            window.sessionStorage.setItem(STORAGE_KEY, workspaceId);
        } catch {
            return;
        }
    }, [workspaceId]);
    const workspaces = query.data ?? [];
    const multiple = workspaces.length > 1;
    const isAll = multiple && isScopedPage && explicitId === undefined;
    const carriesAll = isScopedPage ? isAll : rememberedAll;
    useEffect(() => {
        if (!isScopedPage || query.isPending) return;
        setRememberedAll(isAll);
        try {
            window.sessionStorage.setItem(ALL_SCOPE_STORAGE_KEY, String(isAll));
        } catch {
            return;
        }
    }, [isAll, isScopedPage, query.isPending]);
    return (
        <WorkspaceContext.Provider
            value={{
                workspaceId,
                workspaces,
                activeWorkspace: workspaces.find((workspace) => workspace.id === workspaceId),
                multiple,
                isAll,
                isScopedPage,
                scopeSearch: multiple && !carriesAll ? { workspace: workspaceId } : {},
                ready: !query.isPending,
                error: query.error,
                followNoteWorkspace,
            }}
        >
            {children}
        </WorkspaceContext.Provider>
    );
};

export const useWorkspace = () => useContext(WorkspaceContext);
