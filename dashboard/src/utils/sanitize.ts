/**
 * Sanitization helpers for API-provided strings rendered in modals/drawers.
 *
 * React already escapes text children, so these helpers are defense in
 * depth: they strip executable markup from API responses before display,
 * and provide HTML escaping for the places that must build an HTML string
 * (print/report windows). API data must never reach innerHTML /
 * document.write unescaped.
 */

const ENTITY_MAP: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
  '/': '&#x2F;',
};

/** Escapes HTML special characters so a string is safe inside HTML markup. */
export function escapeHtml(text: unknown): string {
  if (text === null || text === undefined) return '';
  return String(text).replace(/[&<>"'/]/g, (char) => ENTITY_MAP[char] || char);
}

const DANGEROUS_BLOCK_PATTERN =
  /<(script|iframe|object|style|form|math|svg)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const DANGEROUS_TAG_PATTERN = /<\/?(script|iframe|embed|object|link|meta|base|form|input|button)\b[^>]*>/gi;
const EVENT_HANDLER_PATTERN = /\bon\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi;
const JAVASCRIPT_URL_PATTERN = /\b(?:href|src|xlink:href)\s*=\s*("[^"]*javascript:[^"]*"|'[^']*javascript:[^']*'|javascript:[^\s>]+)/gi;

/**
 * Strips executable markup (script/iframe/object/style blocks, dangerous
 * tags, inline event handlers and javascript: URLs) from an API-provided
 * string before it is rendered as text in a modal or drawer. Ordinary
 * text, punctuation and JSON are preserved.
 */
export function sanitizeApiText(text: unknown): string {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(DANGEROUS_BLOCK_PATTERN, '')
    .replace(DANGEROUS_TAG_PATTERN, '')
    .replace(EVENT_HANDLER_PATTERN, '')
    .replace(JAVASCRIPT_URL_PATTERN, '');
}

/**
 * Reduces an API-provided value to a single safe CSS class token, so a
 * status such as `settled" onclick="...` cannot break out of a class
 * attribute or inject extra classes.
 */
export function safeClassToken(text: unknown): string {
  const token = String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return token || 'unknown';
}
