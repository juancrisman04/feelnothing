(() => {
  const body = document.body;
  let loader = document.querySelector('.brand-loader');
  if (!loader && body.hasAttribute('data-cart-transition') && new URLSearchParams(location.search).get('from') === 'cart') {
    loader = document.createElement('div');
    loader.className = 'brand-loader';
    loader.setAttribute('role', 'status');
    loader.setAttribute('aria-label', 'Cargando FEEL NOTHING');
    loader.innerHTML = '<div class="brand-loader__mark"><img src="img/logo.png" alt="FEEL NOTHING" class="brand-loader__logo"></div><span class="brand-loader__line" aria-hidden="true"></span>';
    body.prepend(loader);
    body.classList.add('is-loading');
  }
  if (!loader) return;

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    body.classList.add('page-loaded');
    body.classList.remove('is-loading');
    try { sessionStorage.setItem('brand-loader-shown', 'true'); } catch {}
    window.setTimeout(() => loader.remove(), 220);
  };
  const critical = document.querySelector('img[fetchpriority="high"]') || document.querySelector('.catalog-card img');
  let alreadyShown = false;
  try { alreadyShown = Boolean(sessionStorage.getItem('brand-loader-shown')); } catch {}
  if (alreadyShown || !critical || critical.complete) {
    finish();
    return;
  }

  critical.loading = 'eager';
  critical.fetchPriority = 'high';
  // Never hold the page behind the loader while a slow image downloads.
  const timeout = window.setTimeout(finish, 600);
  const ready = () => {
    window.clearTimeout(timeout);
    finish();
  };
  critical.addEventListener('load', ready, { once: true });
  critical.addEventListener('error', ready, { once: true });
})();
