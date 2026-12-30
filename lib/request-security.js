const crypto = require('crypto');

const buckets = new Map();
let lastSweep = 0;

const setSecurityHeaders = (res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', "base-uri 'self'; object-src 'none'; frame-ancestors 'none'");
};

const validateJsonRequest = (req, maxBytes) => {
  const contentType = String(req.headers?.['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
  if (contentType !== 'application/json') {
    return { status: 415, error: 'El formato del pedido no es válido.' };
  }

  const contentLength = Number(req.headers?.['content-length']);
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { status: 413, error: 'El pedido es demasiado grande.' };
  }

  if (req.body !== undefined) {
    const bodySize = Buffer.byteLength(typeof req.body === 'string' ? req.body : JSON.stringify(req.body) || '', 'utf8');
    if (bodySize > maxBytes) return { status: 413, error: 'El pedido es demasiado grande.' };
  }
  return null;
};

const isSameOriginRequest = (req) => {
  const origin = String(req.headers?.origin || '');
  if (!origin) return !process.env.VERCEL;

  const host = String(req.headers?.host || '');
  const forwardedProtocol = String(req.headers?.['x-forwarded-proto'] || '').split(',', 1)[0].trim();
  const protocol = forwardedProtocol || (host.startsWith('localhost') || host.startsWith('127.0.0.1') ? 'http' : 'https');
  try {
    return new URL(origin).origin === new URL(`${protocol}://${host}`).origin;
  } catch (error) {
    return false;
  }
};

const getClientAddress = (req) => {
  const address = req.headers?.['x-vercel-forwarded-for']
    || req.headers?.['x-real-ip']
    || req.headers?.['x-forwarded-for']
    || req.socket?.remoteAddress
    || 'unknown';
  return String(Array.isArray(address) ? address[0] : address).split(',', 1)[0].trim().slice(0, 100) || 'unknown';
};

const createRateLimitKey = (req, scope, secret) => {
  const address = getClientAddress(req);
  const fingerprint = crypto.createHmac('sha256', String(secret || 'local-rate-limit')).update(address).digest('hex');
  return `${scope}:${fingerprint}`;
};

const checkRateLimit = (req, { scope, limit, windowMs, secret }) => {
  const bucketKey = createRateLimitKey(req, scope, secret);
  const now = Date.now();
  const current = buckets.get(bucketKey);

  if (now - lastSweep > 60_000 || buckets.size >= 10_000) {
    for (const [storedKey, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(storedKey);
    }
    while (buckets.size >= 10_000) buckets.delete(buckets.keys().next().value);
    lastSweep = now;
  }

  if (!current || current.resetAt <= now) {
    buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }

  if (current.count >= limit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }

  current.count += 1;
  return { allowed: true, retryAfter: 0 };
};

const rateLimitResponse = (res, retryAfter) => {
  res.setHeader('Retry-After', String(retryAfter));
  res.setHeader('Cache-Control', 'no-store');
  return res.status(429).json({ ok: false, error: 'Demasiados intentos. Esperá un momento y volvé a intentar.' });
};

module.exports = { checkRateLimit, createRateLimitKey, isSameOriginRequest, rateLimitResponse, setSecurityHeaders, validateJsonRequest };
