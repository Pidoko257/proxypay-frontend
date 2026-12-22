export type TransactionStatus = 'completed' | 'pending' | 'failed' | 'reversed';

export interface AccessibleStatusIndicator {
  label: string;
  symbol: string;
  pattern: 'solid' | 'striped' | 'cross' | 'outline';
  ariaLabel: string;
}

const STATUS_MAP: Record<TransactionStatus, AccessibleStatusIndicator> = {
  completed: {
    label: 'Completed',
    symbol: '✓',
    pattern: 'solid',
    ariaLabel: 'Status: Completed',
  },
  pending: {
    label: 'Pending',
    symbol: '◔',
    pattern: 'striped',
    ariaLabel: 'Status: Pending',
  },
  failed: {
    label: 'Failed',
    symbol: '✕',
    pattern: 'cross',
    ariaLabel: 'Status: Failed',
  },
  reversed: {
    label: 'Reversed',
    symbol: '↺',
    pattern: 'outline',
    ariaLabel: 'Status: Reversed',
  },
};

export function getAccessibleStatusIndicator(status: TransactionStatus): AccessibleStatusIndicator {
  return STATUS_MAP[status];
}
