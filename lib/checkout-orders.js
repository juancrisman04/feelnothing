const crypto = require('crypto');
const catalog = require('./catalog');
const { checkRateLimit, isSameOriginRequest, rateLimitResponse, validateJsonRequest } = require('./request-security');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/rest\/v1\/?$/i, '').replace(/\/$/, '');
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ORDERS_TABLE = process.env.SUPABASE_ORDERS_TABLE || 'orders';
const MP_ACCESS_TOKEN = process.env.MP_ACCESS_TOKEN || '';
const MP_WEBHOOK_SECRET = process.env.MP_WEBHOOK_SECRET || '';

const sendJson = (res, status, payload) => res.status(status).json(payload);

const parseBody = async (req) => {
  if (Buffer.isBuffer(req.body)) return JSON.parse(req.body.toString('utf8') || '{}');
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body || '{}');

  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body, 'utf8') > 24_000) throw new Error('El pedido es demasiado grande.');
  }
  return JSON.parse(body || '{}');
};

const getRequestUrl = (req) => new URL(req.url || '/', 'http://localhost');
const cleanText = (value, max = 120) => String(value || '').trim().replace(/\s+/g, ' ').slice(0, max);
const formatAmount = (amount) => Number(amount).toFixed(2);

const getPublicSiteUrl = () => {
  const isPreviewDeployment = process.env.VERCEL_ENV === 'preview';
  const deploymentHost = isPreviewDeployment
    ? process.env.VERCEL_URL
    : process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const configured = isPreviewDeployment ? '' : process.env.PUBLIC_SITE_URL;
  const candidate = configured
    || (deploymentHost ? `https://${deploymentHost}` : `http://localhost:${process.env.PORT || 3000}`);

  try {
    const siteUrl = new URL(candidate);
    if (siteUrl.protocol !== 'https:' && siteUrl.hostname !== 'localhost' && siteUrl.hostname !== '127.0.0.1') return '';
    return siteUrl.origin;
  } catch (error) {
    return '';
  }
};

