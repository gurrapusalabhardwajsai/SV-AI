import crypto from 'node:crypto';
import path from 'node:path';
import mammoth from 'mammoth';
import * as XLSX from 'xlsx';
import type { Attachment } from '../src/types.ts';

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_EXTRACTED_CHARS = 180_000;

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif']);
const TEXT_EXTS = new Set([
  '.txt',
  '.md',
  '.markdown',
  '.csv',
  '.tsv',
  '.json',
  '.xml',
  '.yaml',
  '.yml',
  '.html',
  '.htm',
  '.css',
  '.js',
  '.jsx',
  '.ts',
  '.tsx',
  '.py',
  '.java',
  '.c',
  '.cpp',
  '.h',
  '.cs',
  '.go',
  '.rs',
  '.sql',
  '.sh',
  '.log',
]);

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf',
};

function sanitizeFilename(rawName: string): string {
  return path.basename(rawName).replace(/[^\w.\- ()]/g, '_').slice(0, 120) || 'attachment';
}

function clampText(text: string): { text: string; truncated: boolean } {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (normalized.length <= MAX_EXTRACTED_CHARS) {
    return { text: normalized, truncated: false };
  }
  return {
    text: normalized.slice(0, MAX_EXTRACTED_CHARS),
    truncated: true,
  };
}

export class FileProcessingError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function processUploadedFile(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): Promise<Attachment> {
  if (!file || !file.buffer) {
    throw new FileProcessingError('No file data received.', 400);
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new FileProcessingError(
      `File exceeds the ${(MAX_UPLOAD_BYTES / (1024 * 1024)).toFixed(0)} MB limit.`,
      413
    );
  }

  const safeName = sanitizeFilename(file.originalname);
  const ext = path.extname(safeName).toLowerCase();
  const id = crypto.randomUUID();

  // Images -> base64 inline for Gemini vision
  if (IMAGE_EXTS.has(ext) || file.mimetype.startsWith('image/')) {
    const allowedMime = MIME_MAP[ext] || (['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.mimetype) ? file.mimetype : '');
    if (!allowedMime) {
      throw new FileProcessingError(`Unsupported image format (${ext || file.mimetype}). Use PNG, JPG, WebP, or GIF.`, 415);
    }
    return {
      id,
      name: safeName,
      mimeType: allowedMime,
      size: file.size,
      kind: 'image',
      dataBase64: file.buffer.toString('base64'),
    };
  }

  // PDF -> native Gemini document block
  if (ext === '.pdf' || file.mimetype === 'application/pdf') {
    return {
      id,
      name: safeName,
      mimeType: 'application/pdf',
      size: file.size,
      kind: 'pdf',
      dataBase64: file.buffer.toString('base64'),
    };
  }

  // Legacy binary .doc is not reliably supported by pure JS extractors
  if (ext === '.doc' || file.mimetype === 'application/msword') {
    throw new FileProcessingError(
      'Legacy binary .doc files cannot be parsed directly here. Please save or export the document as .docx or .pdf and upload again.',
      415
    );
  }

  // DOCX -> mammoth real extraction
  if (
    ext === '.docx' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      const { text, truncated } = clampText(result.value || '');
      if (!text) {
        throw new FileProcessingError('This DOCX file appears to contain no readable text.', 422);
      }
      return {
        id,
        name: safeName,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        size: file.size,
        kind: 'text',
        extractedText: text,
        truncated,
      };
    } catch (err) {
      if (err instanceof FileProcessingError) throw err;
      throw new FileProcessingError('Unable to read this DOCX document. It may be corrupted or password-protected.', 422);
    }
  }

  // XLSX / XLS -> real sheet-by-sheet CSV extraction
  if (
    ext === '.xlsx' ||
    ext === '.xls' ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    file.mimetype === 'application/vnd.ms-excel'
  ) {
    try {
      const workbook = XLSX.read(file.buffer, {
        type: 'buffer',
        cellFormula: false,
        cellHTML: false,
        cellStyles: false,
        cellDates: true,
        sheetRows: 5000,
      });
      const sheetSections: string[] = [];
      for (const sheetName of workbook.SheetNames.slice(0, 12)) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        const csv = XLSX.utils.sheet_to_csv(sheet).trim();
        if (csv) {
          sheetSections.push(`### Sheet: ${sheetName}\n${csv}`);
        }
      }
      const { text, truncated } = clampText(sheetSections.join('\n\n'));
      if (!text) {
        throw new FileProcessingError('This spreadsheet contains no readable cell values.', 422);
      }
      return {
        id,
        name: safeName,
        mimeType: file.mimetype || 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        size: file.size,
        kind: 'text',
        extractedText: text,
        pageCountHint: `${workbook.SheetNames.length} sheet${workbook.SheetNames.length === 1 ? '' : 's'}`,
        truncated,
      };
    } catch (err) {
      if (err instanceof FileProcessingError) throw err;
      throw new FileProcessingError('Unable to parse this spreadsheet. Make sure it is a valid, unencrypted XLSX/XLS file.', 422);
    }
  }

  // Plain text, CSV, JSON, Markdown, and source code files
  if (TEXT_EXTS.has(ext) || file.mimetype.startsWith('text/')) {
    const rawText = file.buffer.toString('utf-8');
    const { text, truncated } = clampText(rawText);
    if (!text) {
      throw new FileProcessingError('This text file is empty.', 422);
    }
    return {
      id,
      name: safeName,
      mimeType: file.mimetype || 'text/plain',
      size: file.size,
      kind: 'text',
      extractedText: text,
      truncated,
    };
  }

  throw new FileProcessingError(
    `Unsupported file type "${ext || file.mimetype}". Supported formats: PDF, DOCX, TXT, CSV, XLSX, XLS, JSON, Markdown, code files, and PNG/JPG/WebP/GIF images.`,
    415
  );
}
