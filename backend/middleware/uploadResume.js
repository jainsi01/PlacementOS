import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

function parseHeadersBlock(rawHeader) {
  const headers = {};
  for (const line of rawHeader.split('\r\n')) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      headers[line.slice(0, idx).trim().toLowerCase()] = line.slice(idx + 1).trim();
    }
  }
  return headers;
}

export function uploadResumeMiddleware(req, res, next) {
  const contentType = req.headers['content-type'] || '';
  const boundaryMatch = contentType.match(/multipart\/form-data;\s*boundary=(?:"([^"]+)"|([^;\s]+))/i);
  if (!boundaryMatch) {
    return next(
      new AppError('Request must use multipart/form-data with a PDF file field named "resume".', 400, 'INVALID_CONTENT_TYPE')
    );
  }

  const boundary = boundaryMatch[1] || boundaryMatch[2];
  const maxBytes = Math.round((env.MAX_RESUME_SIZE_MB || 5) * 1024 * 1024);
  const chunks = [];
  let totalBytes = 0;
  let aborted = false;

  req.on('data', (chunk) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > maxBytes + 64 * 1024) {
      aborted = true;
      res.setHeader('Connection', 'close');
      req.resume();
      return next(
        new AppError(`Resume PDF exceeds the ${env.MAX_RESUME_SIZE_MB} MB limit.`, 413, 'FILE_TOO_LARGE')
      );
    }
    chunks.push(chunk);
  });

  req.on('error', (err) => {
    if (!aborted) next(err);
  });

  req.on('end', () => {
    if (aborted) return;
    try {
      const bodyBuffer = Buffer.concat(chunks);
      const boundaryBuf = Buffer.from(`--${boundary}`);
      const fields = {};
      let fileInfo = null;

      let pos = bodyBuffer.indexOf(boundaryBuf);
      while (pos !== -1) {
        const partStart = pos + boundaryBuf.length;
        if (bodyBuffer.subarray(partStart, partStart + 2).toString('ascii') === '--') break;

        const headerStart =
          bodyBuffer[partStart] === 0x0d && bodyBuffer[partStart + 1] === 0x0a
            ? partStart + 2
            : partStart;
        const headerEnd = bodyBuffer.indexOf('\r\n\r\n', headerStart, 'latin1');
        if (headerEnd === -1) break;

        const headers = parseHeadersBlock(bodyBuffer.subarray(headerStart, headerEnd).toString('utf8'));
        const contentStart = headerEnd + 4;
        const nextBoundary = bodyBuffer.indexOf(boundaryBuf, contentStart);
        if (nextBoundary === -1) break;

        let contentEnd = nextBoundary;
        if (bodyBuffer[contentEnd - 2] === 0x0d && bodyBuffer[contentEnd - 1] === 0x0a) {
          contentEnd -= 2;
        }

        const disp = headers['content-disposition'] || '';
        const nameMatch = disp.match(/name="([^"]+)"/i);
        const filenameMatch = disp.match(/filename="([^"]*)"/i);
        const fieldName = nameMatch?.[1];

        if (fieldName && filenameMatch) {
          const fileBuffer = bodyBuffer.subarray(contentStart, contentEnd);
          if (fileBuffer.length > maxBytes) {
            return next(
              new AppError(`Resume PDF exceeds the ${env.MAX_RESUME_SIZE_MB} MB limit.`, 413, 'FILE_TOO_LARGE')
            );
          }
          if (fieldName === 'resume') {
            fileInfo = {
              fieldname: fieldName,
              originalname: filenameMatch[1] || 'resume.pdf',
              mimetype: (headers['content-type'] || '').toLowerCase(),
              size: fileBuffer.length,
              buffer: fileBuffer,
            };
          }
        } else if (fieldName) {
          fields[fieldName] = bodyBuffer.subarray(contentStart, contentEnd).toString('utf8').trim();
        }

        pos = nextBoundary;
      }

      if (!fileInfo || fileInfo.size === 0) {
        return next(new AppError('Please attach a PDF file in the "resume" field.', 400, 'MISSING_FILE'));
      }

      const cleanMime = String(fileInfo.mimetype || '').split(';')[0].trim().toLowerCase();
      if (cleanMime !== 'application/pdf') {
        return next(new AppError('Only application/pdf files are accepted.', 400, 'INVALID_FILE_TYPE'));
      }

      if (fileInfo.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
        return next(new AppError('Uploaded file does not have a valid %PDF- header.', 400, 'INVALID_FILE_TYPE'));
      }

      req.file = fileInfo;
      req.body = fields;
      return next();
    } catch (err) {
      return next(err);
    }
  });
}
