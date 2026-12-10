document.addEventListener('DOMContentLoaded', () => {
  const whatsappUrl = 'https://wa.me/5493413045521';
  document.body.insertAdjacentHTML('beforeend', `
    <button type="button" class="review-tab" data-review-open aria-label="Leer y dejar opiniones de Feel Nothing">
      <img src="img/feel-nothing-reviews-cropped.png" alt="Reviews · Feel Nothing">
    </button>
    <div class="review-overlay" data-review-overlay></div>
    <section class="reviews-dialog" data-reviews-dialog role="dialog" aria-modal="true" aria-labelledby="reviews-title" aria-hidden="true">
      <header class="reviews-dialog__header">
        <div>
          <p class="reviews-dialog__eyebrow">FEEL NOTHING COMMUNITY</p>
          <h2 id="reviews-title">Opiniones de la comunidad</h2>
        </div>
        <button type="button" class="reviews-dialog__close" data-review-close aria-label="Cerrar opiniones">×</button>
      </header>
      <div class="reviews-dialog__scroll">
        <section class="reviews-summary" aria-label="Resumen de opiniones">
          <p class="reviews-summary__title">La experiencia Feel Nothing</p>
          <div class="reviews-summary__score"><span data-review-average>—</span><span class="reviews-stars" data-review-summary-stars aria-label="Sin puntuaciones">☆☆☆☆☆</span></div>
          <p class="reviews-summary__count" data-review-total>Aún no hay opiniones</p>
          <div class="reviews-bars" data-review-bars></div>
          <button type="button" class="reviews-write-button" data-review-write>Dejar una opinión</button>
        </section>
        <form class="review-form" data-review-form hidden>
          <h3>Contanos tu experiencia</h3>
          <div class="review-form__names">
            <label>Nombre<input name="firstName" type="text" maxlength="40" autocomplete="given-name" required></label>
            <label>Apellido<input name="lastName" type="text" maxlength="40" autocomplete="family-name" required></label>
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
          <p class="review-form__privacy">Solo pedimos tu nombre, apellido, puntuación y comentario.</p>
        </form>
        <p class="reviews-status" data-review-status role="status" aria-live="polite"></p>
        <div class="reviews-list" data-reviews-list aria-live="polite"></div>
      </div>
    </section>

    <button type="button" class="chat-launcher" data-chat-open aria-label="Abrir chat de Feel Nothing">
      <img src="img/feel-nothing-chat.png" alt="" aria-hidden="true">
    </button>
    <section class="chat-panel" data-chat-panel aria-label="Chat de Feel Nothing" aria-hidden="true">
      <header class="chat-panel__header">
        <div><h2>FEELNOTHING</h2><p>Pedidos, envíos, devoluciones y talles</p></div>
        <button type="button" class="chat-panel__close" data-chat-close aria-label="Cerrar chat">×</button>
      </header>
      <div class="chat-messages" data-chat-messages aria-live="polite" aria-relevant="additions">
        <div class="chat-message chat-message--assistant">
          <p>¡Hola! Soy el asistente de Feel Nothing 🤍 ¿En qué puedo ayudarte?</p>
          <time data-chat-greeting-time></time>
        </div>
      </div>
      <form class="chat-composer" data-chat-form>
        <button type="button" class="chat-attach" data-chat-attach aria-label="Adjuntar un archivo">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.4 11.1-8.8 8.8a5.1 5.1 0 0 1-7.2-7.2l9.2-9.2a3.4 3.4 0 0 1 4.8 4.8l-9.2 9.2a1.7 1.7 0 0 1-2.4-2.4l8.1-8.1"></path></svg>
        </button>
        <input type="file" data-chat-file hidden>
        <label class="chat-composer__input"><span class="sr-only">Escribí un mensaje</span><input type="text" data-chat-input placeholder="Escribí tu mensaje…" autocomplete="off"></label>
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
  let reviews = [];
  let previousFocus = null;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
  const dateLabel = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '' : new Intl.DateTimeFormat('es-AR', { day: '2-digit', month: '2-digit', year: '2-digit' }).format(date);
  };
  const starsLabel = (rating) => '★'.repeat(rating) + '☆'.repeat(5 - rating);

  const renderReviews = () => {
    const total = reviews.length;
    const average = total ? reviews.reduce((sum, item) => sum + Number(item.rating), 0) / total : 0;
    document.querySelector('[data-review-average]').textContent = total ? average.toFixed(2) : '—';
    document.querySelector('[data-review-summary-stars]').textContent = total ? `${'★'.repeat(Math.round(average))}${'☆'.repeat(5 - Math.round(average))}` : '☆☆☆☆☆';
    document.querySelector('[data-review-summary-stars]').setAttribute('aria-label', total ? `${average.toFixed(2)} de 5 estrellas` : 'Sin puntuaciones todavía');
    document.querySelector('[data-review-total]').textContent = total === 1 ? 'Basado en 1 opinión' : total ? `Basado en ${total} opiniones` : 'Sé la primera persona en dejar una opinión';
    const bars = document.querySelector('[data-review-bars]');
    bars.innerHTML = [5, 4, 3, 2, 1].map((star) => {
      const count = reviews.filter((review) => Number(review.rating) === star).length;
      const width = total ? (count / total) * 100 : 0;
      return `<div class="reviews-bar-row"><span>${star} <b>★</b></span><span class="reviews-bar"><i style="width:${width}%"></i></span><span>${count}</span></div>`;
    }).join('');

    const sortedReviews = [...reviews].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    reviewList.innerHTML = sortedReviews.length
      ? sortedReviews.map((review) => `
        <article class="review-card">
          <div class="review-card__top"><strong>${escapeHtml(review.firstName)} ${escapeHtml(review.lastName)}</strong><time>${dateLabel(review.createdAt)}</time></div>
          <div class="review-card__stars" aria-label="${Number(review.rating)} de 5 estrellas">${starsLabel(Number(review.rating))}</div>
          <p>${escapeHtml(review.comment)}</p>
        </article>`).join('')
      : '<p class="reviews-empty">Todavía no hay opiniones publicadas. Si compraste en Feel Nothing, contanos cómo fue tu experiencia.</p>';
  };

  const loadReviews = async () => {
    try {
      const response = await fetch('/api/reviews', { headers: { Accept: 'application/json' } });
      const payload = await response.json();
      if (!response.ok || !payload.ok) throw new Error(payload.error || 'No se pudieron cargar las opiniones.');
      reviews = Array.isArray(payload.reviews) ? payload.reviews : [];
      reviewStatus.textContent = '';
    } catch (error) {
      reviewStatus.textContent = 'No pudimos cargar las opiniones ahora. Volvé a intentarlo en un momento.';
    }
    renderReviews();
  };

  const openReviews = async () => {
    previousFocus = document.activeElement;
    reviewDialog.classList.add('is-open');
    reviewOverlay.classList.add('is-open');
    reviewDialog.setAttribute('aria-hidden', 'false');
    document.body.classList.add('reviews-open');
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
  let scrollIntent = 0;
  let scrollFramePending = false;
  window.addEventListener('scroll', () => {
    if (scrollFramePending) return;
    scrollFramePending = true;

    window.requestAnimationFrame(() => {
      const currentScrollY = window.scrollY;
      const scrollDelta = currentScrollY - previousScrollY;
      previousScrollY = currentScrollY;
      scrollFramePending = false;

      if (currentScrollY <= 48) {
        scrollIntent = 0;
        reviewTab.classList.remove('is-scroll-hidden');
        return;
      }

      if (!scrollDelta) return;
      scrollIntent = Math.sign(scrollDelta) === Math.sign(scrollIntent)
        ? scrollIntent + scrollDelta
        : scrollDelta;

      if (scrollIntent >= 14) {
        reviewTab.classList.add('is-scroll-hidden');
        scrollIntent = 0;
      } else if (scrollIntent <= -14) {
        reviewTab.classList.remove('is-scroll-hidden');
        scrollIntent = 0;
      }
    });
  }, { passive: true });

  document.querySelectorAll('[data-review-close]').forEach((button) => button.addEventListener('click', closeReviews));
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
      rating: Number(formData.get('rating')),
      comment: String(formData.get('comment') || '').trim()
    };
    if (!entry.rating) {
      reviewError.textContent = 'Elegí una puntuación de estrellas.';
      return;
    }
    if (!entry.firstName || !entry.lastName || entry.comment.length < 8) {
      reviewError.textContent = 'Completá nombre, apellido y un comentario de al menos 8 caracteres.';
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
      reviewError.textContent = error.message || 'No se pudo publicar tu opinión. Intentá de nuevo.';
    } finally {
      submitButton.disabled = false;
      submitButton.textContent = 'Publicar opinión';
    }
  });

  const chatLauncher = document.querySelector('[data-chat-open]');
  const chatPanel = document.querySelector('[data-chat-panel]');
  const chatMessages = document.querySelector('[data-chat-messages]');
  const chatInput = document.querySelector('[data-chat-input]');
  const chatForm = document.querySelector('[data-chat-form]');
  const chatTime = (date = new Date()) => new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit' }).format(date);
  document.querySelector('[data-chat-greeting-time]').textContent = chatTime();

  const setChatOpen = (open) => {
    chatPanel.classList.toggle('is-open', open);
    chatPanel.setAttribute('aria-hidden', String(!open));
    chatLauncher.setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('chat-open', open);
    if (open) window.setTimeout(() => chatInput.focus(), 120);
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
    if (/env[ií]o|entrega|c[oó]digo postal|correo/.test(query)) return { text: 'El costo de envío se calcula en el checkout cuando ingresás tu código postal. Antes de confirmar la compra vas a ver el valor final.' };
    if (/cambio|devoluci[oó]n|reintegro/.test(query)) return { text: 'Para consultas sobre cambios o devoluciones, escribinos por WhatsApp con tu número de pedido y te ayudamos.', link: whatsappUrl };
    if (/talle|talla|medida/.test(query)) return { text: 'En la ficha de cada prenda vas a encontrar los talles disponibles. Si nos contás qué prenda estás mirando, te orientamos.', link: whatsappUrl };
    if (/pago|cuota|tarjeta|transferencia/.test(query)) return { text: 'Algunas prendas tienen 3 cuotas sin interés. Revisá las opciones disponibles en la ficha del producto y al finalizar la compra.' };
    if (/pedido|compra|seguimiento|estado/.test(query)) return { text: 'Para consultar el estado de un pedido, escribinos por WhatsApp con tu número de compra.', link: whatsappUrl };
    return { text: 'Puedo orientarte sobre talles, envíos y pagos. Para atención personalizada, escribinos por WhatsApp.', link: whatsappUrl };
  };

  chatLauncher.addEventListener('click', () => setChatOpen(!chatPanel.classList.contains('is-open')));
  document.querySelector('[data-chat-close]').addEventListener('click', () => setChatOpen(false));
  chatForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    appendChatMessage(text, 'user');
    chatInput.value = '';
    window.setTimeout(() => {
      const reply = replyFor(text);
      appendChatMessage(reply.text, 'assistant', reply.link || '');
    }, 380);
  });
  const fileInput = document.querySelector('[data-chat-file]');
  document.querySelector('[data-chat-attach]').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    appendChatMessage(`Archivo seleccionado: ${file.name}`, 'user');
    appendChatMessage('No podemos revisar archivos desde este chat todavía. Si querés compartirlo, podés enviarlo por WhatsApp.', 'assistant', whatsappUrl);
    fileInput.value = '';
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && chatPanel.classList.contains('is-open')) setChatOpen(false);
  });
});
