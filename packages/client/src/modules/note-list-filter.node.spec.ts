import { describe, expect, it } from 'vitest';
import type { NoteListFilter } from '~/models/note-list.model';
import {
    describeFieldFilter,
    hasNoteListConditions,
    toNoteListFilter,
    toNoteListRouteState,
    validateNoteListRouteFilter,
} from './note-list-filter';

const base: NoteListFilter = {
    workspaceId: null,
    query: '',
    tagNames: [],
    mode: 'and',
    propertyFilters: [],
    pinned: false,
    updatedWithinDays: null,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    pinnedFirst: false,
};
const statusFilter = {
    key: 'status',
    name: 'Status',
    valueType: 'select',
    operator: 'equals',
    value: 'doing',
} as const;

describe('note list filter', () => {
    it('keeps only valid filter values from the page address', () => {
        expect(
            validateNoteListRouteFilter({
                q: '  blex  ',
                tags: ['@dev', '@dev', ' ', 3],
                tagMode: 'or',
                pinned: 'true',
                updated: '30',
                fields: [statusFilter, { key: 'broken', valueType: 'nope', operator: 'equals' }],
            }),
        ).toEqual({ q: 'blex', tags: ['@dev'], pinned: true, updated: 30, fields: [statusFilter] });
        expect(validateNoteListRouteFilter({ updated: 12, tags: 'x' })).toEqual({});
    });

    it('drops field filters while no single workspace is selected', () => {
        const state = { sortBy: 'updatedAt', sortOrder: 'desc', pinnedFirst: false, fields: [statusFilter] } as const;

        expect(toNoteListFilter(state).propertyFilters).toEqual([]);
        expect(toNoteListFilter({ ...state, workspace: '3' }).propertyFilters).toEqual([statusFilter]);
    });

    it('restores the same filter from the address it produced', () => {
        const filter: NoteListFilter = {
            ...base,
            workspaceId: '3',
            query: 'plan',
            tagNames: ['@a', '@b'],
            mode: 'or',
            propertyFilters: [statusFilter],
            pinned: true,
            updatedWithinDays: 7,
            sortBy: 'title',
            sortOrder: 'asc',
            pinnedFirst: true,
        };

        expect(toNoteListFilter(toNoteListRouteState(filter))).toEqual(filter);
    });

    it.each([
        ['date', 'before', '2026-01-01', 'Field: before 2026-01-01'],
        ['date', 'after', '2026-01-01', 'Field: after 2026-01-01'],
        ['number', 'before', '5', 'Field: < 5'],
        ['number', 'after', '5', 'Field: > 5'],
    ] as const)('describes the %s %s comparison', (valueType, operator, value, label) => {
        expect(describeFieldFilter({ key: 'field', name: 'Field', valueType, operator, value })).toBe(label);
    });

    it('counts sorting and the workspace as scope, not as conditions', () => {
        expect(hasNoteListConditions({ ...base, workspaceId: '3', sortBy: 'title' })).toBe(false);
        expect(hasNoteListConditions({ ...base, updatedWithinDays: 7 })).toBe(true);
    });
});
