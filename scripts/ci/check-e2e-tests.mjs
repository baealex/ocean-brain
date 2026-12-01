import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '@babel/parser';

const playwrightModules = new Set(['@playwright/test', 'playwright/test']);
const playwrightTestExports = new Set(['test', 'default']);

function usesUnisolatedPlaywrightTest(node) {
    if (!playwrightModules.has(node.source?.value)) return false;

    if (node.type === 'ImportDeclaration' && node.importKind !== 'type') {
        return node.specifiers.some((specifier) => {
            if (specifier.importKind === 'type') return false;
            const { type, imported } = specifier;
            return type === 'ImportNamespaceSpecifier' || type === 'ImportDefaultSpecifier' ||
                playwrightTestExports.has(imported?.name ?? imported?.value);
        });
    }

    if (node.exportKind === 'type') return false;
    if (node.type === 'ExportAllDeclaration') return true;
    return node.type === 'ExportNamedDeclaration' && node.specifiers.some((specifier) => {
        if (specifier.exportKind === 'type') return false;
        const { type, local } = specifier;
        return type === 'ExportNamespaceSpecifier' || playwrightTestExports.has(local?.name ?? local?.value);
    });
}

export function findE2eTestViolations(path, source) {
    const plugins = [];
    if (/\.[cm]?tsx?$/.test(path)) plugins.push('typescript');
    if (path.endsWith('x')) plugins.push('jsx');
    const ast = parse(source, { sourceType: 'unambiguous', plugins, attachComment: false });
    const violations = [];

    function visit(node) {
        if (!node || typeof node.type !== 'string') return;

        if (node.type === 'MemberExpression' || node.type === 'OptionalMemberExpression') {
            const name = node.computed ? node.property.value : node.property.name;
            if (name === 'waitForTimeout') {
                violations.push({
                    line: node.loc.start.line,
                    message: 'Wait for a visible state, response, or event instead of waitForTimeout.',
                });
            }
        }

        if (path !== 'tests/e2e/fixtures.ts' && usesUnisolatedPlaywrightTest(node)) {
            violations.push({
                line: node.loc.start.line,
                message: 'Import test from the local fixtures module to start an isolated server.',
            });
        }

        for (const value of Object.values(node)) {
            if (Array.isArray(value)) {
                for (const child of value) visit(child);
            } else {
                visit(value);
            }
        }
    }

    visit(ast);
    return violations;
}

function checkE2eTests() {
    const root = fileURLToPath(new URL('../../', import.meta.url));
    for (const entry of readdirSync(join(root, 'tests/e2e'), { recursive: true, withFileTypes: true })) {
        if (!entry.isFile() || !/\.[cm]?[jt]sx?$/.test(entry.name)) continue;
        const file = join(entry.parentPath, entry.name);
        const path = relative(root, file).replaceAll('\\', '/');
        for (const { line, message } of findE2eTestViolations(path, readFileSync(file, 'utf8'))) {
            console.error(`${path}:${line}: ${message}`);
            process.exitCode = 1;
        }
    }
    if (!process.exitCode) console.log('E2E test check passed.');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
    checkE2eTests();
}
