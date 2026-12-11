// Reading text out of an uploaded file for the rule engine.
//
// Plain-text files are read directly. PDFs, Office documents and images are
// transcribed first with one extraction call, and the SAME deterministic rule
// engine then scores the recovered text. The extraction step only reads the
// file; it never decides the verdict and never sees a score.

const TEXTUAL_CONTENT_RE = /text\/|json|csv|markdown|xml|rtf/i;

const PLAIN_TEXT_EXTENSIONS = [
  'txt', 'text', 'md', 'markdown', 'csv', 'tsv', 'json', 'html', 'htm',
  'xml', 'rtf', 'log', 'yml', 'yaml', 'js', 'ts', 'css', 'ini', 'srt', 'vtt'
];

export const MAX_TRANSCRIBED_CHARS = 20000;

/** True when the file has to be transcribed before the rule engine can read it. */
export function looksBinary(contentType, fileName) {
  const ct = String(contentType || '').toLowerCase();
  if (ct) return !TEXTUAL_CONTENT_RE.test(ct);
  const ext = String(fileName || '').split('.').pop().toLowerCase();
  return !PLAIN_TEXT_EXTENSIONS.includes(ext);
}

/** Recovers the readable text of a PDF, office document, image or screenshot. */
export async function transcribeUploadedFile(base44, fileUrl, fileName) {
  const prompt =
    `Read the attached file "${fileName}" and transcribe every piece of readable text in it exactly as written, ` +
    'in reading order: headings, body text, form labels, button text, links, sender names, email addresses, ' +
    'phone numbers, amounts and reference numbers. Keep the original wording and spelling. ' +
    'Do not summarise, translate, correct, reorder or explain anything. ' +
    'If the file contains no readable text at all, return an empty string in the text field.';
  const res = await base44.asServiceRole.integrations.Core.InvokeLLM({
    prompt,
    file_urls: [fileUrl],
    response_json_schema: {
      type: 'object',
      properties: { text: { type: 'string' } },
      required: ['text']
    }
  });
  const text = typeof res === 'string' ? res : (res && res.text) || '';
  return String(text).trim().slice(0, MAX_TRANSCRIBED_CHARS);
}