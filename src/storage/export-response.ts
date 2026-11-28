// Build the snapshot inside one read transaction before streaming it to the client.
export function jsonlResponse(lines: string[], filename: string) {
  const encoder = new TextEncoder();
  let position = 0;
  return new Response(
    new ReadableStream<Uint8Array>({
      pull(controller) {
        if (position === lines.length) controller.close();
        else controller.enqueue(encoder.encode(lines[position++]));
      },
    }),
    {
      headers: {
        'Content-Type': 'application/x-ndjson; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}
