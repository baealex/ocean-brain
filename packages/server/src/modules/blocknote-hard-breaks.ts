import { cleanHTMLToMarkdown, isVideoUrl } from '@blocknote/core';
import type { Root, RootContent } from 'mdast';
import rehypeStringify from 'rehype-stringify';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype, { defaultHandlers, type Options } from 'remark-rehype';
import { unified } from 'unified';
import { walkBlockNoteTree } from './blocknote-tree.js';

export const INLINE_HARD_BREAK = '<br data-ocean-brain-hard-break>';

function normalizeMarkdownBreaks(node: Root | RootContent): void {
    if (node.type === 'break') {
        Object.assign(node, { type: 'html', value: INLINE_HARD_BREAK });
    } else if ('children' in node) {
        node.children.forEach(normalizeMarkdownBreaks);
    }
}

const markdownHandlers: Options['handlers'] = {
    html: (_state, node) =>
        node.type === 'html' && node.value === INLINE_HARD_BREAK
            ? { type: 'element', tagName: 'br', properties: {}, children: [] }
            : undefined,
    code: (state, node) => {
        const pre = defaultHandlers.code(state, node);
        if (node.type === 'code' && !Array.isArray(pre) && pre?.type === 'element') {
            const code = pre.children[0];
            if (code?.type === 'element') {
                code.properties = node.lang ? { dataLanguage: node.lang } : {};
                code.children = [{ type: 'text', value: node.value }];
            }
        }
        return pre;
    },
    image: (state, node) => {
        if (node.type !== 'image' || !isVideoUrl(node.url)) {
            return defaultHandlers.image(state, node);
        }
        return {
            type: 'element',
            tagName: 'video',
            properties: { src: node.url, dataName: node.title, dataUrl: node.url, controls: true },
            children: [],
        };
    },
    blockquote: (state, node) => ({
        type: 'element',
        tagName: 'blockquote',
        properties: {},
        children: state.wrap(state.all(node), false),
    }),
};

const markdownParser = unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(() => normalizeMarkdownBreaks)
    .use(remarkRehype, { handlers: markdownHandlers })
    .use(rehypeStringify);

