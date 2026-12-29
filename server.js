const http = require('http');
const fsSync = require('fs');
const fs = require('fs/promises');
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');
const { checkRateLimit, isSameOriginRequest, setSecurityHeaders, validateJsonRequest } = require('./lib/request-security');

const loadEnv = () => {
  try {
    const rawEnv = fsSync.readFileSync(path.join(__dirname, '.env'), 'utf8');
    rawEnv.split(/\r?\n/).forEach((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) {
        return;
      }

      const separatorIndex = trimmed.indexOf('=');
      const key = trimmed.slice(0, separatorIndex).trim();
      const value = trimmed.slice(separatorIndex + 1).trim();
      if (key && process.env[key] === undefined) {
        process.env[key] = value;
      }
    });
  } catch (error) {
    // .env is optional; production hosts usually inject environment variables.
  }
};

loadEnv();

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = __dirname;
const DATA_DIR = path.join(__dirname, 'data');
const REVIEWS_FILE = path.join(DATA_DIR, 'reviews.json');
const gzip = promisify(zlib.gzip);
const compressedAssets = new Map();
const compressibleTypes = new Set([
  'text/html; charset=utf-8',
  'text/css; charset=utf-8',
  'text/javascript; charset=utf-8',
  'image/svg+xml'
]);
const publicExtensions = new Set(['.html', '.css', '.js', '.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico', '.mov', '.mp4', '.woff2']);

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mov': 'video/quicktime',
  '.mp4': 'video/mp4'
};

const readBody = (req, maxBytes = 1_000_000) =>
  new Promise((resolve, reject) => {
    let body = '';
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      if (Buffer.byteLength(body, 'utf8') + chunk.length > maxBytes) {
        tooLarge = true;
        body = '';
        return;
      }
      body += chunk.toString('utf8');
    });
    req.on('end', () => (tooLarge ? reject(new Error('La opinión es demasiado grande.')) : resolve(body)));
    req.on('error', reject);
  });

const sendJson = (res, status, data) => {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(data));
};

const ensureReviewsDatabase = async () => {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(REVIEWS_FILE);
  } catch (error) {
    await fs.writeFile(REVIEWS_FILE, '[]\n', 'utf8');
  }
};

