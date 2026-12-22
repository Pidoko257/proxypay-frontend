import { getAccessibleStatusIndicator } from '../statusAccessibility';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

const completed = getAccessibleStatusIndicator('completed');
const failed = getAccessibleStatusIndicator('failed');
assert(completed.symbol !== failed.symbol, 'distinct symbols for color-blind accessibility');
assert(completed.pattern !== failed.pattern, 'distinct patterns for color-blind accessibility');
console.log('statusAccessibility tests passed');
