import { normalizeConfidenceScore, orderCsvColumns } from '../csvColumnOrder';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

const ordered = orderCsvColumns(['status', 'custom_note', 'id', 'amount', 'id']);
assert(JSON.stringify(ordered) === JSON.stringify(['id', 'amount', 'status', 'custom_note']), 'orders canonical columns deterministically');
assert(normalizeConfidenceScore(87.5) === 0.875, 'normalizes percentage score to 0..1');
assert(normalizeConfidenceScore(0.92345) === 0.923, 'rounds unit score to 3 decimal places');
assert(normalizeConfidenceScore(-1) === 0, 'clamps negative scores to 0');
console.log('csvColumnOrder tests passed');
