#!/usr/bin/env node

import { appendFileSync, readFileSync } from 'node:fs';

const [reportPath, imageRef, mode = 'release', baselinePath] = process.argv.slice(2);
if (!reportPath || !imageRef || !['release', 'scheduled'].includes(mode)) {
    throw new Error('Usage: node scripts/ci/report-image-security.mjs <report.json> <image-ref> [release|scheduled] [baseline.json]');
}

function readReport(path) {
    const report = JSON.parse(readFileSync(path, 'utf8'));
    const results = report.Results;
    if (!Array.isArray(results)) {
        throw new Error(`Image scan did not produce a results array in ${path}`);
    }

    const packageCount = (kind) => results
        .filter(result => result.Class === kind && Array.isArray(result.Packages))
        .reduce((count, result) => count + result.Packages.length, 0);
    const osPackages = packageCount('os-pkgs');
    const libraryPackages = packageCount('lang-pkgs');
    if (!report.Metadata?.OS?.Family || osPackages === 0 || libraryPackages === 0) {
        throw new Error(`Image scan must inventory both OS packages and application libraries in ${path}`);
    }

    const findings = results.flatMap(result => (result.Vulnerabilities ?? []).map(finding => ({
        ...finding,
        key: JSON.stringify([result.Class, result.Type, finding.PkgName, finding.PkgPath ?? '', finding.VulnerabilityID]),
    })));
    return { findings, osPackages, libraryPackages };
}

const severities = ['UNKNOWN', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
const hasFix = finding => typeof finding.FixedVersion === 'string' && finding.FixedVersion.trim() !== '';
const isHighSeverity = finding => ['HIGH', 'CRITICAL'].includes(finding.Severity);
const severityRank = finding => severities.indexOf(finding.Severity);

function changedFindings(findings, previousFindings) {
    const previousByKey = new Map();
    for (const finding of previousFindings) {
        const state = previousByKey.get(finding.key);
        previousByKey.set(finding.key, {
            rank: Math.max(state?.rank ?? 0, severityRank(finding)),
            fixAvailable: state?.fixAvailable || hasFix(finding),
        });
    }

    const changed = [];
    for (const finding of findings) {
        const previous = previousByKey.get(finding.key);
        const reasons = [];
        if (!previous && isHighSeverity(finding)) reasons.push('New finding');
        if (previous && isHighSeverity(finding) && severityRank(finding) > previous.rank) reasons.push('Severity increased');
        if (previous && !previous.fixAvailable && hasFix(finding)) reasons.push('Fix available');
        if (reasons.length > 0) changed.push({ ...finding, change: reasons.join(', ') });
    }
    return changed;
}

const { findings, osPackages, libraryPackages } = readReport(reportPath);
const blockers = findings.filter(finding => isHighSeverity(finding) && hasFix(finding));
const unfixed = findings.filter(finding => !hasFix(finding));
const scheduled = mode === 'scheduled';
const previousFindings = scheduled && baselinePath ? readReport(baselinePath).findings : [];
const detailedFindings = scheduled ? changedFindings(findings, previousFindings) : findings.filter(isHighSeverity);
const escape = value => String(value ?? '').replace(/[|\r\n`<>]/g, ' ');
const lines = [
    '### Docker image vulnerability scan',
    '',
    `Image: ${escape(imageRef)}`,
    '',
    `Inventoried ${osPackages} OS packages and ${libraryPackages} application libraries.`,
    '',
    '| Severity | Findings | With a fix |',
    '| --- | ---: | ---: |',
    ...severities.toReversed().map(severity => {
        const matches = findings.filter(finding => finding.Severity === severity);
        return `| ${severity} | ${matches.length} | ${matches.filter(hasFix).length} |`;
    }),
    '',
    scheduled
        ? `Scheduled alerts: **${detailedFindings.length}** (new or escalated HIGH/CRITICAL findings or newly available fixes).`
        : `Blocking findings: **${blockers.length}** (HIGH/CRITICAL with a published fix).`,
    `Findings without a fix: **${unfixed.length}**. See the full JSON and SARIF reports.`,
    '',
];

if (scheduled && !baselinePath) {
    lines.push('No previous scheduled report was available. Current HIGH/CRITICAL findings are recorded as newly observed.', '');
}
if (detailedFindings.length > 0) {
    lines.push(
        `| Package | Advisory | Installed | Fixed |${scheduled ? ' Change |' : ''}`,
        `| --- | --- | --- | --- |${scheduled ? ' --- |' : ''}`,
        ...detailedFindings.slice(0, 40).map(finding => {
            const columns = [finding.PkgName, finding.VulnerabilityID, finding.InstalledVersion, finding.FixedVersion || 'Not available'];
            if (scheduled) columns.push(finding.change);
            return `| ${columns.map(escape).join(' | ')} |`;
        }),
        '',
    );
    if (detailedFindings.length > 40) {
        lines.push('The table shows the first 40 findings selected for this summary. Download the report artifact for all findings.', '');
    }
}

console.log(lines.join('\n'));
if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}
if (process.env.GITHUB_OUTPUT) {
    const output = scheduled ? `alert_count=${detailedFindings.length}` : `blocking_count=${blockers.length}`;
    appendFileSync(process.env.GITHUB_OUTPUT, `${output}\n`);
}
