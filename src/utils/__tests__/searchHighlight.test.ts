import { splitSearchHighlights } from '../searchHighlight';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`Assertion failed: ${msg}`);
}

const segments = splitSearchHighlights('Fee [USD] + Tax', '[USD]');
assert(
  JSON.stringify(segments) ===
    JSON.stringify([
      { text: 'Fee ', matched: false },
      { text: '[USD]', matched: true },
      { text: ' + Tax', matched: false },
    ]),
  'highlights literal special-character queries safely'
);
console.log('searchHighlight tests passed');
