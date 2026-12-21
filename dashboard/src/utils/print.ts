export interface PrintOptions {
  documentStyles?: string;
  documentTitle?: string;
}

/**
 * Opens a new window, writes the provided content into it as plain text,
 * and triggers the browser print dialog.
 *
 * Content is assigned via textContent, never innerHTML: callers pass
 * API-derived strings, and rendering them as HTML would be an XSS sink.
 * Callers that need formatted print output should build it with escaped
 * values (see services/print.ts) instead of passing raw HTML here.
 */
export function openPrintWindow(
  content: string,
  options: PrintOptions = {},
): Window | null {
  const { documentStyles, documentTitle } = options;

  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    return null;
  }

  const doc = printWindow.document;

  doc.open();
  doc.write('<!DOCTYPE html><html><head></head><body></body></html>');
  doc.close();

  if (documentTitle) {
    doc.title = documentTitle;
  }

  if (documentStyles) {
    const styleElement = doc.createElement('style');
    styleElement.textContent = documentStyles;
    (doc.head ?? doc.documentElement).appendChild(styleElement);
  }

  doc.body.textContent = content;
  doc.body.style.whiteSpace = 'pre-wrap';

  printWindow.focus();
  printWindow.print();

  return printWindow;
}
