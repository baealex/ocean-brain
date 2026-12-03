import { cleanHTMLToMarkdown, markdownToHTML } from '@blocknote/core';
import JSZip from 'jszip';
import { describe, expect, it } from 'vitest';
import { formatBlockNoteMarkdownForExport } from './blocknote-clipboard';
import { createNoteExportBlob, getNoteExportOutputExtension } from './note-export-download';

const metadata = {
    id: 'note-1',
    title: 'Export Target',
};

describe('note-export-download', () => {
    it('reports the visible output extension from format and asset settings', () => {
        expect(getNoteExportOutputExtension('html', false)).toBe('html');
        expect(getNoteExportOutputExtension('markdown', false)).toBe('md');
        expect(getNoteExportOutputExtension('html', true)).toBe('zip');
        expect(getNoteExportOutputExtension('markdown', true)).toBe('zip');
    });

    it('creates a document-only html download blob', async () => {
        const result = await createNoteExportBlob({
            format: 'html',
            includeAssets: false,
            includeMetadata: false,
            metadata,
            source: {
                getHtml: () => '<p>Hello</p><img src="/assets/images/a/photo.png">',
                getMarkdown: () => undefined,
            },
        });

        expect(result.type).toBe('success');
        if (result.type !== 'success') return;
        expect(result.filename).toBe('export-target.html');
        expect(result.blob.type).toBe('text/html;charset=utf-8');
        expect(await result.blob.text()).toContain('<p>Hello</p>');
        expect(await result.blob.text()).not.toContain('/assets/images/');
    });

    it.each([
        true,
        false,
    ])('includes Markdown properties only when metadata is enabled (%s)', async (includeMetadata) => {
        const imageSyntax = '![Photo](/assets/images/a/photo.png)';
        const result = await createNoteExportBlob({
            format: 'markdown',
            includeAssets: false,
            includeMetadata,
            metadata: {
                ...metadata,
                properties: [
                    {
                        key: 'photo-description',
                        name: 'Photo description',
                        valueType: 'text',
                        value: imageSyntax,
                        createdAt: '',
                        updatedAt: '',
                    },
                ],
            },
            source: {
                getHtml: () => undefined,
                getMarkdown: () => `Hello\n${imageSyntax}`,
            },
        });

        expect(result.type).toBe('success');
        if (result.type !== 'success') return;
        expect(result.filename).toBe('export-target.md');
        expect(result.blob.type).toBe('text/markdown;charset=utf-8');
        const markdown = await result.blob.text();
        if (includeMetadata) {
            expect(markdown).toContain(`Photo description: "${imageSyntax}"`);
            expect(markdown.endsWith('---\n\nHello\n')).toBe(true);
        } else {
            expect(markdown).toBe('Hello\n');
        }
    });

    it('keeps document-only markdown downloads portable at ambiguous emphasis boundaries', async () => {
        const serialized = cleanHTMLToMarkdown(
            '<p>Prefix <strong>value!</strong>suffix. <a href="https://example.com/?first=1&amp;second=2">Reference</a></p>',
        );

        const result = await createNoteExportBlob({
            format: 'markdown',
            includeAssets: false,
            includeMetadata: false,
            metadata,
            source: {
                getHtml: () => undefined,
                getMarkdown: () => formatBlockNoteMarkdownForExport(serialized),
            },
        });

        expect(result.type).toBe('success');
        if (result.type !== 'success') return;
        const markdown = await result.blob.text();
        expect(markdown).toContain('&#x73;');
        expect(markdownToHTML(markdown)).toContain('<strong>value!</strong>suffix.');
        expect(markdown).toContain('[Reference](https://example.com/?first=1&second=2)');
        expect(markdown).not.toContain('\\&');
    });

    it('creates a zip download blob when assets are included', async () => {
        const propertyImage = '![Property text](/assets/images/a/metadata.png)';
        const fetchImpl = async (path: RequestInfo | URL) =>
            new Response(String(path), { headers: { 'Content-Type': 'image/png' } });
        const result = await createNoteExportBlob({
            format: 'markdown',
            fetchImpl,
            includeAssets: true,
            includeMetadata: true,
            metadata: {
                ...metadata,
                properties: [
                    {
                        key: 'photo-description',
                        name: 'Photo description',
                        valueType: 'text',
                        value: propertyImage,
                        createdAt: '',
                        updatedAt: '',
                    },
                ],
            },
            source: {
                getHtml: () => undefined,
                getMarkdown: () => '![Photo](/assets/images/a/photo.png)',
            },
        });

        expect(result.type).toBe('success');
        if (result.type !== 'success') return;
        expect(result.filename).toBe('export-target.zip');

        const zip = await JSZip.loadAsync(result.blob);
        const markdown = await zip.file('note.md')?.async('string');

        expect(markdown).toContain(`Photo description: "${propertyImage}"`);
        expect(markdown).toContain('./assets/photo.png');
        expect(zip.file('assets/photo.png')).toBeTruthy();
        expect(zip.file('assets/metadata.png')).toBeNull();
    });

    it('returns not-ready for a missing selected format payload', async () => {
        const result = await createNoteExportBlob({
            format: 'html',
            includeAssets: false,
            includeMetadata: false,
            metadata,
            source: {
                getHtml: () => undefined,
                getMarkdown: () => 'Markdown exists',
            },
        });

        expect(result).toEqual({
            type: 'not-ready',
            format: 'html',
        });
    });
});
