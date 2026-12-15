document.addEventListener('DOMContentLoaded', () => {
  const whatsappUrl = 'https://wa.me/5493413045521';
  document.body.insertAdjacentHTML('beforeend', `
    <button type="button" class="review-tab" data-review-open aria-label="Leer y dejar opiniones de Feel Nothing">
      <img src="img/feel-nothing-reviews-cropped.png" alt="Reviews · Feel Nothing">
    </button>
    <div class="review-overlay" data-review-overlay></div>
    <section class="reviews-dialog" data-reviews-dialog role="dialog" aria-modal="true" aria-label="Opiniones" aria-hidden="true">
      <div class="reviews-dialog__scroll">
        <section class="reviews-summary" aria-label="Resumen de opiniones">
          <p class="reviews-summary__title">La experiencia Feel Nothing</p>
          <div class="reviews-summary__score"><span class="reviews-stars" data-review-summary-stars aria-label="Sin puntuaciones">☆☆☆☆☆</span><span data-review-average>—</span><span class="reviews-summary__scale">de 5</span></div>
          <p class="reviews-summary__count" data-review-total>Aún no hay opiniones</p>
          <div class="reviews-bars" data-review-bars></div>
          <button type="button" class="reviews-write-button" data-review-write>Dejar una opinión</button>
        </section>
        <form class="review-form" data-review-form hidden>
          <h3>Contanos tu experiencia</h3>
          <div class="review-form__names">
            <label>Nombre<input name="firstName" type="text" maxlength="40" autocomplete="given-name" required></label>
            <label>Apellido<input name="lastName" type="text" maxlength="40" autocomplete="family-name" required></label>
            <label>Correo electrónico<input name="email" type="email" maxlength="254" autocomplete="email" required></label>
          </div>
          <fieldset class="review-rating">
            <legend>Tu puntuación</legend>
            <div class="review-rating__options" role="radiogroup" aria-label="Puntuar de una a cinco estrellas">
              ${[1, 2, 3, 4, 5].map((star) => `<label class="review-rating__option"><input type="radio" name="rating" value="${star}" aria-label="${star} ${star === 1 ? 'estrella' : 'estrellas'}" required><span aria-hidden="true">★</span></label>`).join('')}
            </div>
          </fieldset>
          <label class="review-form__comment">Comentario<textarea name="comment" rows="4" maxlength="1200" minlength="8" placeholder="¿Qué te pareció tu experiencia con Feel Nothing?" required></textarea></label>
          <p class="review-form__error" data-review-error role="alert"></p>
          <button type="submit" class="reviews-submit">Publicar opinión</button>
          <p class="review-form__privacy">Tu correo es obligatorio y no se mostrará junto a tu opinión.</p>
        </form>
        <p class="reviews-status" data-review-status role="status" aria-live="polite"></p>
        <div class="reviews-list" data-reviews-list aria-live="polite"></div>
      </div>
    </section>

    <button type="button" class="chat-launcher" data-chat-open aria-label="Abrir chat de Feel Nothing">
      <img src="img/feel-nothing-chat.png" alt="" aria-hidden="true">
    </button>
    <div class="chat-backdrop" data-chat-backdrop aria-hidden="true"></div>
    <section class="chat-panel" data-chat-panel aria-label="Chat de Feel Nothing" aria-hidden="true">
      <header class="chat-panel__header">
        <div><h2>FEELNOTHING</h2><p>Pedidos, envíos, devoluciones y talles</p></div>
        <button type="button" class="chat-panel__close" data-chat-close aria-label="Cerrar chat"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m19 5-14 14M5 5l14 14"></path></svg></button>
      </header>
      <div class="chat-messages" data-chat-messages aria-live="polite" aria-relevant="additions">
        <div class="chat-message chat-message--assistant">
          <p>¡Hola! Soy el asistente de Feel Nothing 🤍 ¿En qué puedo ayudarte?</p>
          <time data-chat-greeting-time></time>
        </div>
        <div class="chat-quick-questions" data-chat-quick-questions aria-label="Preguntas frecuentes">
          <button type="button" class="chat-quick-question">¿Dónde está mi pedido?</button>
          <button type="button" class="chat-quick-question">Quiero hacer un cambio o devolución</button>
          <button type="button" class="chat-quick-question">¿Qué talle me recomiendan?</button>
          <button type="button" class="chat-quick-question">Envíos y plazos de entrega</button>
        </div>
      </div>
      <form class="chat-composer" data-chat-form>
        <label class="chat-composer__input"><input type="text" data-chat-input aria-label="Mensaje" autocomplete="off"></label>
        <button type="submit" class="chat-send" aria-label="Enviar mensaje">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m22 2-7 20-4-9-9-4Z"></path><path d="M22 2 11 13"></path></svg>
        </button>
      </form>
    </section>
  `);

  const reviewTab = document.querySelector('[data-review-open]');
  const reviewOverlay = document.querySelector('[data-review-overlay]');
  const reviewDialog = document.querySelector('[data-reviews-dialog]');
  const reviewForm = document.querySelector('[data-review-form]');
  const reviewList = document.querySelector('[data-reviews-list]');
  const reviewError = document.querySelector('[data-review-error]');
  const reviewStatus = document.querySelector('[data-review-status]');
  const demoReviews = [
    { id: 'FN-DEMO-001', firstName: 'Camila', lastName: 'Ríos', rating: 5, comment: 'Me encantó la calidad de la remera y el calce. Llegó todo impecable, seguro vuelvo a comprar.', createdAt: '2026-12-12T15:30:00.000Z', isDemo: true },
    { id: 'FN-DEMO-002', firstName: 'Tomás', lastName: 'Fernández', rating: 5, comment: 'El buzo es súper cómodo y la tela se siente buenísima. Me ayudaron con el talle por WhatsApp y me quedó perfecto.', createdAt: '2026-12-10T18:15:00.000Z', isDemo: true },
    { id: 'FN-DEMO-003', firstName: 'Lucía', lastName: 'Benítez', rating: 4, comment: 'Muy buena atención y el pedido llegó en perfecto estado. La bermuda tiene un calce genial.', createdAt: '2026-12-08T13:00:00.000Z', isDemo: true },
    { id: 'FN-DEMO-004', firstName: 'Diego', lastName: 'Aguirre', rating: 5, comment: 'La remera tiene un calce buenísimo y la tela es muy cómoda. Me gustó mucho cómo queda.', createdAt: '2026-12-06T16:20:00.000Z', isDemo: true },
    { id: 'FN-DEMO-005', firstName: 'Sofía', lastName: 'Martínez', rating: 4, comment: 'Me encantó el diseño del buzo y la atención para elegir el talle fue muy buena.', createdAt: '2026-12-04T11:45:00.000Z', isDemo: true }
  ];
  let reviews = [...demoReviews];
  let previousFocus = null;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const dateLabel = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' }).format(date);
  };
  const reviewStarPath = 'M12 2.25 14.98 8.3 21.65 9.27 16.82 13.98 17.96 20.63 12 17.49 6.04 20.63 7.18 13.98 2.35 9.27 9.02 8.3 12 2.25Z';
  const renderRatingStars = (rating) => {
    const normalizedRating = Math.max(0, Math.min(5, Number(rating) || 0));
    return Array.from({ length: 5 }, (_, index) => {
      const fill = Math.max(0, Math.min(1, normalizedRating - index));
      const fillPath = fill > 0
        ? `<path d="${reviewStarPath}" fill="currentColor" style="clip-path:inset(0 ${((1 - fill) * 100).toFixed(2)}% 0 0)"></path>`
        : '';
      return `<svg class="review-star-icon" viewBox="0 0 24 24" aria-hidden="true">${fillPath}<path d="${reviewStarPath}" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"></path></svg>`;
    }).join('');
  };

  const renderReviews = () => {
    const publishedReviews = reviews.filter((review) => !review.isDemo);
    const total = publishedReviews.length;
    const average = total ? publishedReviews.reduce((sum, item) => sum + Number(item.rating), 0) / total : 0;
    document.querySelector('[data-review-average]').textContent = total ? average.toFixed(2) : '—';
    const summaryStars = document.querySelector('[data-review-summary-stars]');
    summaryStars.innerHTML = renderRatingStars(average);
    summaryStars.setAttribute('aria-label', total ? `${average.toFixed(2)} de 5 estrellas` : 'Sin puntuaciones todavía');
    document.querySelector('[data-review-total]').textContent = total === 1
      ? 'Basado en 1 opinión'
      : total
        ? `Basado en ${total} opiniones`
        : reviews.length
          ? `${reviews.length} comentarios de muestra`
          : 'Sé la primera persona en dejar una opinión';
    const bars = document.querySelector('[data-review-bars]');
    bars.innerHTML = [5, 4, 3, 2, 1].map((star) => {
      const count = publishedReviews.filter((review) => Number(review.rating) === star).length;
      const width = total ? (count / total) * 100 : 0;
      const rowStars = renderRatingStars(star);
      return `<div class="reviews-bar-row"><span class="reviews-bar-row__stars" role="img" aria-label="${star} de 5 estrellas">${rowStars}</span><span class="reviews-bar"><i style="width:${width}%"></i></span><span class="reviews-bar-row__count">${count}</span></div>`;
    }).join('');

    const sortedReviews = [...reviews].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    reviewList.innerHTML = sortedReviews.length
      ? sortedReviews.map((review) => `
        <article class="review-card">
          <div class="review-card__top"><strong>${escapeHtml(review.firstName)} ${escapeHtml(review.lastName)}</strong><span class="review-card__meta">${review.isDemo ? '<span class="review-demo-badge">Ejemplo</span>' : ''}<time>${dateLabel(review.createdAt)}</time></span></div>
          <div class="review-card__stars" role="img" aria-label="${Number(review.rating)} de 5 estrellas">${renderRatingStars(Number(review.rating))}</div>
          <p>${escapeHtml(review.comment)}</p>
        </article>`).join('')
      : '<p class="reviews-empty">Todavía no hay opiniones publicadas. Si compraste en Feel Nothing, contanos cómo fue tu experiencia.</p>';
  };

  const loadReviews = async () => {
    try {
      const response = await fetch('/api/reviews', { headers: { Accept: 'application/json' } });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'No se pudieron cargar las opiniones.');
      const publishedReviews = Array.isArray(payload.reviews) ? payload.reviews : [];
      const reviewsById = new Map([...demoReviews, ...publishedReviews].map((review) => [review.id, review]));
      reviews = [...reviewsById.values()];
      reviewStatus.textContent = publishedReviews.some((review) => !review.isDemo) ? '' : 'Mostrando comentarios de ejemplo.';
    } catch (error) {
      reviews = [...demoReviews];
      reviewStatus.textContent = 'Mostrando comentarios de ejemplo.';
    }
    renderReviews();
  };

  const openReviews = async () => {
    previousFocus = document.activeElement;
    reviewDialog.classList.add('is-open');
    reviewOverlay.classList.add('is-open');
    reviewDialog.setAttribute('aria-hidden', 'false');
    document.body.classList.add('reviews-open');
    reviewStatus.textContent = 'Mostrando comentarios de ejemplo.';
    renderReviews();
    await loadReviews();
    document.querySelector('[data-review-write]').focus();
  };
  const closeReviews = () => {
    reviewDialog.classList.remove('is-open');
    reviewOverlay.classList.remove('is-open');
    reviewDialog.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('reviews-open');
    previousFocus?.focus();
  };

  reviewTab.addEventListener('click', openReviews);
  let previousScrollY = window.scrollY;
  let scrollDirection = 0;
  let scrollDistance = 0;
  let scrollFramePending = false;
  let scrollIdleTimer = 0;
  const mobileViewport = window.matchMedia('(max-width: 600px)');
  const setReviewTabHidden = (hidden) => {
    if (hidden && document.activeElement === reviewTab) hidden = false;
    reviewTab.classList.toggle('is-scroll-hidden', hidden);
    reviewTab.setAttribute('aria-hidden', String(hidden));
    reviewTab.tabIndex = hidden ? -1 : 0;
  };

  window.addEventListener('scroll', () => {
    window.clearTimeout(scrollIdleTimer);
    scrollIdleTimer = window.setTimeout(() => {
      scrollIdleTimer = 0;
      scrollDirection = 0;
      scrollDistance = 0;
      setReviewTabHidden(false);
    }, mobileViewport.matches ? 950 : 700);

    if (scrollFramePending) return;
    scrollFramePending = true;

    window.requestAnimationFrame(() => {
      const currentScrollY = Math.max(0, window.scrollY);
      const scrollDelta = currentScrollY - previousScrollY;
      previousScrollY = currentScrollY;
      scrollFramePending = false;

      if (currentScrollY <= 48 || reviewDialog.classList.contains('is-open') || document.body.classList.contains('menu-open')) {
        window.clearTimeout(scrollIdleTimer);
        scrollIdleTimer = 0;
        scrollDirection = 0;
        scrollDistance = 0;
        setReviewTabHidden(false);
        return;
      }

      if (Math.abs(scrollDelta) < 1) return;
      const nextDirection = Math.sign(scrollDelta);
      if (nextDirection !== scrollDirection) {
        scrollDirection = nextDirection;
        scrollDistance = 0;
      }
      scrollDistance += Math.abs(scrollDelta);

      const threshold = mobileViewport.matches
        ? (scrollDirection > 0 ? 120 : 32)
        : 14;

      if (scrollDistance >= threshold) {
        setReviewTabHidden(scrollDirection > 0);
        scrollDistance = 0;
      }
    });
  }, { passive: true });

  reviewOverlay.addEventListener('click', closeReviews);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && reviewDialog.classList.contains('is-open')) closeReviews();
  });
  document.querySelector('[data-review-write]').addEventListener('click', () => {
    reviewForm.hidden = false;
    reviewForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    reviewForm.elements.firstName.focus({ preventScroll: true });
  });
  reviewForm.querySelectorAll('input[name="rating"]').forEach((input) => input.addEventListener('change', () => {
    reviewError.textContent = '';
  }));

  reviewForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    reviewError.textContent = '';
    const formData = new FormData(reviewForm);
    const entry = {
      firstName: String(formData.get('firstName') || '').trim(),
      lastName: String(formData.get('lastName') || '').trim(),
      email: String(formData.get('email') || '').trim(),
      rating: Number(formData.get('rating')),
      comment: String(formData.get('comment') || '').trim()
    };
    if (!entry.rating) {
      reviewError.textContent = 'Elegí una puntuación de estrellas.';
      return;
    }
    if (!entry.firstName || !entry.lastName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(entry.email) || entry.comment.length < 8) {
      reviewError.textContent = 'Completá nombre, apellido, un correo válido y un comentario de al menos 8 caracteres.';
      return;
    }

    const submitButton = reviewForm.querySelector('[type="submit"]');
    submitButton.disabled = true;
    submitButton.textContent = 'Publicando…';
    try {
      const response = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(entry)
      });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'No se pudo publicar.');
      reviews.unshift(payload.review);
      reviewForm.reset();
      reviewStatus.textContent = 'Gracias por compartir tu experiencia.';
      renderReviews();
      reviewForm.hidden = true;
    } catch (error) {
      reviewError.textContent = error instanceof TypeError
        ? 'No se pudo conectar con el servicio de opiniones. Intentá de nuevo más tarde.'
        : error.message || 'No se pudo publicar tu opinión. Intentá de nuevo.';
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Publicar opinión';
    }
  });

  const chatLauncher = document.querySelector('[data-chat-open]');
  const chatBackdrop = document.querySelector('[data-chat-backdrop]');
  const chatPanel = document.querySelector('[data-chat-panel]');
  const chatMessages = document.querySelector('[data-chat-messages]');
  const chatInput = document.querySelector('[data-chat-input]');
  const chatForm = document.querySelector('[data-chat-form]');
  const quickQuestions = document.querySelector('[data-chat-quick-questions]');
  const chatTime = (date = new Date()) => new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(date);
  document.querySelector('[data-chat-greeting-time]').textContent = chatTime();

  const setChatOpen = (open) => {
    chatPanel.classList.toggle('is-open', open);
    chatPanel.setAttribute('aria-hidden', String(!open));
    chatBackdrop.classList.toggle('is-open', open);
    chatBackdrop.setAttribute('aria-hidden', String(!open));
    chatLauncher.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('chat-open', open);
    window.setTimeout(() => (open ? chatPanel.querySelector('[data-chat-close]') : chatLauncher).focus(), 120);
  };
  const appendChatMessage = (text, from = 'assistant', link = '') => {
    const message = document.createElement('div');
    message.className = `chat-message chat-message--${from}`;
    const bubble = document.createElement('p');
    bubble.textContent = text;
    message.appendChild(bubble);
    if (link) {
      const anchor = document.createElement('a');
      anchor.href = link;
      anchor.target = '_blank';
      anchor.rel = 'noopener noreferrer';
      anchor.className = 'chat-message__link';
      anchor.textContent = 'Abrir WhatsApp';
      message.appendChild(anchor);
    }
    const time = document.createElement('time');
    time.textContent = chatTime();
    message.appendChild(time);
    chatMessages.appendChild(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
  };
  const replyFor = (text) => {
    const query = text.toLocaleLowerCase('es');
    if (/cambio|devoluci[oó]n|reintegro/.test(query)) return { text: '¡Claro! 🤍 Escribinos por WhatsApp con tu número de pedido y contanos qué prenda querés cambiar o devolver. Te ayudamos a coordinarlo.', link: whatsappUrl };
    if (/talle|talla|medida/.test(query)) return { text: '¡Te ayudamos a elegir! 🤍 En cada prenda podés ver los talles disponibles. Mandanos por WhatsApp qué modelo te gusta y tus medidas, y te orientamos.', link: whatsappUrl };
    if (/pago|cuota|tarjeta|transferencia/.test(query)) return { text: 'Algunas prendas tienen 3 cuotas sin interés. Revisá las opciones disponibles en la ficha del producto y al finalizar la compra.' };
    if (/pedido|compra|seguimiento|estado/.test(query)) return { text: '¡Hola! 🤍 Para consultar el estado de tu pedido, escribinos por WhatsApp con tu número de compra y te ayudamos a ubicarlo.', link: whatsappUrl };
    if (/env[ií]o|entrega|c[oó]digo postal|correo|plazo/.test(query)) return { text: 'El costo de envío aparece en el checkout cuando ingresás tu código postal. Para consultar el plazo en tu zona, escribinos por WhatsApp con tu localidad o código postal y te confirmamos.', link: whatsappUrl };
    return { text: 'Puedo orientarte sobre talles, envíos y pagos. Para atención personalizada, escribinos por WhatsApp.', link: whatsappUrl };
  };

  const sendChatQuestion = (text) => {
    appendChatMessage(text, 'user');
    quickQuestions?.remove();
    window.setTimeout(() => {
      const reply = replyFor(text);
      appendChatMessage(reply.text, 'assistant', reply.link || '');
    }, 380);
  };

  chatLauncher.addEventListener('click', () => setChatOpen(!chatPanel.classList.contains('is-open')));
  chatBackdrop.addEventListener('click', () => setChatOpen(false));
  document.querySelector('[data-chat-close]').addEventListener('click', () => setChatOpen(false));
  quickQuestions?.addEventListener('click', (event) => {
    const button = event.target.closest('.chat-quick-question');
    if (button) sendChatQuestion(button.textContent.trim());
  });
  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = '';
    sendChatQuestion(text);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && chatPanel.classList.contains('is-open')) setChatOpen(false);
  });
});
