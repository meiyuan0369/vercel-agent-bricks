import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import type Database from 'better-sqlite3';

export type Asset = {
  id: string;
  relative_path: string;
  mime_type: string;
  byte_size: number;
  filename: string;
  created_at: string;
};
export type AssetOwner = { type: string; id: string; sessionId?: string };
export type AssetReference = {
  $attachment: string;
  encoding: 'base64' | 'data-url' | 'bytes';
  mediaType: string;
};
const safeId = /^[a-f0-9]{64}$/;
const secrets = /^(api[_-]?key|authorization|access[_-]?token|refresh[_-]?token|password)$/i;

function mediaType(bytes: Buffer, declared: string) {
  if (bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return 'image/png';
  if (bytes.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return 'image/jpeg';
  if (/^GIF8[79]a/.test(bytes.subarray(0, 6).toString('ascii'))) return 'image/gif';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP')
    return 'image/webp';
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  return /^(text\/plain|application\/json|application\/octet-stream|application\/zip)$/.test(
    declared,
  )
    ? declared
    : 'application/octet-stream';
}

export class AttachmentStore {
  constructor(db: Database.Database, directory: string) {
    this.db = db;
    this.directory = directory;
  }
  private db: Database.Database;
  private directory: string;

  put(bytes: Buffer, declared: string, filename: string, owner: AssetOwner, fieldPath = ''): Asset {
    const id = createHash('sha256').update(bytes).digest('hex');
    const mime = mediaType(bytes, declared);
    const suffix =
      (
        {
          'image/png': 'png',
          'image/jpeg': 'jpg',
          'image/webp': 'webp',
          'image/gif': 'gif',
          'application/pdf': 'pdf',
        } as Record<string, string>
      )[mime] ?? 'bin';
    const relative = `attachments/${id.slice(0, 2)}/${id}.${suffix}`;
    const target = resolve(this.directory, relative);
    if (!existsSync(target)) {
      mkdirSync(dirname(target), { recursive: true });
      const temporary = `${target}.${randomUUID()}.tmp`;
      writeFileSync(temporary, bytes, { flag: 'wx' });
      renameSync(temporary, target);
    }
    this.db
      .prepare('INSERT OR IGNORE INTO attachments VALUES (?,?,?,?,?,?)')
      .run(
        id,
        relative,
        mime,
        bytes.length,
        filename.replace(/[\r\n\u0000]/g, '').slice(0, 240) || `attachment.${suffix}`,
        new Date().toISOString(),
      );
    this.link(id, owner, fieldPath);
    return this.get(id)!;
  }
  get(id: string) {
    return safeId.test(id)
      ? (this.db.prepare('SELECT * FROM attachments WHERE id=?').get(id) as Asset | undefined)
      : undefined;
  }
  link(id: string, owner: AssetOwner, fieldPath: string) {
    if (!this.get(id)) throw new Error('附件引用不存在。');
    this.db
      .prepare('INSERT OR IGNORE INTO attachment_links VALUES (?,?,?,?,?)')
      .run(id, owner.type, owner.id, owner.sessionId ?? null, fieldPath);
  }
  bytes(id: string) {
    const asset = this.get(id);
    if (!asset) throw new Error('附件不存在。');
    const target = resolve(this.directory, asset.relative_path);
    const root = resolve(this.directory, 'attachments') + sep;
    if (!target.startsWith(root)) throw new Error('附件路径越界。');
    const bytes = readFileSync(target);
    if (createHash('sha256').update(bytes).digest('hex') !== id)
      throw new Error('附件内容校验失败。');
    return { asset, bytes };
  }
  archive(value: unknown, owner: AssetOwner, fieldPath = '$', expectedMime = ''): unknown {
    if (typeof value === 'string') {
      const match = value.match(/^data:([^;,]+);base64,([\s\S]*)$/);
      if (match) return this.archiveBase64(match[2], match[1], owner, fieldPath, 'data-url');
      const local = value.match(/^\/api\/attachments\/([a-f0-9]{64})$/);
      if (local) {
        this.link(local[1], owner, fieldPath);
        return value;
      }
      return value;
    }
    if (value instanceof Error) return { name: value.name, message: value.message };
    if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
      const bytes =
        value instanceof ArrayBuffer
          ? Buffer.from(value)
          : Buffer.from(value.buffer, value.byteOffset, value.byteLength);
      const asset = this.put(bytes, expectedMime, 'binary', owner, fieldPath);
      return {
        $attachment: asset.id,
        encoding: 'bytes',
        mediaType: expectedMime || asset.mime_type,
      } satisfies AssetReference;
    }
    if (Array.isArray(value))
      return value.map((entry, index) =>
        this.archive(entry, owner, `${fieldPath}[${index}]`, expectedMime),
      );
    if (!value || typeof value !== 'object') return value;
    const item = value as Record<string, unknown>;
    if (typeof item.$attachment === 'string') {
      this.link(item.$attachment, owner, fieldPath);
      return item;
    }
    const mime = String(item.mimeType ?? item.mediaType ?? expectedMime);
    const image = item.type === 'image' || mime.startsWith('image/');
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(item)) {
      if (secrets.test(key)) result[key] = '[redacted]';
      else if (
        typeof entry === 'string' &&
        (key === 'data' || key === 'image') &&
        (image || item.type === 'file') &&
        !entry.startsWith('data:') &&
        !entry.startsWith('/api/attachments/') &&
        !/^https?:/.test(entry)
      ) {
        result[key] = this.archiveBase64(
          entry,
          mime || 'application/octet-stream',
          owner,
          `${fieldPath}.${key}`,
          'base64',
        );
      } else result[key] = this.archive(entry, owner, `${fieldPath}.${key}`, mime);
    }
    return result;
  }
  private archiveBase64(
    value: string,
    mime: string,
    owner: AssetOwner,
    path: string,
    encoding: AssetReference['encoding'],
  ) {
    const compact = value.replace(/\s/g, '');
    const bytes = Buffer.from(compact, 'base64');
    if (
      !/^[A-Za-z0-9+/]*={0,2}$/.test(compact) ||
      bytes.toString('base64').replace(/=+$/, '') !== compact.replace(/=+$/, '')
    )
      throw new Error('无效的附件 Base64 数据。');
    const asset = this.put(bytes, mime, 'attachment', owner, path);
    return { $attachment: asset.id, encoding, mediaType: mime } satisfies AssetReference;
  }
  hydrate(value: unknown): unknown {
    if (typeof value === 'string') {
      const local = value.match(/^\/api\/attachments\/([a-f0-9]{64})$/);
      if (!local) return value;
      const { asset, bytes } = this.bytes(local[1]);
      return `data:${asset.mime_type};base64,${bytes.toString('base64')}`;
    }
    if (Array.isArray(value)) return value.map((entry) => this.hydrate(entry));
    if (!value || typeof value !== 'object') return value;
    const item = value as Record<string, unknown>;
    if (typeof item.$attachment === 'string') {
      const { asset, bytes } = this.bytes(item.$attachment);
      if (item.encoding === 'bytes') return new Uint8Array(bytes);
      return item.encoding === 'data-url'
        ? `data:${String(item.mediaType || asset.mime_type)};base64,${bytes.toString('base64')}`
        : bytes.toString('base64');
    }
    return Object.fromEntries(
      Object.entries(item).map(([key, entry]) => [key, this.hydrate(entry)]),
    );
  }
  forSession(sessionId: string) {
    return this.db
      .prepare(
        'SELECT DISTINCT a.* FROM attachments a JOIN attachment_links l ON l.attachment_id=a.id WHERE l.session_id=?',
      )
      .all(sessionId) as Asset[];
  }
}
