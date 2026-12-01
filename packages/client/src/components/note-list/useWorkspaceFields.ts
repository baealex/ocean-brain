import { useQuery } from '@tanstack/react-query';
import { fetchAllNotePropertyKeys } from '~/apis/note.api';
import { queryKeys } from '~/modules/query-key-factory';
import { workspaceScope } from '~/modules/workspace-scope';

export const useWorkspaceFields = (workspaceId: string | null) => {
    const scope = workspaceId ? workspaceScope(workspaceId) : undefined;

    return useQuery({
        queryKey: queryKeys.notes.propertyKeysCatalog(scope),
        enabled: Boolean(scope),
        async queryFn() {
            const response = await fetchAllNotePropertyKeys(scope);
            if (response.type === 'error') throw new Error(response.errors[0].message);
            return response.notePropertyKeys;
        },
        select: (catalog) => catalog.keys,
    });
};