const INLINE_FLOW = 'p, blockquote, h1, h2, h3, h4, h5, h6, li, td, th';
const MARKDOWN_SINGLE_LINE = 'td, th, h3, h4, h5, h6';
const MARKDOWN_BLOCK_START = /^(?: {0,3})(?:[=#>+*`~_-]|\d{1,9}[.)](?:[ \t]|$)|\[[^\]]+\]:)/;

function needsInlineBreak(lineBreak: HTMLBRElement): boolean {
    if (lineBreak.closest(MARKDOWN_SINGLE_LINE)) {
        return true;
    }

    const container = lineBreak.closest(INLINE_FLOW) ?? lineBreak.parentElement;
    if (!container) {
        return true;
    }
    const line = lineBreak.ownerDocument.createRange();
    line.selectNodeContents(container);
    line.setEndBefore(lineBreak);
    const before = line.toString();
    line.selectNodeContents(container);
    line.setStartAfter(lineBreak);
    const after = line.toString();

    return !before.trim() || !after.trim() || MARKDOWN_BLOCK_START.test(after);
}

function adjacentText(node: Node | null, edge: 'firstChild' | 'lastChild'): Text | undefined {
    while (node?.nodeType === 1 && (node as Element).tagName !== 'CODE') {
        node = node[edge];
    }
    return node?.nodeType === 3 ? (node as Text) : undefined;
}

function createTextProtection(source: string) {
    const replacements: string[] = [];
    let prefix = '\uE000OBMARKDOWN';
    while (source.includes(prefix)) {
        prefix += '_';
    }
    const pattern = new RegExp(`${prefix}(\\d+)\uE001`, 'g');
    const protect = (value: string) => {
        const placeholder = `${prefix}${replacements.length}\uE001`;
        replacements.push(value);
        return placeholder;
    };
    const restore = (text: string) =>
        text.replace(pattern, (token, index: string) => replacements[Number(index)] ?? token);
    return { protect, restore };
}

function getHardBreakElements(container: DocumentFragment) {
    return Array.from(container.querySelectorAll('br')).filter((lineBreak) => !lineBreak.closest('pre, code'));
}

function getInlineCodeAroundHardBreaks(lineBreaks: HTMLBRElement[]) {
    return new Set(
        lineBreaks.flatMap((lineBreak) =>
            Array.from(lineBreak.closest(INLINE_FLOW)?.querySelectorAll('code:not(pre code)') ?? []),
        ),
    );
}

export function parseMarkdownWithHardBreaks<T>(
    markdown: string,
    document: Document,
    parseHTML: (html: string) => T,
): T {
    const html = String(markdownParser.processSync(markdown));
    if (!html.includes('<br>')) {
        return parseHTML(html);
    }

    const container = document.createElement('template');
    container.innerHTML = html;
    const lineBreaks = getHardBreakElements(container.content);
    const { protect, restore } = createTextProtection(container.content.textContent ?? '');
    for (const lineBreak of lineBreaks) {
        const before = adjacentText(lineBreak.previousSibling, 'lastChild');
        const after = adjacentText(lineBreak.nextSibling, 'firstChild');
        if (before) {
            const checkboxSeparatorLength = before.previousSibling?.nodeName === 'INPUT' ? 1 : 0;
            before.data = before.data.slice(checkboxSeparatorLength).replace(/[ \t]+$/, protect);
        }
        if (after) {
            after.data = after.data.replace(/^[ \t]+/, protect);
        }
    }
    for (const code of getInlineCodeAroundHardBreaks(lineBreaks)) {
        code.textContent = code.textContent?.replace(/[ \t]+/g, protect) ?? '';
    }

    const blocks = parseHTML(container.innerHTML);
    walkBlockNoteTree(blocks, (node) => {
        if (node.type === 'text' && typeof node.text === 'string') {
            node.text = restore(node.text);
        }
    });
    return blocks;
}

export function htmlToMarkdownWithHardBreaks(html: string, document: Document): string {
    if (!html.includes('<br>')) {
        return cleanHTMLToMarkdown(html);
    }

    const container = document.createElement('template');
    container.innerHTML = html;
    const lineBreaks = getHardBreakElements(container.content);
    if (lineBreaks.length === 0) {
        return cleanHTMLToMarkdown(html);
    }
    const inlineBreaks = lineBreaks.filter(needsInlineBreak);
    const { protect, restore } = createTextProtection(container.content.textContent ?? '');
    const encodeCharacters = (value: string) =>
        protect(Array.from(value, (character) => `&#${character.charCodeAt(0)};`).join(''));

    for (const code of getInlineCodeAroundHardBreaks(lineBreaks)) {
        const value = code.textContent ?? '';
        const needsPadding = value.startsWith(' ') && value.endsWith(' ') && /[^ ]/.test(value);
        code.textContent = value.replace(/[ \t]+/g, (spaces: string, offset: number) =>
            protect(offset === 0 && needsPadding ? ` ${spaces}` : spaces),
        );
    }

    for (const lineBreak of lineBreaks) {
        const before = adjacentText(lineBreak.previousSibling, 'lastChild');
        const after = adjacentText(lineBreak.nextSibling, 'firstChild');
        if (before) {
            before.data = before.data.replace(/[\\ \t]+$/, encodeCharacters);
        }
        if (after) {
            after.data = after.data.replace(/^[ \t]*!\[|^[ \t]+/, encodeCharacters);
        }
    }
    for (const lineBreak of inlineBreaks) {
        lineBreak.replaceWith(protect(INLINE_HARD_BREAK));
    }

    return restore(cleanHTMLToMarkdown(container.innerHTML));
}
