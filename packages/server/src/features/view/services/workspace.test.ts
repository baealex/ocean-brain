import assert from 'node:assert/strict';
import test from 'node:test';

import {
    buildPropertyFilterWhere,
    buildViewBoardColumnWhere,
    buildViewCalendarWhere,
    buildViewWhere,
    clampViewLimit,
    getNotesByPropertiesWithDb,
    hydratePropertyFilters,
    normalizeViewCalendarDateRange,
    normalizeViewDisplayOptions,
    normalizeViewGroupTitle,
    normalizeViewInput,
    normalizeViewNotesPagination,
    normalizeViewNotesQueryInput,
    normalizeViewPropertyFilters,
    normalizeViewTagFilterNames,
    pickNextActiveViewGroupId,
    type ViewPropertyFilterRecord,
    type ViewRecord,
} from './workspace.js';

test('normalizeViewTagFilterNames trims values and canonicalizes plain or @-prefixed tags', () => {
    assert.deepEqual(normalizeViewTagFilterNames([' project ', '@doing', '@todo', '', '@todo']), [
        '@project',
        '@doing',
        '@todo',
    ]);
});

test('normalizeViewTagFilterNames rejects hash-prefixed tags', () => {
    assert.throws(() => normalizeViewTagFilterNames(['#doing']), /use @, not #/);
});

test('normalizeViewInput derives a default title and clamps invalid limits', () => {
    const view = normalizeViewInput({
        title: '   ',
        tagNames: ['project', '@review'],
        mode: 'or',
        limit: 999,
    });

    assert.equal(view.title, '@project + @review');
    assert.deepEqual(view.tagNames, ['@project', '@review']);
    assert.equal(view.mode, 'or');
    assert.equal(view.limit, 20);
});

test('normalizeViewInput allows all-note views without filters', () => {
    const view = normalizeViewInput({
        title: '',
        tagNames: ['   ', ''],
    });

    assert.equal(view.title, 'All notes');
    assert.deepEqual(view.tagNames, []);
    assert.deepEqual(view.propertyFilters, []);
});

test('normalizeViewInput preserves table display views', () => {
    assert.equal(
        normalizeViewInput({
            title: 'Project tasks',
            displayType: 'table',
            displayOptions: {
                tableColumns: ['title', 'properties', 'updatedAt'],
                boardGroupByPropertyKey: null,
                calendarDateField: 'createdAt',
                calendarDatePropertyKey: null,
            },
            tagNames: [],
        }).displayType,
        'table',
    );
});

test('normalizeViewInput preserves a select property as the board axis', () => {
    const view = normalizeViewInput({
        title: 'Project board',
        displayType: 'board',
        displayOptions: {
            boardGroupByPropertyKey: ' Status ',
        },
    });

    assert.equal(view.displayType, 'board');
    assert.equal(view.displayOptions.boardGroupByPropertyKey, 'status');
});

test('normalizeViewInput preserves the calendar date field', () => {
    const view = normalizeViewInput({
        title: 'Recently edited',
        displayType: 'calendar',
        displayOptions: { calendarDateField: 'updatedAt' },
    });

    assert.equal(view.displayType, 'calendar');
    assert.equal(view.displayOptions.calendarDateField, 'updatedAt');
});

test('normalizeViewInput preserves a normalized date property as the calendar axis', () => {
    const view = normalizeViewInput({
        title: 'Due dates',
        displayType: 'calendar',
        displayOptions: {
            calendarDateField: 'property',
            calendarDatePropertyKey: ' Due-Date ',
        },
    });

    assert.equal(view.displayOptions.calendarDateField, 'property');
    assert.equal(view.displayOptions.calendarDatePropertyKey, 'due-date');
    assert.throws(
        () =>
            normalizeViewInput({
                displayType: 'calendar',
                displayOptions: { calendarDateField: 'property' },
            }),
        /require a date property/,
    );
});

test('normalizeViewInput preserves filters on the board grouping property', () => {
    const view = normalizeViewInput({
        displayType: 'board',
        displayOptions: { boardGroupByPropertyKey: 'status' },
        propertyFilters: [{ key: 'status', valueType: 'select', operator: 'notEquals', value: 'done' }],
    });

    assert.equal(view.displayOptions.boardGroupByPropertyKey, 'status');
    assert.equal(view.propertyFilters[0].operator, 'notEquals');
    assert.equal(view.propertyFilters[0].value, 'done');
});

test('normalizeViewDisplayOptions keeps table title visible and normalizes property columns', () => {
    assert.deepEqual(
        normalizeViewDisplayOptions({
            tableColumns: ['tags', 'tags', 'updatedAt'],
            tablePropertyKeys: [' Status ', 'status', 'priority'],
        }),
        {
            tableColumns: ['title', 'tags', 'updatedAt'],
            tablePropertyKeys: ['status', 'priority'],
            boardGroupByPropertyKey: null,
            calendarDateField: 'createdAt',
            calendarDatePropertyKey: null,
        },
    );
});

test('normalizeViewCalendarDateRange accepts one month and rejects invalid or oversized ranges', () => {
    assert.deepEqual(
        normalizeViewCalendarDateRange({
            start: '2026-08-01T00:00:00.000Z',
            end: '2026-09-01T00:00:00.000Z',
        }),
        {
            start: new Date('2026-08-01T00:00:00.000Z'),
            end: new Date('2026-09-01T00:00:00.000Z'),
        },
    );
    assert.throws(
        () => normalizeViewCalendarDateRange({ start: 'invalid', end: '2026-09-01T00:00:00.000Z' }),
        /no more than 32 days/,
    );
    assert.throws(
        () =>
            normalizeViewCalendarDateRange({
                start: '2026-01-01T00:00:00.000Z',
                end: '2026-03-01T00:00:00.000Z',
            }),
        /no more than 32 days/,
    );
});

test('normalizeViewPropertyFilters validates typed filter values', () => {
    assert.deepEqual(
        normalizeViewPropertyFilters([{ key: ' State ', valueType: 'select', operator: 'equals', value: 'todo' }]),
        [
            {
                key: 'state',
                name: 'state',
                valueType: 'select',
                operator: 'equals',
                value: 'todo',
            },
        ],
    );

    assert.throws(() =>
        normalizeViewPropertyFilters([{ key: 'due', valueType: 'date', operator: 'equals', value: '2026-99-99' }]),
    );

    assert.deepEqual(
        normalizeViewPropertyFilters([
            { key: 'source', valueType: 'url', operator: 'equals', value: 'https://example.com/docs' },
        ]),
        [
            {
                key: 'source',
                name: 'source',
                valueType: 'url',
                operator: 'equals',
                value: 'https://example.com/docs',
            },
        ],
    );

    assert.throws(() =>
        normalizeViewPropertyFilters([{ key: 'source', valueType: 'url', operator: 'equals', value: 'not-a-url' }]),
    );

    assert.deepEqual(
        normalizeViewPropertyFilters([{ key: 'source', valueType: 'url', operator: 'contains', value: 'example.com' }]),
        [
            {
                key: 'source',
                name: 'source',
                valueType: 'url',
                operator: 'contains',
                value: 'example.com',
            },
        ],
    );

    assert.throws(() =>
        normalizeViewPropertyFilters([{ key: 'priority', valueType: 'number', operator: 'contains', value: '1' }]),
    );
});

test('normalizeViewNotesQueryInput normalizes property query filters without view-only fields', () => {
    assert.deepEqual(
        normalizeViewNotesQueryInput({
            tagNames: ['project', '@doing'],
            mode: 'or',
            propertyFilters: [{ key: ' State ', valueType: 'select', operator: 'equals', value: 'doing' }],
            sortBy: 'title',
            sortOrder: 'asc',
        }),
        {
            tagNames: ['@project', '@doing'],
            mode: 'or',
            propertyFilters: [
                {
                    key: 'state',
                    name: 'state',
                    valueType: 'select',
                    operator: 'equals',
                    value: 'doing',
                },
            ],
            sortBy: 'title',
            sortOrder: 'asc',
        },
    );
});

test('normalizeViewNotesPagination clamps property query pagination', () => {
    assert.deepEqual(normalizeViewNotesPagination({ limit: 999, offset: -5 }), { limit: 50, offset: 0 });
    assert.deepEqual(normalizeViewNotesPagination({ limit: 0, offset: 7 }), { limit: 1, offset: 7 });
    assert.deepEqual(normalizeViewNotesPagination({ limit: Number.NaN, offset: Number.NaN }), { limit: 20, offset: 0 });
});

test('buildPropertyFilterWhere maps property filters to note relation filters', () => {
    assert.deepEqual(
        buildPropertyFilterWhere({
            key: 'state',
            name: 'State',
            valueType: 'select',
            operator: 'equals',
            value: 'Todo',
        }),
        {
            properties: {
                some: {
                    definition: {
                        is: {
                            key: 'state',
                        },
                    },
                    option: {
                        is: {
                            value: 'todo',
                        },
                    },
                },
            },
        },
    );
});

test('buildPropertyFilterWhere maps existence operators', () => {
    const baseFilter: ViewPropertyFilterRecord = {
        key: 'state',
        name: 'State',
        valueType: 'select',
        operator: 'exists',
        value: null,
    };

    assert.deepEqual(buildPropertyFilterWhere(baseFilter), {
        properties: {
            some: {
                definition: {
                    is: {
                        key: 'state',
                    },
                },
            },
        },
    });

    assert.deepEqual(buildPropertyFilterWhere({ ...baseFilter, operator: 'notExists' }), {
        properties: {
            none: {
                definition: {
                    is: {
                        key: 'state',
                    },
                },
            },
        },
    });
});

test('buildPropertyFilterWhere maps number and date range operators', () => {
    assert.deepEqual(
        buildPropertyFilterWhere({
            key: 'priority',
            name: 'Priority',
            valueType: 'number',
            operator: 'before',
            value: '3',
        }),
        {
            properties: {
                some: {
                    definition: {
                        is: {
                            key: 'priority',
                        },
                    },
                    numberValue: {
                        lt: 3,
                    },
                },
            },
        },
    );

    assert.deepEqual(
        buildPropertyFilterWhere({
            key: 'due',
            name: 'Due',
            valueType: 'date',
            operator: 'after',
            value: '2026-05-31',
        }),
        {
            properties: {
                some: {
                    definition: {
                        is: {
                            key: 'due',
                        },
                    },
                    dateValue: {
                        gt: new Date('2026-05-31T00:00:00.000Z'),
                    },
                },
            },
        },
    );
});

test('buildPropertyFilterWhere maps URL filters through normalized text storage', () => {
    assert.deepEqual(
        buildPropertyFilterWhere({
            key: 'source',
            name: 'Source',
            valueType: 'url',
            operator: 'equals',
            value: 'https://example.com/docs',
        }),
        {
            properties: {
                some: {
                    definition: {
                        is: {
                            key: 'source',
                        },
                    },
                    textValueNormalized: 'https://example.com/docs',
                },
            },
        },
    );
});

test('buildPropertyFilterWhere maps negative and contains operators while requiring the property to exist', () => {
    assert.deepEqual(
        buildPropertyFilterWhere({
            key: 'state',
            name: 'State',
            valueType: 'select',
            operator: 'notEquals',
            value: 'Done',
        }),
        {
            properties: {
                some: {
                    definition: {
                        is: {
                            key: 'state',
                        },
                    },
                    option: {
                        is: {
                            value: {
                                not: 'done',
                            },
                        },
                    },
                },
            },
        },
    );

    assert.deepEqual(
        buildPropertyFilterWhere({
            key: 'summary',
            name: 'Summary',
            valueType: 'text',
            operator: 'contains',
            value: 'Brain',
        }),
        {
            properties: {
                some: {
                    definition: {
                        is: {
                            key: 'summary',
                        },
                    },
                    textValueNormalized: {
                        contains: 'brain',
                    },
                },
            },
        },
    );

    assert.deepEqual(
        buildPropertyFilterWhere({
            key: 'summary',
            name: 'Summary',
            valueType: 'text',
            operator: 'notContains',
            value: 'Brain',
        }),
        {
            properties: {
                some: {
                    definition: {
                        is: {
                            key: 'summary',
                        },
                    },
                    textValueNormalized: {
                        not: {
                            contains: 'brain',
                        },
                    },
                },
            },
        },
    );
});

test('getNotesByProperties builds negative filters that require property existence', async () => {
    let capturedWhere = {};

    const db = {
        propertyDefinition: {
            findMany: async () => [
                {
                    key: 'state',
                    name: 'State',
                    valueType: 'select' as const,
                    options: [{ value: 'done' }, { value: 'doing' }],
                },
                {
                    key: 'summary',
                    name: 'Summary',
                    valueType: 'text' as const,
                    options: [],
                },
            ],
        },
        note: {
            count: async ({ where }: { where: unknown }) => {
                capturedWhere = where as object;
                return 1;
            },
            findMany: async () => [
                {
                    id: 2,
                    title: 'Doing',
                    content: '',
                    searchableText: '',
                    searchableTextVersion: 0,
                    createdAt: new Date('2026-06-03T00:00:00.000Z'),
                    updatedAt: new Date('2026-06-03T00:00:00.000Z'),
                    pinned: false,
                    order: 0,
                    layout: 'wide' as const,
                },
            ],
        },
    } as never;

    const result = await getNotesByPropertiesWithDb(
        db,
        {
            propertyFilters: [
                {
                    key: 'state',
                    valueType: 'select',
                    operator: 'notEquals',
                    value: 'done',
                },
                {
                    key: 'summary',
                    valueType: 'text',
                    operator: 'notContains',
                    value: 'brain',
                },
            ],
            sortBy: 'title',
            sortOrder: 'asc',
        },
        { limit: 20, offset: 0 },
    );

    assert.equal(result.totalCount, 1);
    assert.deepEqual(capturedWhere, {
        AND: [
            {
                properties: {
                    some: {
                        definition: {
                            is: {
                                key: 'state',
                            },
                        },
                        option: {
                            is: {
                                value: {
                                    not: 'done',
                                },
                            },
                        },
                    },
                },
            },
            {
                properties: {
                    some: {
                        definition: {
                            is: {
                                key: 'summary',
                            },
                        },
                        textValueNormalized: {
                            not: {
                                contains: 'brain',
                            },
                        },
                    },
                },
            },
        ],
    });
});

test('hydratePropertyFilters validates property definitions and select options', async () => {
    const db = {
        propertyDefinition: {
            findMany: async () => [
                {
                    key: 'state',
                    name: 'State',
                    valueType: 'select',
                    options: [{ value: 'doing' }],
                },
                {
                    key: 'priority',
                    name: 'Priority',
                    valueType: 'number',
                    options: [],
                },
            ],
        },
    } as never;

    assert.deepEqual(
        await hydratePropertyFilters(
            db,
            [
                {
                    key: 'state',
                    name: 'state',
                    valueType: 'select',
                    operator: 'equals',
                    value: 'Doing',
                },
            ],
            { validateSelectOptions: true },
        ),
        [
            {
                key: 'state',
                name: 'State',
                valueType: 'select',
                operator: 'equals',
                value: 'Doing',
            },
        ],
    );

    await assert.rejects(
        () =>
            hydratePropertyFilters(
                db,
                [
                    {
                        key: 'state',
                        name: 'state',
                        valueType: 'select',
                        operator: 'equals',
                        value: 'blocked',
                    },
                ],
                { validateSelectOptions: true },
            ),
        /Property state option blocked is not defined/,
    );

    await assert.rejects(
        () =>
            hydratePropertyFilters(
                db,
                [
                    {
                        key: 'missing',
                        name: 'missing',
                        valueType: 'text',
                        operator: 'notExists',
                        value: null,
                    },
                ],
                { validateSelectOptions: true },
            ),
        /Property missing is not defined/,
    );

    await assert.rejects(
        () =>
            hydratePropertyFilters(
                db,
                [
                    {
                        key: 'priority',
                        name: 'priority',
                        valueType: 'text',
                        operator: 'equals',
                        value: '1',
                    },
                ],
                { validateSelectOptions: true },
            ),
        /Property priority uses number values/,
    );
});

const createViewRecord = (patch: Partial<ViewRecord> = {}): ViewRecord => ({
    workspaceId: '1',
    id: '1',
    groupId: '1',
    title: 'Doing',
    displayType: 'list',
    displayOptions: {
        tableColumns: ['title', 'tags', 'properties', 'createdAt', 'updatedAt'],
        tablePropertyKeys: [],
        boardGroupByPropertyKey: null,
        calendarDateField: 'createdAt',
        calendarDatePropertyKey: null,
    },
    tagNames: [],
    mode: 'and',
    propertyFilters: [],
    allWorkspaces: false,
    query: '',
    pinned: false,
    updatedWithinDays: null,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
    limit: 5,
    order: 0,
    ...patch,
});

test('buildViewWhere restricts all-note views to their workspace', () => {
    assert.deepEqual(buildViewWhere(createViewRecord()), { workspaceId: 1 });
});

test('buildViewWhere combines tag and property filters with AND', () => {
    assert.deepEqual(
        buildViewWhere(
            createViewRecord({
                tagNames: ['@ocean', '@ai'],
                mode: 'or',
                propertyFilters: [
                    {
                        key: 'state',
                        name: 'State',
                        valueType: 'select',
                        operator: 'equals',
                        value: 'doing',
                    },
                ],
            }),
        ),
        {
            workspaceId: 1,
            AND: [
                {
                    tags: {
                        some: {
                            name: {
                                in: ['@ocean', '@ai'],
                            },
                        },
                    },
                },
                {
                    properties: {
                        some: {
                            definition: {
                                is: {
                                    key: 'state',
                                },
                            },
                            option: {
                                is: {
                                    value: 'doing',
                                },
                            },
                        },
                    },
                },
            ],
        },
    );
});

test('buildViewCalendarWhere combines view filters with the configured date field', () => {
    const view = createViewRecord({
        displayType: 'calendar',
        displayOptions: {
            ...createViewRecord().displayOptions,
            calendarDateField: 'updatedAt',
        },
        tagNames: ['@ocean'],
    });
    const dateRange = {
        start: new Date('2026-08-01T00:00:00.000Z'),
        end: new Date('2026-09-01T00:00:00.000Z'),
    };

    assert.deepEqual(buildViewCalendarWhere(view, dateRange), {
        AND: [
            buildViewWhere(view),
            {
                updatedAt: {
                    gte: dateRange.start,
                    lt: dateRange.end,
                },
            },
        ],
    });
});

test('buildViewCalendarWhere selects an indexed date property inside the view scope', () => {
    const view = createViewRecord({
        displayType: 'calendar',
        displayOptions: {
            ...createViewRecord().displayOptions,
            calendarDateField: 'property',
            calendarDatePropertyKey: 'due-date',
        },
        tagNames: ['@ocean'],
    });
    const dateRange = {
        start: new Date('2026-08-01T00:00:00.000Z'),
        end: new Date('2026-09-01T00:00:00.000Z'),
    };

    assert.deepEqual(buildViewCalendarWhere(view, dateRange, 17), {
        AND: [
            buildViewWhere(view),
            {
                properties: {
                    some: {
                        propertyDefinitionId: 17,
                        dateValue: {
                            gte: dateRange.start,
                            lt: dateRange.end,
                        },
                    },
                },
            },
        ],
    });
});

test('buildViewBoardColumnWhere keeps the view scope while selecting one indexed option', () => {
    const view = createViewRecord({ tagNames: ['@ocean'] });

    assert.deepEqual(buildViewBoardColumnWhere(view, 7, 11), {
        AND: [
            buildViewWhere(view),
            {
                properties: {
                    some: { propertyDefinitionId: 7, optionId: 11 },
                },
            },
        ],
    });
});

test('buildViewBoardColumnWhere treats missing group values as unassigned', () => {
    assert.deepEqual(buildViewBoardColumnWhere(createViewRecord(), 7, null), {
        AND: [{ workspaceId: 1 }, { properties: { none: { propertyDefinitionId: 7 } } }],
    });
});

test('normalizeViewGroupTitle falls back to an untitled label', () => {
    assert.equal(normalizeViewGroupTitle('   '), 'Untitled View');
    assert.equal(normalizeViewGroupTitle(' Agent '), 'Agent');
});

test('clampViewLimit keeps values inside the allowed range', () => {
    assert.equal(clampViewLimit(undefined), 5);
    assert.equal(clampViewLimit(0), 1);
    assert.equal(clampViewLimit(8), 8);
    assert.equal(clampViewLimit(99), 20);
});

test('pickNextActiveViewGroupId falls back to the first remaining group after deletion', () => {
    assert.equal(pickNextActiveViewGroupId([3, 7, 9], 7, 7), 3);
    assert.equal(pickNextActiveViewGroupId([3, 7, 9], 7, 3), 3);
    assert.equal(pickNextActiveViewGroupId([7], 7, 7), null);
});