const readReviews = async () => {
  await ensureReviewsDatabase();
  try {
    const raw = await fs.readFile(REVIEWS_FILE, 'utf8');
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
};

const validateReview = (review) => {
  if (!review || typeof review !== 'object') return 'La opinión no es válida.';
  const namePattern = /^[A-Za-zÀ-ÿÑñ\s']{2,40}$/;
  const firstName = String(review.firstName || '').trim();
  const lastName = String(review.lastName || '').trim();
  const email = String(review.email || '').trim();
  const comment = String(review.comment || '').trim();
  const rating = Number(review.rating);

  if (!namePattern.test(firstName) || !namePattern.test(lastName)) return 'Ingresá tu nombre y apellido.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Ingresá un correo electrónico válido.';
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return 'Elegí una puntuación de 1 a 5 estrellas.';
  if (comment.length < 8 || comment.length > 1200) return 'El comentario debe tener entre 8 y 1200 caracteres.';
  return '';
};

const handleReviews = async (req, res) => {
  if (req.method === 'GET') {
    const requestLimit = checkRateLimit(req, {
      scope: 'local-review-read',
      limit: 60,
      windowMs: 60_000,
      secret: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
    });
    if (!requestLimit.allowed) {
      res.setHeader('Retry-After', String(requestLimit.retryAfter));
      sendJson(res, 429, { ok: false, error: 'Demasiados intentos. Esperá un momento y volvé a intentar.' });
      return;
    }
    const reviews = await readReviews();
    sendJson(res, 200, { ok: true, reviews });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
    return;
  }

  try {
    const requestLimit = checkRateLimit(req, {
      scope: 'local-review-create',
      limit: 5,
      windowMs: 60 * 60_000,
      secret: process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY
    });
    if (!requestLimit.allowed) {
      res.setHeader('Retry-After', String(requestLimit.retryAfter));
      sendJson(res, 429, { ok: false, error: 'Demasiados intentos. Esperá un momento y volvé a intentar.' });
      return;
    }
    if (!isSameOriginRequest(req)) {
      sendJson(res, 403, { ok: false, error: 'No se pudo validar el origen de la solicitud.' });
      return;
    }
    const requestError = validateJsonRequest(req, 12_000);
    if (requestError) {
      sendJson(res, requestError.status, { ok: false, error: requestError.error });
      return;
    }
    const body = await readBody(req, 12_000);
    const incomingReview = JSON.parse(body || '{}');
    const validationError = validateReview(incomingReview);
    if (validationError) {
      sendJson(res, 400, { ok: false, error: validationError });
      return;
    }

    const review = {
      id: `FN-R-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      firstName: String(incomingReview.firstName).trim().replace(/\s+/g, ' '),
      lastName: String(incomingReview.lastName).trim().replace(/\s+/g, ' '),
      rating: Number(incomingReview.rating),
      comment: String(incomingReview.comment).trim().replace(/\s+/g, ' '),
      createdAt: new Date().toISOString()
    };
    const reviews = await readReviews();
    reviews.unshift(review);
    await fs.writeFile(REVIEWS_FILE, `${JSON.stringify(reviews, null, 2)}\n`, 'utf8');
    sendJson(res, 201, { ok: true, review });
  } catch (error) {
    sendJson(res, 500, { ok: false, error: 'No se pudo guardar la opinión.' });
  }
};

const serveStatic = async (req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch (error) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }

  const relativePath = pathname === '/' ? 'index.html' : pathname.replace(/^[/\\]+/, '');
  const filePath = path.resolve(PUBLIC_DIR, relativePath);
  const relativeToRoot = path.relative(PUBLIC_DIR, filePath);
  const pathParts = relativeToRoot.split(path.sep);
  const extension = path.extname(filePath).toLowerCase();

  if (
    !relativeToRoot ||
    relativeToRoot.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relativeToRoot) ||
    pathParts.some((part) => part.startsWith('.')) ||
    pathParts.some((part) => part.toLowerCase() === 'data') ||
    (extension === '.js' && pathParts[0] !== 'js') ||
    (extension === '.css' && pathParts[0] !== 'css') ||
    !publicExtensions.has(extension)
  ) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }

  try {
    const stats = await fs.stat(filePath);
    if (!stats.isFile()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const etag = `W/"${stats.size.toString(16)}-${stats.mtimeMs.toString(16)}"`;
    const contentType = mimeTypes[extension] || 'application/octet-stream';

    if (req.headers['if-none-match'] === etag) {
      const headers = { ETag: etag, 'Cache-Control': extension === '.html' ? 'no-cache' : 'public, max-age=3600' };
      if (compressibleTypes.has(contentType)) headers.Vary = 'Accept-Encoding';
      res.writeHead(304, headers);
      res.end();
      return;
    }

    const headers = {
      'Content-Type': contentType,
      'Cache-Control': extension === '.html' ? 'no-cache' : 'public, max-age=3600',
      ETag: etag,
      'Last-Modified': stats.mtime.toUTCString()
    };
    const isVideo = extension === '.mp4' || extension === '.mov';
    if (isVideo) {
      headers['Accept-Ranges'] = 'bytes';
      const range = req.headers.range;
      const ifRange = req.headers['if-range'];
      if (range && (!ifRange || ifRange === etag || ifRange === headers['Last-Modified'])) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range);
        const suffix = match && !match[1] ? Number(match[2]) : 0;
        const start = match && match[1] ? Number(match[1]) : Math.max(0, stats.size - suffix);
        const end = match && match[1] && match[2] ? Math.min(Number(match[2]), stats.size - 1) : stats.size - 1;
        if (!match || (!match[1] && !suffix) || start > end || start >= stats.size) {
          res.writeHead(416, { 'Content-Range': 'bytes */' + stats.size });
          res.end();
          return;
        }
        headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + stats.size;
        headers['Content-Length'] = end - start + 1;
        res.writeHead(206, headers);
        if (req.method === 'HEAD') res.end();
        else fsSync.createReadStream(filePath, { start, end }).on('error', () => res.destroy()).pipe(res);
        return;
      }
    }

    if (compressibleTypes.has(contentType)) headers.Vary = 'Accept-Encoding';
    const acceptsGzip = (req.headers['accept-encoding'] || '').split(',').some((encoding) => {
      const [name, ...parameters] = encoding.trim().toLowerCase().split(';');
      const quality = parameters.find((parameter) => parameter.trim().startsWith('q='));
      return name === 'gzip' && (!quality || Number(quality.trim().slice(2)) > 0);
    });

    if (compressibleTypes.has(contentType) && stats.size >= 1024 && acceptsGzip) {
      const cached = compressedAssets.get(filePath);
      let responseBody = cached && cached.mtime === stats.mtimeMs && cached.size === stats.size ? cached.body : null;
      if (!responseBody) {
        responseBody = await gzip(await fs.readFile(filePath));
        if (compressedAssets.size >= 64) compressedAssets.delete(compressedAssets.keys().next().value);
        compressedAssets.set(filePath, { mtime: stats.mtimeMs, size: stats.size, body: responseBody });
      }
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = responseBody.length;
      res.writeHead(200, headers);
      res.end(req.method === 'HEAD' ? undefined : responseBody);
      return;
    }

    headers['Content-Length'] = stats.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') res.end();
    else fsSync.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(500);
    res.end('Internal server error');
  }
};

const invokeApiRoute = async (handler, req, res) => {
  const apiResponse = {
    setHeader(name, value) {
      res.setHeader(name, value);
      return this;
    },
    status(code) {
      res.statusCode = code;
      return this;
    },
    json(payload) {
      if (!res.headersSent && !res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(payload));
      return res;
    }
  };
  await handler(req, apiResponse);
};

const server = http.createServer(async (req, res) => {
  setSecurityHeaders(res);
  let pathname;
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch (error) {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }

  if (pathname === '/api/orders') {
    await invokeApiRoute(require('./api/orders'), req, res);
    return;
  }

  if (pathname === '/api/mercadopago/webhook') {
    await invokeApiRoute(require('./api/mercadopago/webhook'), req, res);
    return;
  }

  if ((req.method === 'GET' || req.method === 'POST') && pathname === '/api/reviews') {
    await handleReviews(req, res);
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    await serveStatic(req, res);
    return;
  }

  res.writeHead(405);
  res.end('Method not allowed');
});

server.listen(PORT, () => {
  console.log(`Feel Nothing running at http://localhost:${PORT}`);
});
