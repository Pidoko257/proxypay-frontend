export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export function escapeHighlightPattern(query: string): string {
  return query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitSearchHighlights(text: string, query: string): HighlightSegment[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return [{ text, matched: false }];
  }
  const regex = new RegExp(`(${escapeHighlightPattern(trimmed)})`, 'gi');
  return text
    .split(regex)
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: part.toLowerCase() === trimmed.toLowerCase(),
    }));
}
