export function normalizeMobileMoneyReference(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function validateSettlementAfterTransaction(
  transactionDateInput: string | number | Date,
  settlementDateInput: string | number | Date,
): { valid: boolean; error: string | null } {
  const txMs = new Date(transactionDateInput).getTime();
  const settleMs = new Date(settlementDateInput).getTime();
  if (!Number.isFinite(txMs) || !Number.isFinite(settleMs)) {
    return { valid: false, error: 'Both transaction and settlement dates must be valid' };
  }
  if (settleMs < txMs) {
    return { valid: false, error: 'Settlement date cannot be before transaction date' };
  }
  return { valid: true, error: null };
}
