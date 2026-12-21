const catalogGrid = document.querySelector("[data-catalog-grid]");
const viewTriggers = document.querySelectorAll("[data-catalog-view-trigger]");
const typeTriggers = document.querySelectorAll("[data-catalog-view-type]");

// 1. Column view logic (1 vs 2 columns)
if (catalogGrid && viewTriggers.length) {
  const setCatalogView = (columns) => {
    catalogGrid.dataset.catalogViewColumns = columns;
    catalogGrid.classList.remove("grid-cols-1", "grid-cols-2", "grid-cols-3", "lg:grid-cols-4");
    catalogGrid.classList.add(`grid-cols-${columns}`);

    viewTriggers.forEach((trigger) => {
      const isActive = trigger.dataset.catalogViewTrigger === columns;
      trigger.classList.toggle("is-active", isActive);
      trigger.setAttribute("aria-pressed", String(isActive));
    });
  };

  viewTriggers.forEach((trigger) => {
    trigger.addEventListener("click", () => {
      setCatalogView(trigger.dataset.catalogViewTrigger);
    });
  });

  const activeTrigger =
    document.querySelector("[data-catalog-view-trigger].is-active") || viewTriggers[0];

  setCatalogView(activeTrigger.dataset.catalogViewTrigger);
}

// 2. Image type logic (Product vs Lifestyle)
if (typeTriggers.length) {
  const resetCatalogCardMedia = () => {
    document.querySelectorAll(".catalog-card__media").forEach((media) => {
      media.scrollLeft = 0;
    });
  };

  const setImageType = (type) => {
    const images = document.querySelectorAll("[data-product-main]");
    
    images.forEach(img => {
      const productSrc = img.dataset.imgProduct;
      const lifestyleSrc = img.dataset.imgLifestyle;
      
      const nextSrc = type === "product" ? productSrc : lifestyleSrc;
      const nextSrcset = type === "product" ? img.dataset.imgProductSrcset : img.dataset.imgLifestyleSrcset;
      if (!nextSrc) return;
      if (nextSrcset && img.getAttribute("srcset") !== nextSrcset) img.setAttribute("srcset", nextSrcset);
      else if (!nextSrcset) img.removeAttribute("srcset");
      if (img.getAttribute("src") !== nextSrc) img.setAttribute("src", nextSrc);
    });

    resetCatalogCardMedia();

    typeTriggers.forEach(trigger => {
      const isActive = trigger.dataset.catalogViewType === type;
      trigger.classList.toggle("is-active", isActive);
      trigger.setAttribute("aria-pressed", String(isActive));
    });
  };

  typeTriggers.forEach(trigger => {
    trigger.addEventListener("click", () => {
      setImageType(trigger.dataset.catalogViewType);
    });
  });

  const activeTypeTrigger =
    document.querySelector("[data-catalog-view-type].is-active") || typeTriggers[0];

  setImageType(activeTypeTrigger.dataset.catalogViewType);
}
