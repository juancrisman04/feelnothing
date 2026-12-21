document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('nav').forEach((nav) => {
    const toggle = nav.querySelector('[data-mobile-toggle]');
    const menu = nav.querySelector('[data-mobile-menu]');
    const backdrop = nav.querySelector('[data-mobile-backdrop]');
    if (!toggle || !menu || !backdrop || nav.dataset.mobileMenuReady === 'true') return;

    nav.dataset.mobileMenuReady = 'true';
    let gender = 'hombre';
    let rendered = false;

    const renderMenu = () => {
      rendered = true;
      const categoryArea = gender === 'mujer'
        ? '<div class="menu-coming-soon" role="status">PRÓXIMAMENTE</div>'
        : `
          <nav class="menu-category-links" aria-label="Categorías de Hombre">
            <a href="remeras.html">Remeras</a>
            <a href="pantalones.html">Pantalones</a>
            <a href="buzos.html">Buzos</a>
            <a href="polo-verde.html">Polos</a>
            <a href="polo-bordo.html">Camisas</a>
          </nav>`;

      menu.innerHTML = `
        <div class="mobile-menu-panel__inner">
          <div class="menu-gender-tabs" role="tablist" aria-label="Elegir colección">
            <button type="button" role="tab" data-menu-gender="hombre" aria-selected="${gender === 'hombre'}" class="${gender === 'hombre' ? 'is-active' : ''}">Hombre</button>
            <button type="button" role="tab" data-menu-gender="mujer" aria-selected="${gender === 'mujer'}" class="${gender === 'mujer' ? 'is-active' : ''}">Mujer</button>
          </div>

          <section class="menu-primary-card" aria-label="${gender === 'hombre' ? 'Categorías de Hombre' : 'Colección Mujer'}">
            ${categoryArea}
          </section>

          <a class="menu-wide-link" href="nuestra-historia.html">Nuestra historia</a>
          <a class="menu-wide-link" href="index.html#contact">Políticas</a>
          <a class="menu-wide-link" href="index.html#size-guide">Talles</a>

          <div class="menu-editorial-grid" aria-label="Explorar Feel Nothing">
            <a href="remeras.html" class="menu-editorial-card">
              <img src="img/catalogo remeras-640.webp" alt="Colección de remeras Feel Nothing" loading="lazy" decoding="async">
              <span>Streetwear esencial</span>
            </a>
            <a href="buzos.html" class="menu-editorial-card">
              <img src="img/catalogo buzos-640.webp" alt="Colección de buzos Feel Nothing" loading="lazy" decoding="async">
              <span>La colección</span>
            </a>
          </div>

          <div class="menu-socials" aria-label="Redes sociales">
            <a href="https://instagram.com/feelnothing.arg" target="_blank" rel="noopener noreferrer">Instagram</a>
            <a href="https://wa.me/5493413045521" target="_blank" rel="noopener noreferrer">Whatsapp</a>
            <a href="https://www.tiktok.com/" target="_blank" rel="noopener noreferrer">Tiktok</a>
          </div>
        </div>`;

      menu.querySelectorAll('[data-menu-gender]').forEach((button) => {
        button.addEventListener('click', () => {
          gender = button.dataset.menuGender;
          renderMenu();
        });
      });
      menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMenu));
    };

    const openMenu = () => {
      if (!rendered) renderMenu();
      menu.classList.add('is-open');
      backdrop.classList.add('is-open');
      toggle.classList.add('is-open');
      document.body.classList.add('menu-open');
      toggle.setAttribute('aria-expanded', 'true');
      menu.setAttribute('aria-hidden', 'false');
    };

    const closeMenu = () => {
      menu.classList.remove('is-open');
      backdrop.classList.remove('is-open');
      toggle.classList.remove('is-open');
      document.body.classList.remove('menu-open');
      toggle.setAttribute('aria-expanded', 'false');
      menu.setAttribute('aria-hidden', 'true');
    };

    toggle.addEventListener('click', () => menu.classList.contains('is-open') ? closeMenu() : openMenu());
    backdrop.addEventListener('click', closeMenu);
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });
  });
});
