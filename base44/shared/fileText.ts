// Reading text out of an uploaded file for the rule engine.
//
// Only plain-text files are read: their bytes are the text. A PDF, Office
// document or image holds its text in a binary format, which needs a separate
// extraction step; this scanner sends nothing to an AI model, so those files
// are reported as unreadable rather than guessed at.

const TEXTUAL_CONTENT_RE = /text\/|json|csv|markdown|xml|rtf/i;

const PLAIN_TEXT_EXTENSIONS = [
  'txt', 'text', 'md', 'markdown', 'csv', 'tsv', 'json', 'html', 'htm',
  'xml', 'rtf', 'log', 'yml', 'yaml', 'js', 'ts', 'css', 'ini', 'srt', 'vtt'
];

/** True when the file is not plain text, so its contents cannot be read here. */
export function looksBinary(contentType, fileName) {
  const ct = String(contentType || '').toLowerCase();
  if (ct) return !TEXTUAL_CONTENT_RE.test(ct);
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  return !PLAIN_TEXT_EXTENSIONS.includes(ext);
}