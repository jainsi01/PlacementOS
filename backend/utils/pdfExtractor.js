import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { AppError } from './AppError.js';

function decodePdfLiteralStrings(chunk) {
  const tokens = [];
  let i = 0;
  while (i < chunk.length) {
    if (chunk[i] === '(') {
      let depth = 1;
      let current = '';
      i += 1;
      while (i < chunk.length && depth > 0) {
        const ch = chunk[i];
        if (ch === '\\' && i + 1 < chunk.length) {
          const next = chunk[i + 1];
          if (next === 'n') current += '\n';
          else if (next === 'r') current += '\r';
          else if (next === 't') current += '\t';
          else current += next;
          i += 2;
          continue;
        }
        if (ch === '(') depth += 1;
        else if (ch === ')') {
          depth -= 1;
          if (depth === 0) {
            i += 1;
            break;
          }
        }
        current += ch;
        i += 1;
      }
      if (current.trim()) tokens.push(current);
    } else {
      i += 1;
    }
  }
  return tokens.join(' ');
}

function extractTextFromPdfStreamText(raw) {
  const blocks = raw.match(/BT[\s\S]*?ET/g) || [];
  if (blocks.length > 0) {
    const pieces = blocks.map((block) => decodePdfLiteralStrings(block)).filter(Boolean);
    if (pieces.length) return pieces.join(' ');
  }
  return decodePdfLiteralStrings(raw);
}

export function extractPdfTextAndHash(pdfBuffer) {
  if (!Buffer.isBuffer(pdfBuffer) || pdfBuffer.length < 8) {
    throw new AppError('Uploaded file is empty or corrupted.', 400, 'INVALID_PDF');
  }

  if (pdfBuffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new AppError('File signature is not a valid PDF document.', 400, 'INVALID_FILE_TYPE');
  }

  const rawLatin = pdfBuffer.toString('latin1');
  const extractedSegments = [extractTextFromPdfStreamText(rawLatin)];

  // Inspect FlateDecode compressed object streams
  let searchOffset = 0;
  while (searchOffset < pdfBuffer.length) {
    const streamToken = pdfBuffer.indexOf('stream', searchOffset, 'latin1');
    if (streamToken === -1) break;

    let dataStart = streamToken + 6;
    if (pdfBuffer[dataStart] === 0x0d && pdfBuffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (pdfBuffer[dataStart] === 0x0a || pdfBuffer[dataStart] === 0x0d) dataStart += 1;

    const endStream = pdfBuffer.indexOf('endstream', dataStart, 'latin1');
    if (endStream === -1) break;

    const slice = pdfBuffer.subarray(dataStart, endStream);
    try {
      const inflated = zlib.inflateSync(slice).toString('utf8');
      const segmentText = extractTextFromPdfStreamText(inflated);
      if (segmentText.trim()) extractedSegments.push(segmentText);
    } catch {
      // Non-Flate or binary image stream; ignore safely
    }
    searchOffset = endStream + 9;
  }

  const normalized = extractedSegments
    .join(' ')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (normalized.length < 40) {
    throw new AppError(
      'Unable to extract readable text from this PDF. Please upload a text-selectable PDF resume (not an image-only scan).',
      422,
      'UNPROCESSABLE_PDF'
    );
  }

  const extractedText = normalized.slice(0, 30000);
  const extractedTextHash = crypto.createHash('sha256').update(extractedText).digest('hex');

  return { extractedText, extractedTextHash };
}
