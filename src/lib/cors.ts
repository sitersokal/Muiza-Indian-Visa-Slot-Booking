/**
 * CORS policy — deny-by-default.
 * No wildcard. Only origins explicitly listed in ALLOWED_ORIGINS
 * (comma-separated) receive Access-Control-Allow-Origin.
 * The dashboard is same-origin and the extension no longer calls the
 * server, so in practice no CORS headers are emitted at all.
 */

function allowedOrigins(): Set<string> {
  const raw = process.env.ALLOWED_ORIGINS ?? '';
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

export function corsHeaders(req?: Request): Record<string, string> {
  const origin = req?.headers?.get('origin');
  if (!origin) return {};
  if (!allowedOrigins().has(origin)) return {};
  return {
    'Access-Control-Allow-Origin': origin,
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
  };
}

export function handleOptions(req?: Request): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(req),
  });
}
