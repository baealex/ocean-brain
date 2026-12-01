import type { WorkspaceScope } from '~/models/workspace.model';
import { ALL_LISTED_WORKSPACES, workspaceScope } from '~/modules/workspace-scope';
import { useWorkspace } from '~/store/workspace';

export const useWorkspaceScope = (): WorkspaceScope => {
    const { workspaceId, isAll } = useWorkspace();

    return isAll ? ALL_LISTED_WORKSPACES : workspaceScope(workspaceId);
};
