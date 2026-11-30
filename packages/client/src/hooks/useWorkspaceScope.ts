import type { WorkspaceScope } from '~/models/workspace.model';
import { ALL_LISTED_WORKSPACES, workspaceScope } from '~/modules/workspace-scope';
import { useWorkspace } from '~/store/workspace';

/** The scope every list on the current page reads: all workspaces, or the selected one. */
export const useWorkspaceScope = (): WorkspaceScope => {
    const { workspaceId, isAll } = useWorkspace();

    return isAll ? ALL_LISTED_WORKSPACES : workspaceScope(workspaceId);
};
