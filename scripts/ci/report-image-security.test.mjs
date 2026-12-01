import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./report-image-security.mjs', import.meta.url));
const scan = (vulnerabilities = []) => ({
    Metadata: { OS: { Family: 'debian' } },
    Results: [
        { Class: 'os-pkgs', Packages: [{ Name: 'libc6' }] },
        { Class: 'lang-pkgs', Packages: [{ Name: 'example' }], Vulnerabilities: vulnerabilities },
    ],
});

function runReport(report, { mode, baseline } = {}) {
    const directory = mkdtempSync(path.join(tmpdir(), 'image-security-report-'));
    try {
        const input = path.join(directory, 'report.json');
        const output = path.join(directory, 'output');
        const summary = path.join(directory, 'summary');
        writeFileSync(input, JSON.stringify(report));
        writeFileSync(output, '');
        writeFileSync(summary, '');
        const args = [script, input, 'example@sha256:digest'];
        if (mode) args.push(mode);
        if (baseline) {
            const baselinePath = path.join(directory, 'baseline.json');
            writeFileSync(baselinePath, JSON.stringify(baseline));
            args.push(baselinePath);
        }
        const result = spawnSync(process.execPath, args, {
            encoding: 'utf8',
            env: { ...process.env, GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: summary },
        });
        return { ...result, output: readFileSync(output, 'utf8'), summary: readFileSync(summary, 'utf8') };
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

test('a complete clean scan produces a non-blocking result', () => {
    const result = runReport(scan());
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.output, /^blocking_count=0\n$/);
    assert.match(result.summary, /1 OS packages and 1 application libraries/);
});

test('scheduled scans skip repeated findings even when the image or installed version changes', () => {
    const finding = { PkgName: 'example', VulnerabilityID: 'REPEATED', Severity: 'HIGH', FixedVersion: '3.0.0' };
    const baseline = scan([{ ...finding, InstalledVersion: '1.0.0' }]);
    baseline.Results[1].Target = 'old digest';
    const current = scan([{ ...finding, InstalledVersion: '2.0.0' }]);
    current.Results[1].Target = 'new digest';

    const result = runReport(current, { mode: 'scheduled', baseline });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.output, 'alert_count=0\n');
    assert.doesNotMatch(result.summary, /REPEATED/);
    assert.match(result.summary, /\| HIGH \| 1 \| 1 \|/);
});

test('scheduled scans highlight new high findings, severity increases, and first published fixes', () => {
    const baseline = scan([
        { PkgName: 'escalated', VulnerabilityID: 'ESCALATED', Severity: 'HIGH' },
        { PkgName: 'fixed', VulnerabilityID: 'FIXED', Severity: 'MEDIUM' },
        { PkgName: 'both', VulnerabilityID: 'BOTH', Severity: 'MEDIUM' },
    ]);
    const current = scan([
        { PkgName: 'escalated', VulnerabilityID: 'ESCALATED', Severity: 'CRITICAL' },
        { PkgName: 'fixed', VulnerabilityID: 'FIXED', Severity: 'MEDIUM', FixedVersion: '2.0.0' },
        { PkgName: 'both', VulnerabilityID: 'BOTH', Severity: 'HIGH', FixedVersion: '2.0.0' },
        { PkgName: 'new-high', VulnerabilityID: 'NEW-HIGH', Severity: 'HIGH' },
        { PkgName: 'new-medium', VulnerabilityID: 'NEW-MEDIUM', Severity: 'MEDIUM', FixedVersion: '2.0.0' },
    ]);

    const result = runReport(current, { mode: 'scheduled', baseline });

    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.output, 'alert_count=4\n');
    assert.match(result.summary, /ESCALATED.*Severity increased/);
    assert.match(result.summary, /FIXED.*Fix available/);
    assert.match(result.summary, /BOTH.*Severity increased, Fix available/);
    assert.match(result.summary, /NEW-HIGH.*New finding/);
    assert.doesNotMatch(result.summary, /NEW-MEDIUM/);
});

test('the first scheduled scan reports current high findings as newly observed', () => {
    const result = runReport(scan([{ PkgName: 'example', VulnerabilityID: 'FIRST', Severity: 'HIGH' }]), {
        mode: 'scheduled',
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.output, 'alert_count=1\n');
    assert.match(result.summary, /FIRST.*New finding/);
});

test('invalid scheduled scan history cannot produce an alert count', () => {
    const result = runReport(scan(), { mode: 'scheduled', baseline: {} });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /did not produce a results array/);
    assert.equal(result.output, '');
});

test('fixable HIGH and CRITICAL findings block while all other findings stay visible', () => {
    const findings = [
        { PkgName: 'high', VulnerabilityID: 'HIGH-1', Severity: 'HIGH', FixedVersion: '2.0.0' },
        { PkgName: 'critical', VulnerabilityID: 'CRITICAL-1', Severity: 'CRITICAL', FixedVersion: '2.0.0' },
        { PkgName: 'unfixed', VulnerabilityID: 'HIGH-2', Severity: 'HIGH' },
        { PkgName: 'medium', VulnerabilityID: 'MEDIUM-1', Severity: 'MEDIUM', FixedVersion: '2.0.0' },
    ];
    const result = runReport(scan(findings));
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.output, 'blocking_count=2\n');
    assert.match(result.summary, /HIGH-2/);
    assert.match(result.summary, /Findings without a fix: \*\*1\*\*/);
    assert.match(result.summary, /\| MEDIUM \| 1 \| 1 \|/);
});

test('a scan with no package inventory cannot masquerade as clean', () => {
    const result = runReport({ Metadata: { OS: { Family: 'debian' } }, Results: [] });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /must inventory both/);
    assert.equal(result.output, '');
});

test('missing application library coverage fails closed', () => {
    const report = scan();
    report.Results.pop();
    const result = runReport(report);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /must inventory both/);
});

test('a malformed scanner result cannot produce a passing gate output', () => {
    const result = runReport({});
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /did not produce a results array/);
    assert.equal(result.output, '');
});
