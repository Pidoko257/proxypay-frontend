export function buildDatedExportFilename(
  prefix: string,
  extension: 'csv' | 'json' = 'csv',
  date: Date = new Date(),
): string {
  const safePrefix = prefix
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'export';
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${safePrefix}-${y}-${m}-${d}.${extension}`;
}
