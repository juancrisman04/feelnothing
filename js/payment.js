document.addEventListener('DOMContentLoaded', () => {
  const CART_STORAGE_KEY = 'feelnothing-cart';
  const CHECKOUT_STORAGE_KEY = 'feelnothing-checkout';
  const PAYMENT_ATTEMPT_KEY = 'feelnothing-payment-attempt';
  const FUNES_POSTAL_CODES = new Set(['2132']);
  const currencyFormatter = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });

  const formatPrice = (value) => currencyFormatter.format(Number(value) || 0);
  const normalizeWhitespace = (value) => String(value || '').trim().replace(/\s+/g, ' ');
  const normalizeDigits = (value) => String(value || '').replace(/\D/g, '');
  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const readJson = (key, fallback, storage = localStorage) => {
    try {
      const parsed = JSON.parse(storage.getItem(key) || JSON.stringify(fallback));
      return parsed && typeof parsed === 'object' ? parsed : fallback;
    } catch (error) {
      return fallback;
    }
  };

  try {
    if (!sessionStorage.getItem(CHECKOUT_STORAGE_KEY)) {
      const legacyCheckout = localStorage.getItem(CHECKOUT_STORAGE_KEY);
      if (legacyCheckout) sessionStorage.setItem(CHECKOUT_STORAGE_KEY, legacyCheckout);
    }
    localStorage.removeItem(CHECKOUT_STORAGE_KEY);
    localStorage.removeItem(PAYMENT_ATTEMPT_KEY);
  } catch (error) {
    // Storage can be unavailable in restricted browser contexts.
  }

  const rawCart = readJson(CART_STORAGE_KEY, [], localStorage);
  const cart = (Array.isArray(rawCart) ? rawCart : []).filter((item) => item && item.url && item.size && Number.isInteger(Number(item.quantity)) && Number(item.quantity) > 0);
  const checkout = readJson(CHECKOUT_STORAGE_KEY, {}, sessionStorage);
  const customer = checkout.customer ? {
    email: normalizeWhitespace(checkout.customer.email).toLowerCase(),
    firstName: normalizeWhitespace(checkout.customer.firstName),
    lastName: normalizeWhitespace(checkout.customer.lastName),
    document: normalizeDigits(checkout.customer.document),
    address: normalizeWhitespace(checkout.customer.address),
    postalCode: normalizeDigits(checkout.customer.postalCode),
    city: normalizeWhitespace(checkout.customer.city),
    phone: normalizeDigits(checkout.customer.phone),
    province: normalizeWhitespace(checkout.customer.province || 'Santa Fe'),
    country: normalizeWhitespace(checkout.customer.country || 'Argentina')
  } : null;

  const root = document.querySelector('[data-payment-root]');
  const statusNode = document.querySelector('[data-payment-status]');
  const submitButton = document.querySelector('[data-payment-submit]');
  const returnReference = new URLSearchParams(window.location.search).get('external_reference');

  const setStatus = (message, state = '') => {
    if (!statusNode) return;
    statusNode.textContent = message;
    statusNode.dataset.state = state;
  };

  const getShippingCost = (postalCode) => (FUNES_POSTAL_CODES.has(normalizeDigits(postalCode)) ? 2000 : 5000);
  const getSubtotal = () => cart.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);
  const getCount = () => cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0);
  const shipping = checkout.shippingCost !== null && checkout.shippingCost !== undefined && Number.isFinite(Number(checkout.shippingCost))
    ? Number(checkout.shippingCost)
    : getShippingCost(customer?.postalCode || '');
  const total = getSubtotal() + shipping;

  const renderItems = () => {
    const itemsNode = document.querySelector('[data-payment-items]');
    if (!itemsNode) return;
    itemsNode.innerHTML = cart.map((item) => `
      <div class="checkout-full-item">
        <div class="checkout-full-item__media">
          <img src="${escapeHtml(item.image || '')}" alt="${escapeHtml(item.title || 'Producto')}">
          <span>${Number(item.quantity)}</span>
        </div>
        <div class="checkout-full-item__info">
          <strong>${escapeHtml(item.title || 'Producto')}</strong>
          <span>Talle: ${escapeHtml(item.size)}</span>
        </div>
        <b>${formatPrice(Number(item.price || 0) * Number(item.quantity || 0))}</b>
      </div>
    `).join('');
  };

  const renderTotals = () => {
    const values = {
      '[data-payment-count]': `${getCount()} artículos`,
      '[data-payment-subtotal]': formatPrice(getSubtotal()),
      '[data-payment-shipping]': formatPrice(shipping),
      '[data-payment-total]': formatPrice(total),
      '[data-payment-grand-total]': formatPrice(total)
    };
    Object.entries(values).forEach(([selector, value]) => {
      const node = document.querySelector(selector);
      if (node) node.textContent = value;
    });
  };

  const renderCustomer = () => {
    const contactNode = document.querySelector('[data-payment-contact]');
    const shippingFullNode = document.querySelector('[data-payment-shipping-full]');
    if (contactNode) contactNode.textContent = customer?.email || '';
    if (shippingFullNode && customer) {
      shippingFullNode.innerHTML = `${escapeHtml(customer.firstName)} ${escapeHtml(customer.lastName)}<br>${escapeHtml(customer.address)}, ${escapeHtml(customer.city)}<br>${escapeHtml(customer.phone)}`;
    }
  };

  const setButton = (label, disabled = false, action = null) => {
    if (!submitButton) return;
    submitButton.textContent = label;
    submitButton.disabled = disabled;
    submitButton.onclick = action;
  };

  const createOrderReference = () => {
    const fingerprintSource = JSON.stringify({
      customer,
      items: cart.map((item) => ({ url: item.url, size: item.size, quantity: Number(item.quantity) }))
    });
    let fingerprintHash = 2166136261;
    for (let index = 0; index < fingerprintSource.length; index += 1) {
      fingerprintHash ^= fingerprintSource.charCodeAt(index);
      fingerprintHash = Math.imul(fingerprintHash, 16777619);
    }
    const fingerprint = (fingerprintHash >>> 0).toString(36);
    const savedAttempt = readJson(PAYMENT_ATTEMPT_KEY, null);
    if (savedAttempt?.id && savedAttempt.fingerprint === fingerprint) return savedAttempt.id;

    let uuid = window.crypto?.randomUUID?.();
    if (!uuid && window.crypto?.getRandomValues) {
      const bytes = window.crypto.getRandomValues(new Uint8Array(16));
      bytes[6] = (bytes[6] & 0x0f) | 0x40;
      bytes[8] = (bytes[8] & 0x3f) | 0x80;
      const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
      uuid = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
    }
    if (!uuid) throw new Error('No se pudo preparar el intento de pago de forma segura. Actualizá la página e intentá de nuevo.');
    const id = `FN-${uuid}`;
    sessionStorage.setItem(PAYMENT_ATTEMPT_KEY, JSON.stringify({ id, fingerprint }));
    return id;
  };

  const startPayment = async () => {
    if (!cart.length || !customer || submitButton?.disabled) return;
    setStatus('Conectando con Mercado Pago…');
    setButton('Conectando con Mercado Pago…', true);

    try {
      const response = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: createOrderReference(),
          customer,
          items: cart.map((item) => ({ url: String(item.url || ''), size: String(item.size || ''), quantity: Number(item.quantity) }))
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok || !result.checkoutUrl) {
        throw new Error(result.error || 'No pudimos iniciar el pago. Intentá de nuevo.');
      }
      setStatus('Abriendo el pago seguro…');
      window.location.assign(result.checkoutUrl);
    } catch (error) {
      setStatus(error.message || 'No pudimos iniciar el pago. Intentá de nuevo.', 'error');
      setButton('Pagar con Mercado Pago', false, startPayment);
    }
  };

  const verifyReturnedPayment = async (externalReference, attempt = 0) => {
    setStatus('Estamos verificando el estado del pago…');
    setButton('Verificando pago…', true);

    try {
      const response = await fetch(`/api/orders?external_reference=${encodeURIComponent(externalReference)}`, { cache: 'no-store' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.ok) throw new Error(result.error || 'No pudimos verificar el pago.');

      if (result.paid) {
        localStorage.removeItem(CART_STORAGE_KEY);
        sessionStorage.removeItem(CHECKOUT_STORAGE_KEY);
        sessionStorage.removeItem(PAYMENT_ATTEMPT_KEY);
        setStatus(`Pago confirmado. Gracias por tu compra, pedido ${result.orderId}.`, 'success');
        setButton('Pago confirmado', true);
        return;
      }

      const finalFailure = ['failed', 'canceled', 'cancelled', 'expired', 'amount_mismatch', 'refunded'].includes(String(result.paymentStatus || '').toLowerCase());
      if (finalFailure) {
        sessionStorage.removeItem(PAYMENT_ATTEMPT_KEY);
        setStatus('El pago no se completó. Tu carrito sigue guardado y podés volver a intentarlo.', 'error');
        setButton('Intentar nuevamente', !cart.length || !customer, startPayment);
        return;
      }

      if (attempt < 4) {
        window.setTimeout(() => verifyReturnedPayment(externalReference, attempt + 1), 2200);
        return;
      }

      setStatus('El pago todavía está pendiente de confirmación. Mercado Pago nos avisará cuando cambie el estado.', 'pending');
      setButton('Pago pendiente', true);
    } catch (error) {
      if (attempt < 2) {
        window.setTimeout(() => verifyReturnedPayment(externalReference, attempt + 1), 2200);
        return;
      }
      setStatus(error.message || 'No pudimos verificar el pago. Volvé a intentar en unos segundos.', 'error');
      setButton(cart.length && customer ? 'Volver a verificar' : 'Volver a la tienda', false, cart.length && customer
        ? () => verifyReturnedPayment(externalReference)
        : () => { window.location.href = 'index.html'; });
    }
  };

  document.querySelector('[data-summary-toggle]')?.addEventListener('click', function() {
    const content = document.querySelector('[data-summary-content]');
    content?.classList.toggle('is-open');
    this.setAttribute('aria-expanded', String(content?.classList.contains('is-open')));
  });

  document.querySelectorAll('[data-payment-back]').forEach((button) => {
    button.addEventListener('click', () => {
      sessionStorage.removeItem(PAYMENT_ATTEMPT_KEY);
      window.location.href = 'checkout.html';
    });
  });

  renderItems();
  renderTotals();
  renderCustomer();

  if (returnReference) {
    verifyReturnedPayment(returnReference);
    return;
  }

  if (!cart.length || !customer) {
    root.innerHTML = `
      <div class="checkout-empty">
        <img src="img/logo.png" alt="Feel Nothing">
        <h1>Faltan datos para continuar</h1>
        <a href="${cart.length ? 'checkout.html' : 'index.html#products'}">${cart.length ? 'Completar datos' : 'Ver productos'}</a>
      </div>
    `;
    return;
  }

  setButton('Pagar con Mercado Pago', false, startPayment);
});
