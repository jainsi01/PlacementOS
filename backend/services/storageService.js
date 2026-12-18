import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOADS_ROOT = path.resolve(__dirname, '..', 'uploads');

function resolveSafePath(storageKey) {
  const normalized = String(storageKey || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const fullPath = path.resolve(UPLOADS_ROOT, normalized);
  if (!fullPath.startsWith(UPLOADS_ROOT + path.sep)) {
    throw new Error('Invalid storage path traversal attempt.');
  }
  return fullPath;
}

export async function saveResumePdf({ studentId, buffer }) {
  const safeStudentDir = String(studentId).replace(/[^a-f0-9]/gi, '');
  const fileKey = `${safeStudentDir}/${crypto.randomUUID()}.pdf`;
  const targetPath = resolveSafePath(fileKey);

  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, buffer);

  return fileKey;
}

export async function readResumePdf(storageKey) {
  const targetPath = resolveSafePath(storageKey);
  return fs.readFile(targetPath);
}

export async function deleteResumePdf(storageKey) {
  try {
    const targetPath = resolveSafePath(storageKey);
    await fs.unlink(targetPath);
  } catch (err) {
    if (err?.code !== 'ENOENT') {
      throw err;
    }
  }
}
