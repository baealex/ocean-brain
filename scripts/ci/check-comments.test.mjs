import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { commentRanges } from './check-comments.mjs';

function commentsIn(path, text) {
    return commentRanges(path, text).map(({ start, end }) => text.slice(start, end));
}

test('checks JavaScript and TypeScript syntax with JSX, templates, and regular expressions', () => {
    const source = [
        '/** A label. */',
        'const url = "https://example.com/*"; // trailing',
        'const regex = /[/*]/;',
        'const template = `/* text */ ${1 /* expression */}`;',
        'const label = <p title="/**/">// text {/* JSX comment */}</p>;',
        '// end of file'
    ].join('\n');

    assert.deepEqual(commentsIn('label.tsx', source), [
        '/** A label. */', '// trailing', '/* expression */', '/* JSX comment */', '// end of file'
    ]);
});

test('checks CSS and SCSS comments with quoted content and URLs', () => {
    const source = [
        'a { background: url(https://example.com/a.svg); content: "/* text */"; }',
        '.button { color: var(/* inline */ --text); }',
        '// Sass comment'
    ].join('\n');

    assert.deepEqual(commentsIn('page.css', source), ['/* inline */']);
    assert.deepEqual(commentsIn('page.scss', source), ['/* inline */', '// Sass comment']);
});

test('checks Prisma, SQLite, and JSONC comments with quoted values', () => {
    assert.deepEqual(commentsIn('schema.prisma', 'url = "https://example.com"\n/// description'), ['/// description']);
    assert.deepEqual(commentsIn('migration.sql', "SELECT 'it''s -- text', [/* column */]; -- note\n/* block */"), [
        '-- note', '/* block */'
    ]);
    assert.deepEqual(commentsIn('config.jsonc', '{"url": "https://example.com", /* inline */ "value": true} // end'), [
        '/* inline */', '// end'
    ]);
    assert.deepEqual(commentsIn('tsconfig.json', '{"compilerOptions": {/* inline */}}'), ['/* inline */']);
});

test('checks HTML markup and embedded code with offsets in the original document', () => {
    const source = [
        '<template><!-- markup --><p title="<!-- attribute -->">text</p></template>',
        '<style>a { color: /* CSS */ red; }</style>',
        '<script>const example = "<!-- string -->"; // JavaScript',
        '</script>',
        '<script type="application/json">{"text": "// data"}</script>'
    ].join('\n');

    assert.deepEqual(commentsIn('index.html', source), ['<!-- markup -->', '/* CSS */', '// JavaScript']);
});

const script = fileURLToPath(new URL('./check-comments.mjs', import.meta.url));

function repository(t) {
    const cwd = mkdtempSync(join(tmpdir(), 'ocean-brain-check-comments-'));
    t.after(() => rmSync(cwd, { force: true, recursive: true }));

    function git(...args) {
        return execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
    }

    git('init', '--quiet');
    git('config', 'user.name', 'Ocean Brain Test');
    git('config', 'user.email', 'test@example.com');
    git('config', 'commit.gpgsign', 'false');

    function write(path, contents) {
        const file = join(cwd, path);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, contents);
    }

    function check() {
        return spawnSync(process.execPath, [script], { cwd, encoding: 'utf8' });
    }

    return { write, git, check };
}

test('skips documentation, ignored files, and published migration exceptions', (t) => {
    const { write, check } = repository(t);
    write('.gitignore', 'ignored.ts\n');
    write('README.md', '<!-- Documentation -->\n');
    write('ignored.ts', '// Ignored by Git\n');
    write('packages/server/prisma/migrations/20230521193126_0000/migration.sql', '-- Initialize\n');

    const result = check();

    assert.equal(result.status, 0, result.stderr);
});

test('rejects comments in unchanged tracked files, untracked files, and new migrations', (t) => {
    const { write, git, check } = repository(t);
    write('existing.ts', '// Existing comment\nexport const value = 1;\n');
    git('add', '.');
    git('commit', '--quiet', '-m', 'Initial source');
    write('new file.scss', 'a { color: red; }\n// Untracked comment\n');
    const migration = 'packages/server/prisma/migrations/20261201000000_0027_new/migration.sql';
    write(migration, '-- New migration\n');

    const result = check();

    assert.equal(result.status, 1);
    assert.deepEqual(result.stderr.trim().split('\n').map((line) => line.split(': ').at(0)), [
        'existing.ts:1', 'new file.scss:2', migration + ':1'
    ]);
});

test('limits the two existing CodeQL suppressions to the embedding client', (t) => {
    const { write, check } = repository(t);
    const client = 'packages/server/src/features/search/embedding-client.ts';
    const directive = '// codeql[js/request-forgery]\n';
    write(client, directive.repeat(3));
    write('another.ts', directive);

    const result = check();

    assert.equal(result.status, 1);
    assert.deepEqual(result.stderr.trim().split('\n').map((line) => line.split(': ').at(0)), [
        'another.ts:1', client + ':3'
    ]);
});
