import { useQuery } from '@tanstack/react-query';
import { fetchAllNotePropertyKeys, type NotePropertyKeySummary } from '~/apis/note.api';
import * as Icon from '~/components/icon';
import {
    Button,
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuPortal,
    DropdownMenuSeparator,
    DropdownMenuSub,
    DropdownMenuSubContent,
    DropdownMenuSubTrigger,
    DropdownMenuTrigger,
} from '~/components/ui';
import type { ViewPropertyFilter, ViewPropertyFilterOperator } from '~/models/view.model';
import { queryKeys } from '~/modules/query-key-factory';
import { workspaceScope } from '~/modules/workspace-scope';

interface FieldFilterMenuProps {
    workspaceId: string;
    filters: ViewPropertyFilter[];
    onChange: (filters: ViewPropertyFilter[]) => void;
}

const BOOLEAN_CHOICES = [
    { value: 'true', label: 'Yes' },
    { value: 'false', label: 'No' },
];

export const useWorkspaceFields = (workspaceId: string | null) => {
    const scope = workspaceId ? workspaceScope(workspaceId) : undefined;

    return useQuery({
        queryKey: queryKeys.notes.propertyKeysCatalog(scope),
        enabled: Boolean(scope),
        async queryFn() {
            const response = await fetchAllNotePropertyKeys(scope);
            if (response.type === 'error') throw new Error(response.errors[0].message);
            // Same key as the Views page, so cache the whole response there and pick the keys here.
            return response.notePropertyKeys;
        },
        select: (catalog) => catalog.keys,
    });
};

export default function FieldFilterMenu({ workspaceId, filters, onChange }: FieldFilterMenuProps) {
    const { data: fields = [], isPending, isError } = useWorkspaceFields(workspaceId);
    // The menu keeps one condition per field; choosing again replaces it.
    const setFilter = (field: NotePropertyKeySummary, operator: ViewPropertyFilterOperator, value: string | null) =>
        onChange([
            ...filters.filter((filter) => filter.key !== field.key),
            { key: field.key, name: field.name, valueType: field.valueType, operator, value },
        ]);

    return (
        <DropdownMenu>
            <DropdownMenuTrigger asChild>
                <Button variant="subtle" size="sm">
                    <Icon.Filter className="h-4 w-4 shrink-0" />
                    Fields
                </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="max-h-[360px] overflow-y-auto">
                {isPending ? (
                    <DropdownMenuLabel>Loading fields…</DropdownMenuLabel>
                ) : isError ? (
                    <DropdownMenuLabel>Could not load fields. Reopen this menu to retry.</DropdownMenuLabel>
                ) : fields.length === 0 ? (
                    <DropdownMenuLabel>This workspace has no fields yet.</DropdownMenuLabel>
                ) : (
                    fields.map((field) => {
                        const choices =
                            field.valueType === 'select'
                                ? field.options.map((option) => ({ value: option.value, label: option.label }))
                                : field.valueType === 'boolean'
                                  ? BOOLEAN_CHOICES
                                  : [];

                        return (
                            <DropdownMenuSub key={field.key}>
                                <DropdownMenuSubTrigger>{field.name}</DropdownMenuSubTrigger>
                                {/* Portaled so the scrolling parent menu cannot clip it. */}
                                <DropdownMenuPortal>
                                    <DropdownMenuSubContent className="z-[1100] max-h-[320px] overflow-y-auto">
                                        {choices.map((choice) => (
                                            <DropdownMenuItem
                                                key={choice.value}
                                                onSelect={() => setFilter(field, 'equals', choice.value)}
                                            >
                                                {choice.label}
                                            </DropdownMenuItem>
                                        ))}
                                        {choices.length > 0 && <DropdownMenuSeparator />}
                                        <DropdownMenuItem onSelect={() => setFilter(field, 'exists', null)}>
                                            Has a value
                                        </DropdownMenuItem>
                                        <DropdownMenuItem onSelect={() => setFilter(field, 'notExists', null)}>
                                            Is empty
                                        </DropdownMenuItem>
                                    </DropdownMenuSubContent>
                                </DropdownMenuPortal>
                            </DropdownMenuSub>
                        );
                    })
                )}
            </DropdownMenuContent>
        </DropdownMenu>
    );
}
