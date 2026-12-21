import { escapeSearchRegex, buildSafeSearchRegex } from '../transactionSearch';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

const escaped = escapeSearchRegex('amount+(USD)?[1]*');
assert(escaped === 'amount\\+\\(USD\\)\\?\\[1\\]\\*', 'escapes regex metacharacters');

const regex = buildSafeSearchRegex('TXN-100.[USD]');
assert(regex !== null, 'builds regex for non-empty query');
assert(regex!.test('Payment TXN-100.[USD] settled'), 'matches literal metacharacters');
assert(!regex!.test('Payment TXN-100XUSD settled'), 'does not treat unescaped brackets as character class');
assert(buildSafeSearchRegex('   ') === null, 'returns null for blank query');
console.log('transactionSearch tests passed');
