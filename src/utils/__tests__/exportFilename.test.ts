import { buildDatedExportFilename } from '../exportFilename';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

const dt = new Date('2026-08-05T15:30:00Z');
assert(
  buildDatedExportFilename('Transactions Report', 'csv', dt) === 'transactions-report-2026-08-05.csv',
  'includes UTC YYYY-MM-DD date in filename'
);
assert(
  buildDatedExportFilename('  ', 'json', dt) === 'export-2026-08-05.json',
  'falls back to export prefix when empty'
);
console.log('exportFilename tests passed');
