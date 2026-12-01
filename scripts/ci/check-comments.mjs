import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';
import jsonc from 'jsonc-parser';
import { parse as parseHtml } from 'parse5';

const scripts = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']);
const quotedString = String.raw`"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'`;
const blockComment = String.raw`/\*[\s\S]*?(?:\*/|$)`;
const slashComment = String.raw`//[^\r\n]*`;
const unquotedUrl = String.raw`(?<![-\w])url\(\s*(?!["'\s])(?:\\[\s\S]|[^)\\])*\)`;
const escapedCharacter = String.raw`\\[\s\S]`;
const sqlQuoted = /'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]/;
const styleLiterals = [unquotedUrl, quotedString, escapedCharacter];
const patterns = new Map([
    ['.css', new RegExp([...styleLiterals, '(?<comment>' + blockComment + ')'].join('|'), 'gi')],
    ['.scss', new RegExp([...styleLiterals, '(?<comment>' + blockComment + '|' + slashComment + ')'].join('|'), 'gi')],
    ['.prisma', new RegExp(quotedString + '|(?<comment>' + slashComment + ')', 'g')],
    ['.sql', new RegExp(sqlQuoted.source + '|(?<comment>--[^\\r\\n]*|' + blockComment + ')', 'g')]
]);
const supportedExtensions = new Set([...scripts, ...patterns.keys(), '.json', '.jsonc', '.html']);
const publishedMigrationsWithComments = new Set([
    '20230521193126_0000',
    '20240317022222_0001',
    '20240317094153_0002',
    '20240318110450_0003',
    '20240414044922_0004',
    '20241115130540_0005',
    '20250416124833_0006',
    '20250711131318_0007',
    '20251024192500_0008',
    '20251026050237_0009',
    '20260416090000_0016_view_workspace',
    '20260527073000_0017_note_properties',
    '20260531073000_0018_view_query',
    '20260917120000_0020_plugin_installations',
    '20260917150000_0021_integration_connections',
    '20261027060000_0023_view_names',
    '20261029090000_0024_logical_workspaces',
    '20261103090000_0025_workspace_order',
    '20261129090000_0026_workspace_included_in_all'
].map((directory) => 'packages/server/prisma/migrations/' + directory + '/migration.sql'));
const embeddingClient = 'packages/server/src/features/search/embedding-client.ts';
const embeddingRequestSuppression = '// codeql[js/request-forgery]';

function scriptComments(path, text) {
    const extension = extname(path);
    const plugins = [];
    if (/\.[cm]?tsx?$/.test(extension)) {
        plugins.push(['typescript', { dts: /\.d\.[cm]?ts$/.test(path) }]);
    }
    if (extension.endsWith('x')) plugins.push('jsx');

    return parse(text, {
        sourceType: 'unambiguous',
        allowReturnOutsideFunction: extension === '.cjs' || extension === '.cts',
        attachComment: false,
        errorRecovery: true,
        plugins
    }).comments;
}

function jsoncComments(text) {
    const scanner = jsonc.createScanner(text);
    const { EOF, LineCommentTrivia, BlockCommentTrivia } = jsonc.SyntaxKind;
    const comments = [];
    for (let token = scanner.scan(); token !== EOF; token = scanner.scan()) {
        if (token !== LineCommentTrivia && token !== BlockCommentTrivia) continue;
        const start = scanner.getTokenOffset();
        comments.push({ start, end: start + scanner.getTokenLength() });
    }
    return comments;
}

function htmlComments(text) {
    const comments = [];

    function visit(node) {
        const location = node.sourceCodeLocation;
        if (node.nodeName === '#comment') {
            comments.push({ start: location.startOffset, end: location.endOffset });
        }

        if (location?.startTag && (node.tagName === 'style' || node.tagName === 'script')) {
            const type = node.attrs.find(({ name }) => name === 'type')?.value.trim().toLowerCase() ?? '';
            const isStyle = node.tagName === 'style';
            const supported = isStyle
                ? type === '' || type === 'text/css'
                : /^(?:|module|(?:text|application)\/(?:java|ecma)script)$/.test(type);
            if (supported) {
                const start = location.startTag.endOffset;
                const content = text.slice(start, location.endTag?.startOffset ?? location.endOffset);
                for (const comment of commentRanges(isStyle ? 'inline.css' : 'inline.js', content)) {
                    comments.push({ start: start + comment.start, end: start + comment.end });
                }
            }
        }

        for (const child of node.childNodes ?? []) visit(child);
        if (node.content) visit(node.content);
    }

    visit(parseHtml(text, { sourceCodeLocationInfo: true }));
    return comments;
}

export function commentRanges(path, text) {
    const extension = extname(path);
    if (scripts.has(extension)) return scriptComments(path, text);
    if (extension === '.json' || extension === '.jsonc') return jsoncComments(text);
    if (extension === '.html') return htmlComments(text);

    const pattern = patterns.get(extension);
    if (!pattern) return [];
    return Array.from(text.matchAll(pattern))
        .filter((match) => match.groups.comment !== undefined)
        .map((match) => ({ start: match.index, end: match.index + match[0].length }));
}

function git(args, cwd = process.cwd()) {
    return execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

function repositoryFiles(root) {
    const paths = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], root).split('\0').filter(Boolean);
    return [...new Set(paths)].sort();
}

function checkComments() {
    const root = git(['rev-parse', '--show-toplevel']).replace(/\r?\n$/, '');
    let violations = 0;

    for (const path of repositoryFiles(root)) {
        if (!supportedExtensions.has(extname(path)) || publishedMigrationsWithComments.has(path)) continue;
        const filename = resolve(root, path);
        if (!lstatSync(filename, { throwIfNoEntry: false })?.isFile()) continue;

        try {
            const text = readFileSync(filename, 'utf8');
            let remainingSuppressions = path === embeddingClient ? 2 : 0;
            for (const { start, end } of commentRanges(path, text)) {
                if (remainingSuppressions > 0 && text.slice(start, end) === embeddingRequestSuppression) {
                    remainingSuppressions--;
                    continue;
                }
                const line = text.slice(0, start).split(/\r\n|[\r\n\u2028\u2029]/).length;
                console.error(path + ':' + line + ': Remove the source comment. Put rationale in documentation or the PR description.');
                violations++;
            }
        } catch (error) {
            throw new Error('Could not check comments in ' + path + ': ' + error.message, { cause: error });
        }
    }

    if (violations > 0) process.exitCode = 1;
    else console.log('Source comment check passed.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
    checkComments();
}
