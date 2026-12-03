import type { NoteProperty } from '~/models/note.model';
import { analyzeImport } from './markdown-import';
import { parseFrontmatter } from './markdown-import/metadata';
import { createMarkdownExport, createMarkdownFrontmatter } from './note-export';

const metadata = { id: '1', title: 'Project notes' };
const property = (
    key: string,
    name: string,
    valueType: NoteProperty['valueType'],
    value: string,
    option?: NoteProperty['option'],
): NoteProperty => ({ key, name, valueType, value, option, createdAt: '', updatedAt: '' });

const properties = [
    property('summary', 'Summary', 'text', 'Project is on track'),
    property('website', 'Project website', 'url', 'https://example.com/project'),
    property('score', 'Score', 'number', '-3.5'),
    property('deadline', 'Deadline', 'date', '2026-12-03'),
    property('reviewed', 'Reviewed', 'boolean', 'false'),
    property('status', 'Status', 'select', 'in-review', {
        id: '1',
        label: 'In review',
        value: 'in-review',
        order: 0,
    }),
];

it('writes each property type in display order after note metadata and before the source', () => {
    const frontmatter = createMarkdownFrontmatter({ ...metadata, workspaceName: 'Projects', properties });

    expect(frontmatter.split('\n')).toEqual([
        '---',
        'title: "Project notes"',
        'note_id: "1"',
        'workspace_name: "Projects"',
        'Summary: "Project is on track"',
        'Project website: "https://example.com/project"',
        'Score: -3.5',
        'Deadline: 2026-12-03',
        'Reviewed: false',
        'Status: "In review"',
        'source: ocean-brain',
        '---',
    ]);
});

it('omits empty properties and keeps zero and both boolean values', () => {
    const frontmatter = createMarkdownFrontmatter({
        ...metadata,
        properties: [
            ...properties.map((field) => ({ ...field, value: '', option: null })),
            property('blank', 'Blank text', 'text', ' \n '),
            property('count', 'Count', 'number', '0'),
            property('active', 'Active', 'boolean', 'true'),
            property('done', 'Done', 'boolean', 'false'),
        ],
    });

    expect(parseFrontmatter(frontmatter).properties).toEqual({
        title: metadata.title,
        note_id: metadata.id,
        Count: '0',
        Active: 'true',
        Done: 'false',
        source: 'ocean-brain',
    });
});

it('uses the unique key for each name the importer treats specially', () => {
    const reserved = [
        'title',
        'tags',
        'aliases',
        'created',
        'created_at',
        'date',
        'updated',
        'updated_at',
        'note_id',
        'workspace_id',
        'workspace_name',
        'source',
        'publish',
        'permalink',
        'cssclasses',
        'cssclass',
        'mobile',
        'excalidraw-plugin',
    ];
    const markdown = createMarkdownExport(
        'Body',
        { ...metadata, properties: reserved.map((name) => property(`field-${name}`, name, 'text', 'Kept')) },
        true,
    );

    const plan = analyzeImport([{ path: 'Project.md', text: markdown }]);

    expect(plan.properties.map(({ name, values, defaultOff }) => ({ name, values, defaultOff }))).toEqual(
        reserved.map((name) => ({ name: `field-${name}`, values: ['Kept'], defaultOff: false })),
    );
    expect(plan.notes[0]).toMatchObject({ title: metadata.title, tags: [] });
    expect(plan.notes[0].markdown.trim()).toBe('Body');
});

it('uses both unique keys for duplicate names and follows case-sensitive import matching', () => {
    const frontmatter = createMarkdownFrontmatter({
        ...metadata,
        properties: [
            property('first-stage', 'Stage', 'text', 'Design'),
            property('second-stage', 'Stage', 'text', 'Testing'),
            property('lowercase-stage', 'stage', 'text', 'Build'),
            property('display-title', 'Title', 'text', 'Public title'),
        ],
    });

    expect(parseFrontmatter(frontmatter).properties).toMatchObject({
        'first-stage': 'Design',
        'second-stage': 'Testing',
        stage: 'Build',
        Title: 'Public title',
    });
    expect(parseFrontmatter(frontmatter).properties).not.toHaveProperty('Stage');
});

it.each([
    ['Includes: a colon', '"Includes: a colon"'],
    ['He said "hello"', '"He said \\"hello\\""'],
    ['# starts with a hash', '"# starts with a hash"'],
    ['First line\n---\nSecond line', '"First line\\n---\\nSecond line"'],
])('quotes and reimports the text %j', (value, quoted) => {
    const frontmatter = createMarkdownFrontmatter({
        ...metadata,
        properties: [property('record', 'Owner: editor', 'text', value)],
    });

    expect(frontmatter).toContain(`"Owner\\u003a editor": ${quoted}`);
    expect(parseFrontmatter(frontmatter).properties['Owner: editor']).toBe(value);
});

it.each([
    ['Status', 'Status'],
    ['진행 상태', '진행 상태'],
    ['2024 goals', '2024 goals'],
    ['2024', '"2024"'],
    ['true', '"true"'],
    ['#topic', '"#topic"'],
    ['Owner: editor', '"Owner\\u003a editor"'],
    ['Trailing ', '"Trailing "'],
])('writes the key %j plainly only when YAML reads it back as the same text', (name, key) => {
    const frontmatter = createMarkdownFrontmatter({
        ...metadata,
        properties: [property('record', name, 'text', 'Kept')],
    });

    expect(frontmatter.split('\n')).toContain(`${key}: "Kept"`);
    expect(parseFrontmatter(frontmatter).properties[name]).toBe('Kept');
});

it('recommends the original property types in a fresh destination and preserves the select label as text', () => {
    const markdown = createMarkdownExport('Body with [@topic]', { ...metadata, properties }, true);

    const plan = analyzeImport([{ path: 'Project.md', text: markdown }]);

    expect(plan.properties).toEqual([
        { name: 'Summary', valueType: 'text', values: ['Project is on track'], list: false, defaultOff: false },
        {
            name: 'Project website',
            valueType: 'url',
            values: ['https://example.com/project'],
            list: false,
            defaultOff: false,
        },
        { name: 'Score', valueType: 'number', values: ['-3.5'], list: false, defaultOff: false },
        { name: 'Deadline', valueType: 'date', values: ['2026-12-03'], list: false, defaultOff: false },
        { name: 'Reviewed', valueType: 'boolean', values: ['false'], list: false, defaultOff: false },
        { name: 'Status', valueType: 'text', values: ['In review'], list: false, defaultOff: false },
    ]);
    expect(plan.notes[0].properties).toEqual({
        Summary: 'Project is on track',
        'Project website': 'https://example.com/project',
        Score: '-3.5',
        Deadline: '2026-12-03',
        Reviewed: 'false',
        Status: 'In review',
    });
});

it.each(['1e+21', '1e-7'])('preserves the number %s through decimal type inference', (value) => {
    const markdown = createMarkdownExport(
        'Body',
        { ...metadata, properties: [property('score', 'Score', 'number', value)] },
        true,
    );

    const plan = analyzeImport([{ path: 'Project.md', text: markdown }]);

    expect(plan.properties[0].valueType).toBe('number');
    expect(Number(plan.notes[0].properties.Score)).toBe(Number(value));
});
