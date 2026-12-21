/**
 * Tests for Issue #1105 — API/config strings must be sanitized before
 * being rendered into the generated report window (document.write).
 */
import { buildReportHTML } from '../ComplianceReport';

describe('buildReportHTML sanitization (#1105)', () => {
  const config = {
    orgName: '<script>alert(1)</script>Acme',
    dateFrom: '2026-01-01',
    dateTo: '2026-01-31',
    retentionNotes: '<img src="x" onerror="alert(1)">Keep records',
    controls: [{ id: 'c1', name: '<svg onload="alert(1)">MFA', passed: true }],
    customSections: [
      { id: 's1', title: '<iframe src="https://evil.example"></iframe>Notes', content: 'a & b < c' },
    ],
  };

  it('escapes organization, retention notes, controls and custom sections', () => {
    const html = buildReportHTML(config, 'RPT-1');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('onerror="alert(1)"');
    expect(html).not.toContain('<svg onload=');
    expect(html).not.toContain('<iframe src=');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('a &amp; b &lt; c');
  });

  it('still renders the report structure', () => {
    const html = buildReportHTML(config, 'RPT-1');
    expect(html).toContain('ProxyPay Compliance Report');
    expect(html).toContain('Transaction Audit Trail');
  });
});