const getSupabaseHeaders = () => {
  const headers = { apikey: SUPABASE_KEY, Accept: 'application/json' };
  if (SUPABASE_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  return headers;
};

const getOrdersEndpoint = (params = {}) => {
  const endpoint = new URL(`${SUPABASE_URL}/rest/v1/${encodeURIComponent(ORDERS_TABLE)}`);
  Object.entries(params).forEach(([key, value]) => endpoint.searchParams.set(key, value));
  return endpoint;
};

const supabaseRequest = async (endpoint, options = {}) => {
  if (!SUPABASE_URL || !SUPABASE_KEY) throw new Error('Falta configurar Supabase para registrar las compras.');

  const response = await fetch(endpoint, {
    ...options,
    headers: { ...getSupabaseHeaders(), ...(options.headers || {}) }
  });
  if (!response.ok) {
    console.error('Supabase orders request failed:', response.status);
    throw new Error('No pudimos registrar el pedido. Revisá la configuración de pedidos en Supabase.');
  }
  const responseText = await response.text();
  return responseText ? JSON.parse(responseText) : [];
};

const getStoredOrder = async (orderId) => {
  const rows = await supabaseRequest(getOrdersEndpoint({
    select: 'order_id,total,payment_status,payment_status_detail,mercadopago_order_id,checkout_url',
    order_id: `eq.${orderId}`,
    limit: '1'
  }));
  return rows[0] || null;
};

const updateStoredOrder = async (orderId, patch) => {
  await supabaseRequest(getOrdersEndpoint({ order_id: `eq.${orderId}` }), {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    body: JSON.stringify(patch)
  });
};

const validateCustomer = (customer) => {
  if (!customer || typeof customer !== 'object') return 'Faltan los datos del cliente.';
  const namePattern = /^[A-Za-zÀ-ÿÑñ\s']{2,40}$/;
  const email = cleanText(customer.email, 254).toLowerCase();
  const firstName = cleanText(customer.firstName, 40);
  const lastName = cleanText(customer.lastName, 40);
  const document = String(customer.document || '').replace(/\D/g, '');
  const address = cleanText(customer.address, 140);
  const postalCode = String(customer.postalCode || '').replace(/\D/g, '');
  const city = cleanText(customer.city, 80);
  const phone = String(customer.phone || '').replace(/\D/g, '');

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return 'Ingresá un correo electrónico válido.';
  if (!namePattern.test(firstName) || !namePattern.test(lastName)) return 'Ingresá un nombre y apellido válidos.';
  if (!/^\d{7,8}$/.test(document)) return 'El DNI debe tener 7 u 8 números.';
  if (address.length < 4) return 'Ingresá una dirección completa.';
  if (!/^\d{4,8}$/.test(postalCode)) return 'Ingresá un código postal válido.';
  if (!/^[A-Za-zÀ-ÿÑñ\s']{2,80}$/.test(city)) return 'Ingresá una ciudad válida.';
  if (!/^\d{10}$/.test(phone)) return 'El teléfono debe tener 10 números.';

  return {
    email,
    firstName,
    lastName,
    document,
    address,
    postalCode,
    city,
    phone,
    province: 'Santa Fe',
    country: 'Argentina'
  };
};

const canonicalizeItems = (incomingItems) => {
  if (!Array.isArray(incomingItems) || incomingItems.length < 1 || incomingItems.length > 20) {
    return { error: 'El carrito no es válido.' };
  }

  const items = [];
  for (const incoming of incomingItems) {
    const url = String(incoming?.url || '');
    const product = catalog.get(url);
    const size = String(incoming?.size || '').trim();
    const quantity = Number(incoming?.quantity);
    if (!product || !product.sizes.includes(size) || !Number.isInteger(quantity) || quantity < 1 || quantity > 10) {
      return { error: 'Hay productos o talles inválidos en el carrito.' };
    }
    items.push({
      url: product.url,
      title: product.title,
      price: product.price,
      size,
      quantity
    });
  }
  return { items };
};

const shippingForPostalCode = (postalCode) => (postalCode === '2132' ? 2000 : 5000);

const validateOrderInput = (body) => {
  const id = String(body?.id || '');
  if (!/^FN-[a-zA-Z0-9-]{16,60}$/.test(id)) return { error: 'No se pudo identificar este intento de compra.' };

  const customerResult = validateCustomer(body.customer);
  if (typeof customerResult === 'string') return { error: customerResult };

  const itemResult = canonicalizeItems(body.items);
  if (itemResult.error) return itemResult;

  const shipping = shippingForPostalCode(customerResult.postalCode);
  const subtotal = itemResult.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  return {
    order: {
      id,
      createdAt: new Date().toISOString(),
      customer: customerResult,
      items: itemResult.items,
      shipping,
      total: subtotal + shipping,
      source: 'web-checkout'
    }
  };
};

const callMercadoPago = async (path, options = {}) => {
  if (!MP_ACCESS_TOKEN) throw new Error('Falta configurar el token privado de Mercado Pago.');
  const response = await fetch(`https://api.mercadopago.com${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
      Accept: 'application/json',
      ...(options.headers || {})
    }
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error('Mercado Pago API request failed:', response.status);
    throw new Error('Mercado Pago no pudo iniciar el pago. Intentá nuevamente.');
  }
  return payload;
};

const getReturnUrl = (siteUrl, orderId, result) => {
  const url = new URL('/payment.html', siteUrl);
  url.searchParams.set('external_reference', orderId);
  url.searchParams.set('result', result);
  return url.toString();
};

const persistProviderOrder = async (providerOrder) => {
  const externalReference = String(providerOrder.external_reference || '');
  if (!externalReference || !providerOrder.id) return null;
  const existing = await getStoredOrder(externalReference);
  if (!existing) return null;

  const expectedTotal = Math.round(Number(existing.total) * 100);
  const receivedTotal = Math.round(Number(providerOrder.total_amount) * 100);
  const amountMatches = Number.isFinite(expectedTotal) && expectedTotal === receivedTotal;
  const patch = {
    mercadopago_order_id: String(providerOrder.id),
    payment_status: amountMatches ? String(providerOrder.status || 'processing') : 'amount_mismatch',
    payment_status_detail: amountMatches ? String(providerOrder.status_detail || '') : 'amount_mismatch',
    payment_updated_at: new Date().toISOString()
  };
  if (providerOrder.checkout_url) patch.checkout_url = String(providerOrder.checkout_url);
  if (amountMatches && providerOrder.status === 'processed' && providerOrder.status_detail === 'accredited') {
    patch.paid_at = new Date().toISOString();
  }
  await updateStoredOrder(externalReference, patch);
  return { ...existing, ...patch };
};

const createPaymentOrder = async (order, siteUrl) => {
  const existing = await getStoredOrder(order.id);
  if (existing?.payment_status === 'processed' && existing?.payment_status_detail === 'accredited') {
    return { error: 'Este pedido ya figura pagado.' };
  }
  if (existing?.checkout_url && ['created', 'processing', 'action_required'].includes(existing.payment_status)) {
    return { orderId: order.id, checkoutUrl: existing.checkout_url, total: Number(existing.total) };
  }

  const storedOrder = {
    order_id: order.id,
    created_at: order.createdAt,
    customer: order.customer,
    items: order.items,
    shipping: order.shipping,
    total: order.total,
    source: order.source,
    payment_status: 'creating',
    payment_status_detail: null,
    mercadopago_order_id: null,
    checkout_url: null
  };

  if (existing) {
    await updateStoredOrder(order.id, storedOrder);
  } else {
    await supabaseRequest(getOrdersEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(storedOrder)
    });
  }

  const siteUrlForOrder = new URL('/payment.html', siteUrl).origin;
  const providerOrder = await callMercadoPago('/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Idempotency-Key': order.id
    },
    body: JSON.stringify({
      type: 'online',
      processing_mode: 'manual',
      capture_mode: 'automatic_async',
      total_amount: formatAmount(order.total),
      external_reference: order.id,
      description: `Compra Feel Nothing ${order.id}`,
      payer: { email: order.customer.email },
      items: [
        ...order.items.map((item) => ({
          title: `${item.title} - Talle ${item.size}`,
          quantity: item.quantity,
          unit_price: formatAmount(item.price)
        })),
        { title: 'Envío', quantity: 1, unit_price: formatAmount(order.shipping) }
      ],
      config: {
        online: {
          success_url: getReturnUrl(siteUrlForOrder, order.id, 'success'),
          failure_url: getReturnUrl(siteUrlForOrder, order.id, 'failure'),
          pending_url: getReturnUrl(siteUrlForOrder, order.id, 'pending'),
          auto_return: 'approved'
        },
        statement_descriptor: 'FEEL NOTHING'
      }
    })
  });

  if (!providerOrder.id || !/^https:\/\//i.test(String(providerOrder.checkout_url || ''))) {
    await updateStoredOrder(order.id, {
      payment_status: 'failed',
      payment_status_detail: 'checkout_url_missing',
      payment_updated_at: new Date().toISOString()
    });
    throw new Error('Mercado Pago no devolvió el enlace de pago. Intentá nuevamente.');
  }

  await persistProviderOrder(providerOrder);
  return { orderId: order.id, checkoutUrl: providerOrder.checkout_url, total: order.total };
};

const handleCreateOrder = async (req, res) => {
  if (!MP_ACCESS_TOKEN || !SUPABASE_URL || !SUPABASE_KEY || !getPublicSiteUrl()) {
    return sendJson(res, 503, { ok: false, error: 'El checkout todavía no está configurado en el servidor.' });
  }

  const requestLimit = checkRateLimit(req, { scope: 'order-create', limit: 8, windowMs: 10 * 60_000, secret: SUPABASE_KEY });
  if (!requestLimit.allowed) return rateLimitResponse(res, requestLimit.retryAfter);
  if (!isSameOriginRequest(req)) return sendJson(res, 403, { ok: false, error: 'No se pudo validar el origen de la solicitud.' });
  const requestError = validateJsonRequest(req, 24_000);
  if (requestError) return sendJson(res, requestError.status, { ok: false, error: requestError.error });

  let body;
  try {
    body = await parseBody(req);
  } catch (error) {
    return sendJson(res, 400, { ok: false, error: error.message || 'El pedido no es válido.' });
  }

  const validated = validateOrderInput(body);
  if (validated.error) return sendJson(res, 400, { ok: false, error: validated.error });

  try {
    const result = await createPaymentOrder(validated.order, getPublicSiteUrl());
    if (result.error) return sendJson(res, 409, { ok: false, error: result.error });
    return sendJson(res, 201, { ok: true, ...result });
  } catch (error) {
    console.error('Checkout order creation failed:', error.message);
    return sendJson(res, 502, { ok: false, error: error.message || 'No pudimos iniciar el pago.' });
  }
};

const isPaid = (providerOrder) => providerOrder.status === 'processed' && providerOrder.status_detail === 'accredited';

const handleGetOrderStatus = async (req, res) => {
  if (!MP_ACCESS_TOKEN || !SUPABASE_URL || !SUPABASE_KEY) {
    return sendJson(res, 503, { ok: false, error: 'No se pudo verificar el pago en este momento.' });
  }

  const requestLimit = checkRateLimit(req, { scope: 'order-status', limit: 60, windowMs: 60_000, secret: SUPABASE_KEY });
  if (!requestLimit.allowed) return rateLimitResponse(res, requestLimit.retryAfter);

  const externalReference = getRequestUrl(req).searchParams.get('external_reference') || '';
  if (!/^FN-[a-zA-Z0-9-]{16,60}$/.test(externalReference)) {
    return sendJson(res, 400, { ok: false, error: 'No se encontró este pedido.' });
  }

  try {
    const storedOrder = await getStoredOrder(externalReference);
    if (!storedOrder) return sendJson(res, 404, { ok: false, error: 'No se encontró este pedido.' });
    if (!storedOrder.mercadopago_order_id) {
      return sendJson(res, 200, { ok: true, orderId: externalReference, paymentStatus: storedOrder.payment_status || 'creating', paid: false });
    }

    const providerOrder = await callMercadoPago(`/v1/orders/${encodeURIComponent(storedOrder.mercadopago_order_id)}`);
    if (providerOrder.external_reference !== externalReference) {
      return sendJson(res, 502, { ok: false, error: 'No se pudo verificar la referencia del pago.' });
    }
    const persisted = await persistProviderOrder(providerOrder);
    const amountMatches = Boolean(persisted) && persisted.payment_status !== 'amount_mismatch';
    return sendJson(res, 200, {
      ok: true,
      orderId: externalReference,
      paymentStatus: persisted?.payment_status || providerOrder.status || 'processing',
      paymentStatusDetail: persisted?.payment_status_detail || providerOrder.status_detail || '',
      paid: amountMatches && isPaid(providerOrder)
    });
  } catch (error) {
    console.error('Checkout payment verification failed:', error.message);
    return sendJson(res, 502, { ok: false, error: 'No pudimos verificar el pago. Volvé a intentar en unos segundos.' });
  }
};

const handleOrders = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'POST') return handleCreateOrder(req, res);
  if (req.method === 'GET') return handleGetOrderStatus(req, res);
  res.setHeader('Allow', 'GET, POST');
  return sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
};

const verifyWebhookSignature = (signatureHeader, requestId, dataId) => {
  if (!MP_WEBHOOK_SECRET || !signatureHeader || !requestId || !dataId) return false;
  const signatureParts = Object.fromEntries(signatureHeader.split(',').map((part) => {
    const [key, ...value] = part.trim().split('=');
    return [key, value.join('=')];
  }));
  if (!signatureParts.ts || !signatureParts.v1) return false;
  const manifest = `id:${String(dataId).toLowerCase()};request-id:${requestId};ts:${signatureParts.ts};`;
  const expected = crypto.createHmac('sha256', MP_WEBHOOK_SECRET).update(manifest).digest();
  let provided;
  try {
    provided = Buffer.from(signatureParts.v1, 'hex');
  } catch (error) {
    return false;
  }
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
};

const handleMercadoPagoWebhook = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return sendJson(res, 405, { ok: false, error: 'Método no permitido.' });
  }
  if (!MP_ACCESS_TOKEN || !MP_WEBHOOK_SECRET || !SUPABASE_URL || !SUPABASE_KEY) {
    return sendJson(res, 503, { ok: false, error: 'El webhook no está configurado.' });
  }
  const requestError = validateJsonRequest(req, 24_000);
  if (requestError) return sendJson(res, requestError.status, { ok: false, error: requestError.error });

  try {
    const body = await parseBody(req);
    const requestUrl = getRequestUrl(req);
    const dataId = requestUrl.searchParams.get('data.id') || body?.data?.id || '';
    const requestId = req.headers?.['x-request-id'] || req.headers?.['X-Request-Id'] || '';
    const signature = req.headers?.['x-signature'] || req.headers?.['X-Signature'] || '';
    if (!verifyWebhookSignature(String(signature), String(requestId), String(dataId))) {
      return sendJson(res, 401, { ok: false, error: 'Firma de notificación inválida.' });
    }
    if (body?.type && body.type !== 'order') return sendJson(res, 200, { ok: true, ignored: true });

    const providerOrder = await callMercadoPago(`/v1/orders/${encodeURIComponent(String(dataId))}`);
    const storedOrder = await getStoredOrder(String(providerOrder.external_reference || ''));
    if (!storedOrder) return sendJson(res, 200, { ok: true, ignored: true });
    await persistProviderOrder(providerOrder);
    return sendJson(res, 200, { ok: true, received: true });
  } catch (error) {
    console.error('Mercado Pago webhook failed:', error.message);
    return sendJson(res, 502, { ok: false, error: 'No se pudo procesar la notificación.' });
  }
};

module.exports = { handleOrders, handleMercadoPagoWebhook };
