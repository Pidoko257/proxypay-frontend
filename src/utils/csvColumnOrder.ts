export const CANONICAL_EXPORT_COLUMNS = [
  'id',
  'timestamp',
  'provider',
  'amount',
  'currency',
  'status',
  'reference',
] as const;

export type ExportColumn = (typeof CANONICAL_EXPORT_COLUMNS)[number];

export function orderCsvColumns(columns: readonly string[]): string[] {
  const canonicalIndex = new Map<string, number>(
    CANONICAL_EXPORT_COLUMNS.map((col, idx) => [col, idx]),
  );
  return [...new Set(columns)].sort((a, b) => {
    const idxA = canonicalIndex.get(a);
    const idxB = canonicalIndex.get(b);
    if (idxA !== undefined && idxB !== undefined) return idxA - idxB;
    if (idxA !== undefined) return -1;
    if (idxB !== undefined) return 1;
    return a.localeCompare(b);
  });
}

export function normalizeConfidenceScore(rawScore: number): number {
  if (!Number.isFinite(rawScore)) return 0;
  const clamped = Math.max(0, Math.min(1, rawScore > 1 && rawScore <= 100 ? rawScore / 100 : rawScore));
  return Math.round(clamped * 1000) / 1000;
}
