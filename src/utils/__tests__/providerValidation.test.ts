import { validateProviderName } from '../providerValidation';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

assert(validateProviderName(' Paystack ').provider === 'paystack', 'normalizes allowlisted provider');
assert(validateProviderName('unknown_gateway').valid === false, 'rejects arbitrary provider strings');
console.log('providerValidation tests passed');
