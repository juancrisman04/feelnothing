const SUPABASE_URL = (process.env.SUPABASE_REVIEWS_URL || process.env.SUPABASE_URL || '').replace(/\/rest\/v1\/?$/i, '').replace(/\/$/, '');
const SUPABASE_SECRET_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_REVIEWS_TABLE = process.env.SUPABASE_REVIEWS_TABLE || 'reviews';
const { checkRateLimit, createRateLimitKey, isSameOriginRequest, rateLimitResponse, validateJsonRequest } = require('../lib/request-security');

const sendJson = (res, status, payload) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(payload);
};

const parseBody = async (req) => {
  if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');

  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body, 'utf8') > 12_000) throw new Error('La opinión es demasiado grande.');
  }
  return JSON.parse(body || '{}');
};

const validateReview = (review) => {
  if (!review || typeof review !== 'object') return 'La opinión no es válida.';
  const namePattern = /^[A-Za-zÀ-ÿÑñ\s']{2,40}$/;
  const firstName = String(review.firstName || '').trim();
  const lastName = String(review.lastName || '').trim();
  const email = String(review.email || '').trim();
  const rating = Number(review.rating);
  const comment = String(review.comment || '').trim();

  if (!namePattern.test(firstName) || !namePattern.test(lastName)) return 'Ingresá tu nombre y apellido.';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Ingresá un correo electrónico válido.';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return 'Elegí una puntuación de 1 a 5 estrellas.';
  if (comment.length < 8 || comment.length > 1200) return 'El comentario debe tener entre 8 y 1200 caracteres.';
  return '';
};

const toPublicReview = (row) => ({
  id: row.id,
  firstName: row.first_name,
  lastName: row.last_name,
  rating: Number(row.rating),
  comment: row.comment,
  createdAt: row.created_at,
  isDemo: false
});

const consumeSharedReviewLimit = async (req) => {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/consume_api_rate_limit`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_SECRET_KEY,
      ...(SUPABASE_SECRET_KEY.startsWith('eyJ') ? { Authorization: `Bearer ${SUPABASE_SECRET_KEY}` } : {}),
      'Content-Type': 'application/json',
      Accept: 'application/json'
    },
    body: JSON.stringify({
      p_bucket: createRateLimitKey(req, 'review-create', SUPABASE_SECRET_KEY),
      p_limit: 5,
      p_window_seconds: 3600
    })
  });

  if (!response.ok) {
    console.error('Supabase shared review limit failed:', response.status);
    return { ok: false };
  }

  const result = await response.json();
  const entry = Array.isArray(result) ? result[0] : result;
  if (typeof entry?.allowed !== 'boolean') return { ok: false };
  return { ok: true, allowed: entry.allowed, retryAfter: Math.max(1, Number(entry.retry_after) || 3600) };
};

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
  }

  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
    return sendJson(res, 503, { ok: false, error: 'El servicio de opiniones no está configurado en el servidor.' });
  }

  const requestLimit = checkRateLimit(req, {
    scope: req.method === 'POST' ? 'review-create' : 'review-read',
    limit: req.method === 'POST' ? 5 : 60,
    windowMs: req.method === 'POST' ? 60 * 60_000 : 60_000,
    secret: SUPABASE_SECRET_KEY
  });
  if (!requestLimit.allowed) return rateLimitResponse(res, requestLimit.retryAfter);
  if (req.method === 'POST') {
    if (!isSameOriginRequest(req)) return sendJson(res, 403, { ok: false, error: 'No se pudo validar el origen de la solicitud.' });
    const requestError = validateJsonRequest(req, 12_000);
    if (requestError) return sendJson(res, requestError.status, { ok: false, error: requestError.error });
  }

  const table = encodeURIComponent(SUPABASE_REVIEWS_TABLE);
  const endpoint = `${SUPABASE_URL}/rest/v1/${table}`;
  const headers = {
    apikey: SUPABASE_SECRET_KEY,
    Accept: 'application/json'
  };
  if (SUPABASE_SECRET_KEY.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${SUPABASE_SECRET_KEY}`;
  }

  try {
    if (req.method === 'GET') {
      const response = await fetch(`${endpoint}?select=id,first_name,last_name,rating,comment,created_at&order=created_at.desc`, { headers });
      if (!response.ok) {
        console.error('Supabase reviews GET failed:', response.status);
        return sendJson(res, 502, { ok: false, error: 'No se pudieron cargar las opiniones.' });
      }
      const rows = await response.json();
      return sendJson(res, 200, { ok: true, reviews: rows.map(toPublicReview) });
    }

    const sharedLimit = await consumeSharedReviewLimit(req);
    if (!sharedLimit.ok) {
      return sendJson(res, 503, { ok: false, error: 'El servicio de opiniones no está disponible ahora. Intentá más tarde.' });
    }
    if (!sharedLimit.allowed) {
      res.setHeader('Retry-After', String(sharedLimit.retryAfter));
      return sendJson(res, 429, { ok: false, error: 'Ya enviaste varias opiniones. Esperá un rato antes de volver a intentarlo.' });
    }

    const incomingReview = await parseBody(req);
    const validationError = validateReview(incomingReview);
    if (validationError) return sendJson(res, 400, { ok: false, error: validationError });

    const review = {
      id: `FN-R-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      first_name: String(incomingReview.firstName).trim().replace(/\s+/g, ' '),
      last_name: String(incomingReview.lastName).trim().replace(/\s+/g, ' '),
      rating: Number(incomingReview.rating),
      comment: String(incomingReview.comment).trim().replace(/\s+/g, ' ')
    };
    const response = await fetch(`${endpoint}?select=id,first_name,last_name,rating,comment,created_at`, {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
      body: JSON.stringify(review)
    });
    if (!response.ok) {
      console.error('Supabase reviews POST failed:', response.status);
      return sendJson(res, 502, { ok: false, error: 'No se pudo guardar la opinión.' });
    }

    const [savedReview] = await response.json();
    return sendJson(res, 201, { ok: true, review: toPublicReview(savedReview) });
  } catch (error) {
    console.error('Reviews API failed:', error);
    return sendJson(res, 500, { ok: false, error: 'No se pudo completar el envío. Intentá de nuevo.' });
  }
};
