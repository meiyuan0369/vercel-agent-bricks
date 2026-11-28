export type AttachmentPreview = { url: string; mediaType: string; name: string };
export function attachmentPreviews(value: unknown): AttachmentPreview[] {
  const result = new Map<string, AttachmentPreview>();
  function visit(entry: unknown, mediaType = '', name = '附件') {
    if (typeof entry === 'string') {
      if (
        /^\/api\/attachments\/[a-f0-9]{64}$/.test(entry) ||
        /^data:image\/(png|jpeg|gif|webp);base64,/.test(entry)
      )
        result.set(entry, { url: entry, mediaType, name });
      return;
    }
    if (Array.isArray(entry)) {
      entry.forEach((item) => visit(item, mediaType, name));
      return;
    }
    if (!entry || typeof entry !== 'object') return;
    const item = entry as Record<string, unknown>;
    const mime = String(item.mediaType ?? item.mimeType ?? mediaType);
    const filename = String(item.filename ?? name);
    if (typeof item.$attachment === 'string' && /^[a-f0-9]{64}$/.test(item.$attachment)) {
      const url = `/api/attachments/${item.$attachment}`;
      result.set(url, { url, mediaType: mime, name: filename });
      return;
    }
    if (
      item.type === 'image' &&
      typeof item.data === 'string' &&
      /^[A-Za-z0-9+/=\r\n]+$/.test(item.data) &&
      /^image\/(png|jpeg|gif|webp)$/.test(mime)
    ) {
      const url = `data:${mime};base64,${item.data}`;
      result.set(url, { url, mediaType: mime, name: filename });
      return;
    }
    Object.values(item).forEach((child) => visit(child, mime, filename));
  }
  visit(value);
  return [...result.values()];
}

// Preview base64 separately; avoid placing megabytes of it in the JSON text pane.
export function readableTrace(value: unknown) {
  return JSON.stringify(
    value,
    (key, entry) =>
      typeof entry === 'string' &&
      entry.length > 2000 &&
      (key === 'data' || entry.startsWith('data:'))
        ? '[二进制内容见附件预览或 JSONL 导出]'
        : entry,
    2,
  );
}
