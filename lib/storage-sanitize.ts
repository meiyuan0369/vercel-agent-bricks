// Stored history and logs deliberately omit image payloads in the first version.
export function withoutImages(value: unknown): unknown {
  if (typeof value === 'string') return value.replace(/data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=\r\n]+/g, '[image omitted: not persisted]');
  if (Array.isArray(value)) return value.map(withoutImages);
  if (!value || typeof value !== 'object') return value;
  if (value instanceof Error) return { name: value.name, message: value.message };
  const item = value as Record<string, unknown>;
  if (item.type === 'image' || item.type === 'image_url' ||
      (typeof item.mediaType === 'string' && item.mediaType.startsWith('image/')) ||
      (typeof item.mimeType === 'string' && item.mimeType.startsWith('image/'))) {
    return { type: 'text', text: '[截图未保存；需要时请重新观察现场]' };
  }
  return Object.fromEntries(Object.entries(item).map(([key, entry]) => [key,
    /^(api[_-]?key|authorization|access[_-]?token|refresh[_-]?token|password)$/i.test(key)
      ? '[redacted]' : withoutImages(entry),
  ]));
}
