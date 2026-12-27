const origins = new Set([
  process.env.FRONTEND_URL?.trim().replace(/\/+$/, ''),
  ...(process.env.NODE_ENV === 'production' ? [] : [
    'http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost',
  ]),
].filter(Boolean));

export function allowedOrigin(origin?: string) {
  return !origin || origins.has(origin);
}
