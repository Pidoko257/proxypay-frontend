import {
  normalizeMobileMoneyReference,
  validateSettlementAfterTransaction,
} from '../settlementValidation';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

assert(normalizeMobileMoneyReference('') === null, 'empty string normalizes to null');
assert(normalizeMobileMoneyReference('  MM-123  ') === 'MM-123', 'trims valid reference');

assert(
  validateSettlementAfterTransaction('2026-06-10T10:00:00Z', '2026-06-10T12:00:00Z').valid === true,
  'accepts settlement after transaction'
);
assert(
  validateSettlementAfterTransaction('2026-06-10T10:00:00Z', '2026-06-09T10:00:00Z').valid === false,
  'rejects settlement before transaction'
);
console.log('settlementValidation tests passed');
