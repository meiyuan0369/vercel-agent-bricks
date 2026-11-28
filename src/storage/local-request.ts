export function isLocalRequest(request: Request, allowRead = false) {
  const host = request.headers.get('host');
  if (!host || !/^127\.0\.0\.1:\d+$/.test(host)) return false;
  const origin = request.headers.get('origin');
  return (
    origin === `http://${host}` ||
    (allowRead && !origin && request.headers.get('sec-fetch-site') === 'same-origin')
  );
}
