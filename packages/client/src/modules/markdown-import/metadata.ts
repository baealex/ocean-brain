import type { MetadataValue, PropertyType } from './types';

export const TOOL_PROPERTIES = new Set(['publish', 'permalink', 'cssclasses', 'cssclass', 'mobile']);
export const EXPORT_PROPERTIES = new Set(['note_id', 'workspace_id', 'workspace_name', 'source']);

const unquote = (value: string) => {
    if (value.startsWith('"') && value.endsWith('"')) {
        try {
            return String(JSON.parse(value));
        } catch {
            return value.slice(1, -1);
        }
    }
    return value.replace(/^'(.*)'$/s, (_, content: string) => content.replace(/''/g, "'"));
};

export function parseFrontmatter(text: string) {
    const match = /^\uFEFF?---\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text);
    const properties: Record<string, MetadataValue> = Object.create(null);
    const unparsed: string[] = [];
    if (!match) return { body: text.replace(/^\uFEFF/, ''), properties, unparsed };
    const lines = match[1].split('\n');
    for (let index = 0; index < lines.length; index++) {
        const line = lines[index];
        if (!line.trim()) continue;
        if (/^\s*#/.test(line)) {
            unparsed.push(line);
            continue;
        }
        const field = /^([^\s:#][^:]*):(?:[ \t]+(.*)|[ \t]*)$/.exec(line);
        if (!field) {
            unparsed.push(line);
            continue;
        }
        const key = unquote(field[1].trim());
        if (key in properties) {
            unparsed.push(line);
            continue;
        }
        let raw = (field[2] ?? '').trim();
        const following: string[] = [];
        while (index + 1 < lines.length && /^(?:\s+|\s*-\s)/.test(lines[index + 1])) {
            following.push(lines[++index]);
        }
        if (!raw && following.every((item) => /^\s*-\s/.test(item))) {
            properties[key] = following.map((item) => unquote(item.replace(/^\s*-\s*/, '').trim())).filter(Boolean);
        } else if (/^\[.*\]$/.test(raw)) {
            properties[key] = (raw.slice(1, -1).match(/(?:"(?:\\.|[^"\\])*"|'(?:''|[^'])*'|[^,])+/g) ?? [])
                .map((item) => unquote(item.trim()))
                .filter(Boolean);
        } else {
            if (/^[>|][-+]?$/.test(raw))
                raw = following.map((item) => item.trimStart()).join(raw[0] === '>' ? ' ' : '\n');
            else if (following.length) raw = [raw, ...following].filter(Boolean).join('\n');
            properties[key] = unquote(raw);
        }
    }
    return { body: text.slice(match[0].length), properties, unparsed };
}

export const asList = (value?: MetadataValue) =>
    (Array.isArray(value) ? value : value ? [value] : []).map((item) => item.trim()).filter(Boolean);

const MONTHS = [
    'january',
    'february',
    'march',
    'april',
    'may',
    'june',
    'july',
    'august',
    'september',
    'october',
    'november',
    'december',
];
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;
const DAY_FORMATS: Array<[RegExp, (match: RegExpExecArray) => [number, number, number]]> = [
    [ISO_DAY, (match) => [Number(match[1]), Number(match[2]), Number(match[3])]],
    [/^(\d{4})\/(\d{2})\/(\d{2})/, (match) => [Number(match[1]), Number(match[2]), Number(match[3])]],
    [/^(\d{4})년 (\d{1,2})월 (\d{1,2})일/, (match) => [Number(match[1]), Number(match[2]), Number(match[3])]],
    [/^(\d{4})年(\d{1,2})月(\d{1,2})日/, (match) => [Number(match[1]), Number(match[2]), Number(match[3])]],
    [
        /^([A-Za-z]+) (\d{1,2}), (\d{4})/,
        (match) => {
            const name = match[1].toLowerCase();
            const month = MONTHS.findIndex((full) => full === name || full.slice(0, 3) === name);
            return [Number(match[3]), month + 1, Number(match[2])];
        },
    ],
];
const DISPLAY_TIME =
    /^ (?:(오전|오후|午前|午後) ?)?(\d{1,2}):(\d{2})(?: ?([AaPp][Mm]))?(?: \(((?:GMT|UTC)(?:[+-]\d{1,2}(?::\d{2})?)?|[A-Z]{2,5})\))?$/;
const pad = (value: number) => String(value).padStart(2, '0');

export function readImportDate(value: string | undefined) {
    if (!value) return undefined;
    for (const [pattern, parts] of DAY_FORMATS) {
        const match = pattern.exec(value);
        if (!match) continue;
        const [year, month, date] = parts(match);
        const calendar = new Date(Date.UTC(year, month - 1, date));
        if (
            calendar.getUTCFullYear() !== year ||
            calendar.getUTCMonth() !== month - 1 ||
            calendar.getUTCDate() !== date
        )
            return undefined;
        const day = `${year}-${pad(month)}-${pad(date)}`;
        const rest = value.slice(match[0].length);
        if (!rest) return { day, instant: `${day}T00:00:00.000Z` };
        if (pattern === ISO_DAY) {
            const moment = new Date(value);
            return Number.isNaN(moment.getTime()) ? undefined : { day, instant: moment.toISOString() };
        }
        const time = DISPLAY_TIME.exec(rest);
        if (!time) return undefined;
        const meridiem = time[1] ?? time[4];
        let hour = Number(time[2]);
        const minute = Number(time[3]);
        if (meridiem) {
            if (hour < 1 || hour > 12) return undefined;
            hour = (hour % 12) + (/^(?:오후|午後|pm)$/i.test(meridiem) ? 12 : 0);
        }
        if (hour > 23 || minute > 59) return undefined;
        const offset = /^(?:GMT|UTC)(?:([+-])(\d{1,2})(?::(\d{2}))?)?$/.exec(time[5] ?? '');
        const moment = offset
            ? new Date(
                  Date.UTC(year, month - 1, date, hour, minute) -
                      (offset[1] === '-' ? -1 : 1) * (Number(offset[2] ?? 0) * 60 + Number(offset[3] ?? 0)) * 60_000,
              )
            : new Date(year, month - 1, date, hour, minute);
        return { day, instant: moment.toISOString() };
    }
    return undefined;
}

export const parseImportDate = (value: string | undefined) => readImportDate(value)?.instant;

export function recommendPropertyType(values: string[]): PropertyType {
    if (!values.length) return 'text';
    if (values.every((value) => value === 'true' || value === 'false')) return 'boolean';
    if (values.every((value) => /^[-+]?\d+(?:\.\d+)?$/.test(value) && Number.isFinite(Number(value)))) return 'number';
    if (values.every((value) => Boolean(parseImportDate(value)))) return 'date';
    if (values.every((value) => /^https?:\/\/\S+$/.test(value))) return 'url';
    const unique = new Set(values);
    if (
        unique.size <= 20 &&
        unique.size < values.length &&
        values.every((value) => value.length < 80 && !value.includes('\n'))
    )
        return 'select';
    return 'text';
}

export function normalizePropertyValue(value: MetadataValue, type: PropertyType) {
    const text = Array.isArray(value) ? value.join(', ') : value;
    return type === 'date' ? (readImportDate(text)?.day ?? text) : text;
}
