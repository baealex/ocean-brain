import { asList, parseImportDate } from './metadata';
import { basename, dirname } from './paths';
import { type ImportFile, type ImportIssue, type ImportNote, recordSyntax, type SyntaxCount } from './types';

export function parseCsv(source: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    for (let index = 0; index < text.length; index++) {
        const char = text[index];
        if (char === '"') {
            if (quoted && text[index + 1] === '"') {
                cell += '"';
                index++;
            } else if (!cell || quoted) quoted = !quoted;
            else cell += char;
        } else if (char === ',' && !quoted) {
            row.push(cell);
            cell = '';
        } else if (char === '\n' && !quoted) {
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
        } else cell += char;
    }
    if (quoted) throw new Error('Unclosed quoted CSV field');
    if (cell || row.length) {
        row.push(cell);
        rows.push(row);
    }
    return rows.filter((cells) => cells.some((cell) => cell.trim()));
}

const notionId = (path: string) => / ([a-f\d]{32})(?:_all)?\.(?:md|csv)$/i.exec(path)?.[1].toLowerCase();
const CREATED_COLUMNS = new Set(['created time', 'created', 'created at', '생성 일시', '생성일시', '作成日時']);
const EDITED_COLUMNS = new Set([
    'last edited time',
    'last edited',
    'updated',
    'updated at',
    '최종 편집 일시',
    '최종 편집일시',
    '最終更新日時',
]);
const cellText = (value: string) => value.replace(/[\\|[\]]/g, '\\$&').replace(/\n/g, ' / ');
const databaseRowFolders = (csvPath: string, id: string) => {
    const name = basename(csvPath).replace(/ [a-f\d]{32}(?:_all)?\.csv$/i, '');
    return [name, `${name} ${id}`, `${name} ${id.slice(0, 4)}-${id.slice(-4)}`].map((folder) =>
        `${dirname(csvPath)}/${folder}`.replace(/^\//, ''),
    );
};

export function prepareNotion(
    files: ImportFile[],
    notes: ImportNote[],
    issues: ImportIssue[],
    syntax: Record<string, SyntaxCount>,
) {
    const csvTargets = new Map<string, string>();
    const consumed = new Set<string>();
    const rowColumns = new Map<string, Set<string>>();
    for (const file of files) {
        const id = /\.csv$/i.test(file.path) ? notionId(file.path) : undefined;
        if (!id || file.text === undefined) continue;
        let headers: string[];
        try {
            headers = parseCsv(file.text)[0] ?? [];
        } catch {
            continue;
        }
        for (const folder of databaseRowFolders(file.path, id)) {
            const columns = rowColumns.get(folder) ?? new Set<string>();
            for (const header of headers) if (header.trim()) columns.add(header.trim());
            rowColumns.set(folder, columns);
        }
    }
    for (const note of notes) {
        if (!notionId(note.path)) continue;
        const columns = rowColumns.get(dirname(note.path));
        if (columns) {
            const heading = /^\s*# [^\n]+\n\s*\n/.exec(note.markdown);
            const offset = heading?.[0].length ?? 0;
            const lines = note.markdown.slice(offset).split('\n');
            let metadataLines = 0;
            for (; metadataLines < lines.length; metadataLines++) {
                const line = lines[metadataLines];
                const colon = line.indexOf(':');
                const key = line.slice(0, colon).trim();
                if (colon < 1 || !columns.has(key)) break;
                const value = line.slice(colon + 1).trim();
                if (value) note.properties[key] = value;
                else
                    issues.push({
                        kind: 'empty-property',
                        path: note.path,
                        value: key,
                        reason: 'empty Notion row value',
                    });
                recordSyntax(syntax, 'notion-row-property', 'changed');
            }
            if (metadataLines)
                note.markdown =
                    note.markdown.slice(0, offset) + lines.slice(metadataLines).join('\n').replace(/^\n/, '');
        }
        note.markdown = note.markdown.replace(
            /^(?:filters|sort):[^\n]*(?:\n(?!\n|(?:filters|sort):)[^\n]+)*/gm,
            (raw) => {
                issues.push({
                    kind: 'notion-view-settings',
                    path: note.path,
                    value: raw,
                    reason: 'exported database view configuration',
                });
                recordSyntax(syntax, 'notion-view-settings', 'dropped');
                return '';
            },
        );
    }
    for (const file of files.filter((file) => / [a-f\d]{32}_all\.csv$/i.test(file.path) && file.text !== undefined)) {
        const id = notionId(file.path)!;
        const name = basename(file.path).replace(/ [a-f\d]{32}_all\.csv$/i, '');
        let rows: string[][];
        try {
            rows = parseCsv(file.text!);
        } catch (error) {
            issues.push({ kind: 'invalid-csv', path: file.path, value: file.path, reason: String(error) });
            continue;
        }
        if (!rows.length || rows[0].length < 1) {
            issues.push({ kind: 'empty-csv', path: file.path, value: file.path, reason: 'no CSV columns' });
            continue;
        }
        const [headers, ...values] = rows;
        const folders = databaseRowFolders(file.path, id);
        const candidates = notes.filter((note) => folders.includes(dirname(note.path)));
        const usedRows = new Set<string>();
        const table: string[] = [
            `| ${headers.map(cellText).join(' | ')} |`,
            `| ${headers.map(() => '---').join(' | ')} |`,
        ];
        for (const row of values) {
            const title = row[0]?.trim() ?? '';
            let matches = candidates.filter(
                (note) =>
                    !usedRows.has(note.path) && (note.title === title || (!title && /^untitled$/i.test(note.title))),
            );
            if (matches.length > 1)
                matches = matches.filter((note) =>
                    headers
                        .slice(1)
                        .every(
                            (key, index) =>
                                !row[index + 1]?.trim() ||
                                asList(note.properties[key]).join(', ') === row[index + 1].trim(),
                        ),
                );
            const found = matches.length === 1 ? matches[0] : undefined;
            if (found) {
                usedRows.add(found.path);
                for (let index = 0; index < headers.length; index++) {
                    const key = headers[index].trim();
                    const value = row[index]?.trim();
                    if (key && value && !asList(found.properties[key]).length) found.properties[key] = value;
                }
            } else
                issues.push({
                    kind: 'csv-row-unmatched',
                    path: file.path,
                    value: title || '(untitled row)',
                    reason: matches.length
                        ? 'multiple matching row pages; CSV text retained in table'
                        : 'row page absent; CSV text retained in table',
                });
            if (row.length !== headers.length)
                issues.push({
                    kind: 'csv-column-count',
                    path: file.path,
                    value: row.join(', '),
                    reason: 'row width differs from headers; full row retained',
                });
            table.push(
                `| ${row.map((value, index) => (index === 0 && found ? `[${cellText(value || found.title)}](ocean-import-note:${encodeURIComponent(found.path)})` : cellText(value))).join(' | ')} |`,
            );
            recordSyntax(syntax, 'notion-csv-row', 'changed');
        }
        let target = notes.find((note) => /\.md$/i.test(note.path) && notionId(note.path) === id);
        if (!target) {
            target = {
                path: file.path,
                title: name,
                markdown: table.join('\n'),
                aliases: [],
                tags: [],
                properties: {},
            };
            notes.push(target);
        } else {
            target.markdown += `\n\n${table.join('\n')}`;
            issues.push({
                kind: 'csv-metadata-consumed',
                path: file.path,
                value: file.path,
                reason: 'rows and properties merged into the matching database note',
            });
        }
        csvTargets.set(file.path, target.path);
        consumed.add(file.path);
    }
    for (const note of notes) {
        if (!notionId(note.path)) continue;
        for (const [key, value] of Object.entries(note.properties)) {
            const column = key.trim().toLowerCase();
            const field = CREATED_COLUMNS.has(column)
                ? 'createdAt'
                : EDITED_COLUMNS.has(column)
                  ? 'updatedAt'
                  : undefined;
            const moment = field && !note[field] ? parseImportDate(asList(value)[0]) : undefined;
            if (!field || !moment) continue;
            note[field] = moment;
            delete note.properties[key];
            recordSyntax(syntax, 'dates', 'changed');
        }
    }
    return { csvTargets, consumed };
}

export const isNotionPage = (path: string) => Boolean(notionId(path));
