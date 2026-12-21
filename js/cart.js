document.addEventListener('DOMContentLoaded', () => {
  const STORAGE_KEY = 'feelnothing-cart';
  const FREE_SHIPPING_THRESHOLD = 100000;
  const currencyFormatter = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });

  const readCart = () => {
    try {
      const parsedCart = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
      if (!Array.isArray(parsedCart)) return [];

      return parsedCart.map((item) => {
        if (item.image && item.image.includes('imgremeras/')) {
          item.image = item.image.replace(/ /g, '-');
        }
        return item;
      });
    } catch (error) {
      return [];
    }
  };

  const writeCart = (cart) => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cart));
  };

  const parsePrice = (value) => {
    if (!value) return 0;

    const normalized = value.toString().replace(/[^\d,]/g, '').replace(/\./g, '').replace(',', '.');
    const amount = Number.parseFloat(normalized);
    return Number.isFinite(amount) ? amount : 0;
  };

  const formatPrice = (value) => currencyFormatter.format(value || 0);

  const escapeHtml = (value) =>
    String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const slugify = (value) =>
    String(value ?? '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

  const normalizeCartImage = (image) => {
    const value = String(image || '');
    return value.includes('imgremeras/') ? value.replace(/ /g, '-') : value;
  };

  const isPhotoOne = (src) => /(?:^|[ -])1\.[a-z0-9]+(?:$|\?)/i.test(String(src || ''));

  const getProductFirstImage = () => {
    const stageImages = Array.from(document.querySelectorAll('[data-product-stage] img'));
    const photoOne = stageImages.find((img) => isPhotoOne(img.getAttribute('src')));
    const firstStageImage = stageImages[0]?.getAttribute('src');
    const firstThumbImage = document.querySelector('[data-product-thumb]')?.getAttribute('data-image');

    return normalizeCartImage(photoOne?.getAttribute('src') || firstStageImage || firstThumbImage || '');
  };

  const ensureDrawer = () => {
    if (document.querySelector('[data-cart-drawer]')) return;

    document.body.insertAdjacentHTML(
      'beforeend',
      `
        <div class="cart-drawer-backdrop" data-cart-backdrop></div>
        <aside class="cart-drawer" data-cart-drawer aria-hidden="true" aria-labelledby="cart-drawer-title">
          <div class="cart-drawer__header">
            <div>
              <p class="cart-drawer__eyebrow">Tu compra</p>
              <h2 id="cart-drawer-title" class="cart-drawer__title">Carrito</h2>
            </div>
            <button type="button" class="cart-drawer__close" aria-label="Cerrar carrito" data-cart-close>
              <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 6 6 18"></path>
                <path d="m6 6 12 12"></path>
              </svg>
            </button>
          </div>
          <div class="cart-drawer__body" data-cart-body></div>
          <div class="cart-drawer__footer">
            <div class="cart-drawer__summary">
              <span>Total</span>
              <strong data-cart-subtotal>$0</strong>
            </div>
            <button type="button" class="cart-drawer__checkout" data-cart-checkout disabled>Pagar</button>
            <p class="cart-drawer__hint" data-cart-hint>Suma tus prendas favoritas para cerrar el pedido.</p>
          </div>
        </aside>
      `
    );
  };

  ensureDrawer();

  const ensureCartPromo = () => {
    const drawer = document.querySelector('[data-cart-drawer]');
    const header = drawer?.querySelector('.cart-drawer__header');

    if (!drawer || !header || drawer.querySelector('.cart-drawer__shipping')) return;

    header.insertAdjacentHTML(
      'afterend',
      `
        <div class="cart-drawer__shipping" aria-label="Progreso de envio gratis">
          <p class="cart-drawer__shipping-title" data-cart-shipping-title></p>
          <div class="cart-drawer__shipping-track">
            <span data-cart-shipping-progress></span>
          </div>
        </div>
      `
    );
  };

  ensureCartPromo();

  const ensureCartRecommendations = () => {
    const drawer = document.querySelector('[data-cart-drawer]');
    const body = drawer?.querySelector('[data-cart-body], .cart-drawer__body');
    if (!drawer || !body || drawer.querySelector('[data-cart-recommendations]')) return;
    body.insertAdjacentHTML('afterend', '<section class="cart-drawer__recommendations" data-cart-recommendations aria-label="Completa el look"></section>');
  };

  ensureCartRecommendations();

  const cartToggle = document.querySelector('[data-cart-toggle]');
  const cartDrawer = document.querySelector('[data-cart-drawer]');
  const cartBackdrop = document.querySelector('[data-cart-backdrop]');
  const cartBody = cartDrawer?.querySelector('[data-cart-body]') || cartDrawer?.querySelector('.cart-drawer__body');
  const cartSubtotal = cartDrawer?.querySelector('[data-cart-subtotal]') || cartDrawer?.querySelector('.cart-drawer__summary strong');
  const cartCheckout = cartDrawer?.querySelector('[data-cart-checkout]') || cartDrawer?.querySelector('.cart-drawer__checkout');
  const cartHint = cartDrawer?.querySelector('[data-cart-hint]') || cartDrawer?.querySelector('.cart-drawer__hint');
  const cartRecommendations = cartDrawer?.querySelector('[data-cart-recommendations]');
  const cartShipping = cartDrawer?.querySelector('.cart-drawer__shipping');
  const cartShippingTitle = cartDrawer?.querySelector('[data-cart-shipping-title]') || cartDrawer?.querySelector('.cart-drawer__shipping-title');
  const cartShippingProgress = cartDrawer?.querySelector('[data-cart-shipping-progress]') || cartDrawer?.querySelector('.cart-drawer__shipping-track span');
  const badgeNodes = document.querySelectorAll('.site-header-action__badge');

  const openCart = () => {
    if (!cartDrawer || !cartBackdrop || !cartToggle) return;

    renderCart();
    cartDrawer.classList.add('is-open');
    cartBackdrop.classList.add('is-open');
    document.body.classList.add('cart-open');
    cartDrawer.setAttribute('aria-hidden', 'false');
    cartToggle.setAttribute('aria-expanded', 'true');
  };

  const closeCart = () => {
    if (!cartDrawer || !cartBackdrop || !cartToggle) return;

    cartDrawer.classList.remove('is-open');
    cartBackdrop.classList.remove('is-open');
    document.body.classList.remove('cart-open');
    cartDrawer.setAttribute('aria-hidden', 'true');
    cartToggle.setAttribute('aria-expanded', 'false');
  };

  const getCartCount = (cart) => cart.reduce((total, item) => total + item.quantity, 0);
  const getSubtotal = (cart) => cart.reduce((total, item) => total + item.price * item.quantity, 0);

  const updateShippingProgress = (subtotal) => {
    if (!cartShipping || !cartShippingTitle || !cartShippingProgress) return;

    const progress = Math.min((subtotal / FREE_SHIPPING_THRESHOLD) * 100, 100);
    const remaining = Math.max(FREE_SHIPPING_THRESHOLD - subtotal, 0);
    const hasFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;

    cartShipping.classList.toggle('is-complete', hasFreeShipping);
    cartShippingTitle.textContent = hasFreeShipping
      ? 'HAS DESBLOQUEADO ENVIO GRATIS EN TU PEDIDO!'
      : `SUMA ${formatPrice(remaining)} Y CONSIGUE ENVIO GRATIS`;
    cartShippingProgress.style.width = `${progress}%`;
  };

  const scrollProductsShowcase = ({ behavior = 'smooth' } = {}) => {
    const showcase = document.querySelector('#products .products-showcase-grid');
    if (!showcase) return false;

    const rect = showcase.getBoundingClientRect();
    const targetTop = window.scrollY + rect.top - (window.innerHeight - rect.height) / 2;

    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior
    });

    return true;
  };

  const normalizePageName = (value) => {
    const page = String(value || '').split('/').pop();
    if (!page || page === '') return 'index.html';
    return page;
  };

  const isSamePageProductsLink = (anchor) => {
    const href = anchor.getAttribute('href') || '';
    if (!href.includes('#products')) return false;
    if (href.startsWith('#')) return true;

    try {
      const url = new URL(anchor.href, window.location.href);
      return normalizePageName(url.pathname) === normalizePageName(window.location.pathname);
    } catch (error) {
      return false;
    }
  };

  const bindCloseButtons = () => {
    document.querySelectorAll('[data-cart-close]').forEach((button) => {
      button.onclick = (event) => {
        closeCart();

        if (button.tagName === 'A' && isSamePageProductsLink(button)) {
          event.preventDefault();
          history.pushState(null, '', '#products');
          window.requestAnimationFrame(() => scrollProductsShowcase());
        }
      };
    });
  };

  const handleProductsHash = ({ behavior = 'auto' } = {}) => {
    if (window.location.hash !== '#products') return;
    window.requestAnimationFrame(() => scrollProductsShowcase({ behavior }));
  };

  window.addEventListener('load', () => handleProductsHash());
  window.addEventListener('hashchange', () => {
    if (window.location.hash === '#products') {
      scrollProductsShowcase();
    }
  });

  const updateQuantity = (id, nextQuantity) => {
    const nextCart = readCart()
      .map((item) => (item.id === id ? { ...item, quantity: nextQuantity } : item))
      .filter((item) => item.quantity > 0);

    writeCart(nextCart);
    renderCart();
  };

  const getCartRecommendations = (cart) => {
    const cartUrls = new Set(cart.map((item) => {
      try { return new URL(item.url || '', window.location.href).pathname; } catch { return ''; }
    }));
    const fromPage = [];
    for (const card of document.querySelectorAll('.catalog-card')) {
      if (cartRecommendations?.contains(card)) continue;
      const image = card.querySelector('[data-product-main]');
      const title = card.querySelector('h3')?.textContent?.trim();
      const priceText = card.querySelector('.catalog-card__body p')?.textContent?.trim();
      const url = card.getAttribute('href') || '';
      const photo = Array.from(card.querySelectorAll('img')).find((img) => isPhotoOne(img.getAttribute('src')));
      const imageSrc = normalizeCartImage(photo?.getAttribute('src') || image?.dataset.imgLifestyle || image?.dataset.imgProduct || image?.getAttribute('src') || '');
      if (!title || !priceText || !imageSrc || cartUrls.has(new URL(url, window.location.href).pathname)) continue;
      fromPage.push({ title, priceText, url, image: imageSrc });
      if (fromPage.length === 4) break;
    }

    const fallback = [
      { title: 'REMERA YOUR FEEL', priceText: '$30.000', url: 'remera-your-fn-beige.html', image: 'imgremeras/beige-1.webp' },
      { title: 'PANT AZUL', priceText: '$52.000', url: 'pantalon-baggy-azul.html', image: 'imgpantalones/jean azul 1.webp' },
      { title: 'BUZO UNRULY SCENE', priceText: '$48.500', url: 'buzo-unruly-scene.html', image: 'imgbuzos/buzo negro 1.webp' },
      { title: 'POLO VERDE', priceText: '$46.000', url: 'polo-verde.html', image: 'imgbuzos/polo verde 1.webp' }
    ].filter((item) => !cartUrls.has(new URL(item.url, window.location.href).pathname));

    return [...fromPage, ...fallback].filter((item, index, all) => all.findIndex((candidate) => candidate.url === item.url) === index).slice(0, 4);
  };

  const renderCartRecommendations = (cart) => {
    if (!cartRecommendations) return;
    const items = getCartRecommendations(cart);
    cartRecommendations.innerHTML = items.length ? `
      <h3 class="cart-drawer__recommendations-title">${cart.length === 0 ? 'RECOMENDADOS' : 'COMPLETA EL LOOK'}</h3>
      <div class="cart-drawer__recommendations-track">
        ${items.map((item) => `
          <a class="cart-suggest-card catalog-card" href="${escapeHtml(item.url)}">
            <div class="cart-suggest-card__media">
              <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" data-product-main data-img-product="${escapeHtml(item.image)}" loading="lazy">
              <button type="button" class="quick-add-btn cart-suggest-card__add" data-product-title="${escapeHtml(item.title)}" data-product-price="${escapeHtml(item.priceText)}" data-product-image="${escapeHtml(item.image)}" data-product-url="${escapeHtml(item.url)}" aria-label="Elegir talle de ${escapeHtml(item.title)}">+</button>
            </div>
            <div class="cart-suggest-card__info"><h3>${escapeHtml(item.title)}</h3><p>${escapeHtml(item.priceText)}</p></div>
          </a>`).join('')}
      </div>` : '';
  };

  const renderCartBadge = (cart) => {
    const itemCount = getCartCount(cart);
    badgeNodes.forEach((badge) => {
      badge.textContent = String(itemCount);
      badge.classList.toggle('is-empty', itemCount === 0);
    });
  };

  const renderCart = () => {
    const cart = readCart();
    const subtotal = getSubtotal(cart);
    renderCartBadge(cart);

    if (!cartBody || !cartSubtotal || !cartCheckout || !cartHint) return;

    cartSubtotal.textContent = formatPrice(subtotal);
    cartCheckout.disabled = cart.length === 0;
    cartCheckout.textContent = 'Pagar';
    cartDrawer?.classList.toggle('cart-drawer--empty', cart.length === 0);
    cartDrawer?.classList.remove('cart-drawer--checkout');
    cartShipping?.classList.remove('is-hidden');
    updateShippingProgress(subtotal);
    renderCartRecommendations(cart);

    if (cart.length === 0) {
      cartBody.innerHTML = `
        <div class="cart-drawer__empty">
          <div class="cart-drawer__empty-copy">
            <h3>Tu carrito está vacío</h3>
            <p>¿No sabes por dónde empezar?</p>
          </div>
          <nav class="cart-drawer__empty-categories" aria-label="Explorar categorías">
            <a href="remeras.html" data-cart-close>REMERAS</a>
            <a href="buzos.html" data-cart-close>BUZOS</a>
            <a href="pantalones.html" data-cart-close>PANTALONES</a>
            <a href="bermudas.html" data-cart-close>BERMUDAS</a>
            <a href="polo-verde.html" data-cart-close>POLOS</a>
          </nav>
        </div>
      `;
      cartHint.textContent = '';
      bindCloseButtons();
      return;
    }

    cartBody.innerHTML = `
      <div class="cart-drawer__items">
        ${cart
          .map(
            (item) => `
              <article class="cart-item">
                <a href="${escapeHtml(item.url || 'index.html')}" class="cart-item__image-link">
                  <img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" class="cart-item__image">
                </a>
                <div class="cart-item__content">
                  <div class="cart-item__top">
                    <div class="cart-item__info">
                      <a href="${escapeHtml(item.url || 'index.html')}" class="cart-item__title-link">
                        <p class="cart-item__title">${escapeHtml(item.title)}</p>
                      </a>
                      <p class="cart-item__price">${formatPrice(item.price)}</p>
                      <p class="cart-item__meta">TALLE ${escapeHtml(item.size)}</p>
                    </div>
                    <button type="button" class="cart-item__remove" data-cart-remove="${escapeHtml(item.id)}">ELIMINAR</button>
                  </div>
                  <div class="cart-item__quantity" aria-label="Cantidad">
                    <button type="button" class="cart-item__quantity-btn" data-cart-decrease="${escapeHtml(item.id)}">-</button>
                    <span class="cart-item__quantity-value">${item.quantity}</span>
                    <button type="button" class="cart-item__quantity-btn" data-cart-increase="${escapeHtml(item.id)}">+</button>
                  </div>
                </div>
              </article>
            `
          )
          .join('')}
      </div>
    `;

    cartHint.textContent = 'Envío calculado al finalizar la compra.';

    cartBody.querySelectorAll('[data-cart-remove]').forEach((button) => {
      button.addEventListener('click', () => updateQuantity(button.dataset.cartRemove, 0));
    });

    cartBody.querySelectorAll('[data-cart-decrease]').forEach((button) => {
      button.addEventListener('click', () => {
        const item = readCart().find((entry) => entry.id === button.dataset.cartDecrease);
        if (item) updateQuantity(item.id, item.quantity - 1);
      });
    });

    cartBody.querySelectorAll('[data-cart-increase]').forEach((button) => {
      button.addEventListener('click', () => {
        const item = readCart().find((entry) => entry.id === button.dataset.cartIncrease);
        if (item) updateQuantity(item.id, item.quantity + 1);
      });
    });
  };

  const addToCart = (product) => {
    const cart = readCart();
    const existingItem = cart.find((item) => item.id === product.id);

    if (existingItem) {
      existingItem.quantity += 1;
    } else {
      cart.push({ ...product, quantity: 1 });
    }

    writeCart(cart);
    openCart();
  };

  document.addEventListener('cart:add', (event) => {
    if (event.detail?.product) addToCart(event.detail.product);
  });

  cartToggle?.addEventListener('click', () => {
    if (cartDrawer?.classList.contains('is-open')) {
      closeCart();
    } else {
      openCart();
    }
  });

  cartBackdrop?.addEventListener('click', closeCart);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && cartDrawer?.classList.contains('is-open')) closeCart();
  });

  bindCloseButtons();

  const detailAddButton = document.querySelector('.product-detail-btn--primary');
  detailAddButton?.addEventListener('click', (event) => {
    event.preventDefault();

    const title = document.querySelector('.product-detail-title')?.textContent?.trim();
    const priceText = document.querySelector('.product-detail-price')?.textContent?.trim();
    const image = getProductFirstImage();
    const size = detailAddButton.dataset.selectedSize?.trim();

    if (!size) {
      detailAddButton.textContent = 'SELECCIONA UN TALLE';
      detailAddButton.classList.add('is-prompt');
      return;
    }

    if (!title || !priceText || !image) return;

    detailAddButton.textContent = detailAddButton.dataset.defaultLabel || 'AGREGAR AL CARRITO';
    detailAddButton.classList.remove('is-prompt');

    addToCart({
      id: `${slugify(window.location.pathname || title) || slugify(title)}-${slugify(size)}`,
      title,
      price: parsePrice(priceText),
      image,
      size,
      url: window.location.pathname.split('/').pop() || 'index.html'
    });
  });

  cartCheckout?.addEventListener('click', () => {
    if (readCart().length) window.location.href = 'checkout.html?from=cart';
  });

  renderCartBadge(readCart());
});
