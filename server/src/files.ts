import express, { type Request } from 'express';
import { HttpError } from './errors.js';

/** Types acceptés, reconnus aux premiers octets du fichier et non au type annoncé. */
const TYPES: { extension: string; mime: string; magic: number[] }[] = [
  { extension: 'pdf', mime: 'application/pdf', magic: [0x25, 0x50, 0x44, 0x46] },
  { extension: 'jpg', mime: 'image/jpeg', magic: [0xff, 0xd8, 0xff] },
  { extension: 'png', mime: 'image/png', magic: [0x89, 0x50, 0x4e, 0x47] },
];

export const detectType = (content: Buffer) => TYPES.find((t) => t.magic.every((byte, i) => content[i] === byte));

/** Lit le fichier envoyé tel quel dans le corps de la requête. */
export const fileBody = express.raw({ type: () => true, limit: 2 * 1024 * 1024 });

function decodeHeader(header: string | undefined): string {
  try { return decodeURIComponent(header ?? ''); } catch { return ''; }
}

/** Fichier reçu par `fileBody`, nommé par l'en-tête X-Nom-Fichier. */
export function receivedFile(req: Request): { name: string; mime: string; content: Buffer } {
  const name = decodeHeader(req.get('X-Nom-Fichier')).replace(/[\p{Cc}\/\\]/gu, '').trim();
  if (!name || name.length > 150) throw new HttpError(400, 'Nom de fichier invalide.');
  const content: unknown = req.body;
  const type = Buffer.isBuffer(content) ? detectType(content) : undefined;
  if (!type) throw new HttpError(400, 'Formats acceptés : PDF, JPEG ou PNG.');
  return { name, mime: type.mime, content: content as Buffer };
}
