import type { IResolvers } from '@graphql-tools/utils';
import { GraphQLError } from 'graphql';
import { InvalidNotePropertyInputError } from '~/features/note/services/properties.js';
import type { Pagination } from '~/types/index.js';
import { getNoteList, type NoteListFilterInput } from './service.js';

export const noteListTypeDefs = `
    input NoteListFilterInput {
        workspaceId: ID
        query: String
        tagNames: [String!]
        mode: TagMatchMode
        propertyFilters: [ViewPropertyFilterInput!]
        pinned: Boolean
        updatedWithinDays: Int
        sortBy: ViewSortBy
        sortOrder: ViewSortOrder
        pinnedFirst: Boolean
    }
    extend type Query {
        noteList(filter: NoteListFilterInput, pagination: PaginationInput): Notes!
    }
`;

const withPropertyInputError = async <T>(run: () => Promise<T>) => {
    try {
        return await run();
    } catch (error) {
        if (error instanceof InvalidNotePropertyInputError) {
            throw new GraphQLError(error.message, { extensions: { code: 'INVALID_NOTE_PROPERTY_INPUT' } });
        }
        throw error;
    }
};

export const noteListResolvers: IResolvers = {
    Query: {
        noteList: (_, { filter, pagination }: { filter?: NoteListFilterInput; pagination?: Pagination }) =>
            withPropertyInputError(() =>
                getNoteList(
                    filter,
                    pagination ? { limit: Number(pagination.limit), offset: Number(pagination.offset) } : undefined,
                ),
            ),
    },
};
