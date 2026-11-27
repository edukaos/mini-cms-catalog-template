/**
 * StoreApp: Carga configuración y catálogo, aplica plantilla y renderiza la tienda.
 */
(() => {
  let state = {
    config: {},
    products: [],
    selectedCategory: "Todos",
    searchQuery: "",
    activeModalProduct: null
  };

  async function loadJson(path) {
    const response = await fetch(`${path}?v=${Date.now()}`);
    if (!response.ok) {
      throw new Error(`No se pudo cargar ${path} (${response.status})`);
    }
    return response.json();
  }

  async function loadThemeRegistry() {
    try {
      const data = await loadJson("data/themes.json");
      return data && Array.isArray(data.themes) ? data : { themes: [] };
    } catch {
      return { themes: [] };
    }
  }

  function injectStylesheet(href, id) {
    return new Promise((resolve) => {
      const prev = document.getElementById(id);
      if (prev) prev.remove();
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.id = id;
      link.onload = () => resolve(true);
      link.onerror = () => resolve(false);
      document.head.appendChild(link);
    });
  }

  /**
   * Elige el tema: ?theme= en la URL (vista previa) > config.theme > defaultTheme > el primero.
   * Inyecta solo el CSS y las fuentes de ese tema.
   */
  async function applyTheme(registry, config) {
    const themes = registry.themes || [];
    const params = new URLSearchParams(window.location.search);
    const previewId = params.get("theme");
    const findTheme = (id) => themes.find((t) => t.id === id);

    const theme =
      (previewId && findTheme(previewId)) ||
      findTheme(config.theme) ||
      findTheme(registry.defaultTheme) ||
      themes[0];

    if (!theme) return;

    document.body.setAttribute("data-theme", theme.id);

    const loads = [injectStylesheet(theme.css, "theme-css")];
    if (theme.googleFonts) {
      loads.push(
        injectStylesheet(`https://fonts.googleapis.com/css2?${theme.googleFonts}&display=swap`, "theme-fonts")
      );
    }
    // No bloquear más de 2,5 s por una fuente lenta.
    await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 2500))]);

    if (previewId && findTheme(previewId) && previewId !== config.theme) {
      showPreviewBanner(theme);
    }
  }

  function showPreviewBanner(theme) {
    const banner = document.createElement("div");
    banner.className = "theme-preview-banner";
    banner.setAttribute("role", "status");
    banner.innerHTML = `<span>Vista previa del tema: <strong>${escapeHtml(theme.name)}</strong></span><a href="${escapeAttr(window.location.pathname)}">Ver tema actual</a>`;
    document.body.appendChild(banner);
  }

  function revealPage() {
    document.body.classList.remove("theme-pending");
  }

  function applyBranding(config) {
    document.title = config.siteName || "Catálogo";

    const brandTitle = document.getElementById("brandTitle");
    const heroTitle = document.getElementById("heroTitle");
    const heroTagline = document.getElementById("heroTagline");
    const brandLogo = document.getElementById("brandLogo");
    const footerInfo = document.getElementById("footerInfo");

    if (brandTitle) brandTitle.textContent = config.siteName || "Catálogo";
    if (heroTitle) heroTitle.textContent = config.siteName || "Catálogo de Productos";
    if (heroTagline) heroTagline.textContent = config.tagline || "";

    if (brandLogo && config.logoDriveId && window.DriveHelper) {
      brandLogo.src = window.DriveHelper.getImageUrl(config.logoDriveId);
      brandLogo.style.display = "block";
      brandLogo.onerror = () => {
        brandLogo.style.display = "none";
      };
    }

    if (footerInfo) {
      const contact = config.contact || {};
      const parts = [
        config.siteName,
        contact.location,
        contact.schedule,
        contact.instagram ? `IG: ${contact.instagram}` : ""
      ].filter(Boolean);
      footerInfo.textContent = parts.join(" · ");
    }
  }

  function getActiveProducts() {
    return state.products.filter((p) => p && p.active !== false);
  }

  function renderCategories() {
    const pillsContainer = document.getElementById("categoryPills");
    if (!pillsContainer) return;

    const activeProducts = getActiveProducts();
    const categories = ["Todos", ...new Set(activeProducts.map((p) => p.category).filter(Boolean))];

    pillsContainer.innerHTML = categories
      .map((cat) => {
        const isActive = cat === state.selectedCategory ? "active" : "";
        return `<button type="button" class="pill-btn ${isActive}" data-cat="${escapeAttr(cat)}">${escapeHtml(cat)}</button>`;
      })
      .join("");

    pillsContainer.querySelectorAll("[data-cat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.selectedCategory = btn.dataset.cat;
        renderCategories();
        renderProducts();
      });
    });
  }

  function getFilteredProducts() {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = getActiveProducts().filter((p) => {
      const matchCat = state.selectedCategory === "Todos" || p.category === state.selectedCategory;
      const haystack = `${p.title || ""} ${p.shortDescription || ""} ${p.category || ""}`.toLowerCase();
      const matchSearch = !q || haystack.includes(q);
      return matchCat && matchSearch;
    });
    // Destacados primero, respetando el orden original dentro de cada grupo (sort estable).
    return filtered.sort((a, b) => Number(b.featured === true) - Number(a.featured === true));
  }

  function renderProducts() {
    const grid = document.getElementById("productGrid");
    if (!grid) return;

    const filtered = getFilteredProducts();
    const fmt = window.PaymentAdapter ? window.PaymentAdapter.formatMoney : (v) => `$${v}`;

    if (filtered.length === 0) {
      grid.innerHTML = `<p style="color: var(--text-secondary); grid-column: 1 / -1; text-align: center; padding: 40px 0;">No se encontraron productos con ese filtro.</p>`;
      return;
    }

    grid.innerHTML = filtered
      .map((product) => {
        const imgUrl = window.DriveHelper
          ? window.DriveHelper.getImageUrl(product.imageDrive)
          : "";
        const hasAttachments = Array.isArray(product.attachments) && product.attachments.some((a) => a && a.driveUrl);

        return `
          <article class="product-card${product.featured ? " is-featured" : ""}">
            <div class="product-media" data-open-modal="${escapeAttr(product.id)}">
              <img
                src="${escapeAttr(imgUrl)}"
                alt="${escapeAttr(product.title)}"
                loading="lazy"
                onerror="window.DriveHelper && window.DriveHelper.handleImageError(this)"
              />
              ${product.featured ? `<span class="badge-featured">Destacado</span>` : ""}
              ${hasAttachments ? `<span class="badge-attachment">Incluye archivo</span>` : ""}
            </div>
            <div class="product-body">
              <span class="product-cat">${escapeHtml(product.category || "General")}</span>
              <h2 class="product-title" data-open-modal="${escapeAttr(product.id)}">${escapeHtml(product.title)}</h2>
              <p class="product-desc">${escapeHtml(product.shortDescription || "")}</p>
              <div class="product-footer">
                <span class="product-price">${fmt(product.price, state.config)}</span>
                <div class="card-actions">
                  <button type="button" class="btn btn-outline" data-open-modal="${escapeAttr(product.id)}">Ver</button>
                  <button type="button" class="btn btn-primary" data-add-id="${escapeAttr(product.id)}">Agregar</button>
                </div>
              </div>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll("[data-add-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = state.products.find((p) => p.id === btn.dataset.addId);
        if (prod && window.CartManager) {
          window.CartManager.addItem(prod, 1);
          window.CartManager.openDrawer();
        }
      });
    });

    grid.querySelectorAll("[data-open-modal]").forEach((el) => {
      el.addEventListener("click", () => {
        const prod = state.products.find((p) => p.id === el.dataset.openModal);
        if (prod) openProductModal(prod);
      });
    });
  }

  function openProductModal(product) {
    state.activeModalProduct = product;
    const modal = document.getElementById("productModal");
    if (!modal) return;

    const fmt = window.PaymentAdapter ? window.PaymentAdapter.formatMoney : (v) => `$${v}`;
    const imgEl = document.getElementById("modalImage");
    const catEl = document.getElementById("modalCategory");
    const titleEl = document.getElementById("modalTitle");
    const priceEl = document.getElementById("modalPrice");
    const descEl = document.getElementById("modalDescription");
    const attBox = document.getElementById("modalAttachments");

    if (imgEl) {
      imgEl.dataset.fallbackApplied = "false";
      imgEl.src = window.DriveHelper ? window.DriveHelper.getImageUrl(product.imageDrive) : "";
      imgEl.alt = product.title || "";
      imgEl.onerror = () => window.DriveHelper && window.DriveHelper.handleImageError(imgEl);
    }
    if (catEl) catEl.textContent = product.category || "General";
    if (titleEl) titleEl.textContent = product.title || "";
    if (priceEl) priceEl.textContent = fmt(product.price, state.config);
    if (descEl) descEl.textContent = product.fullDescription || product.shortDescription || "";

    if (attBox) {
      const validAttachments = Array.isArray(product.attachments)
        ? product.attachments.filter((a) => a && a.driveUrl && a.driveUrl.trim())
        : [];

      if (validAttachments.length > 0 && window.DriveHelper) {
        attBox.style.display = "flex";
        attBox.innerHTML =
          `<strong>Archivos disponibles:</strong>` +
          validAttachments
            .map((att) => {
              const dlUrl = window.DriveHelper.getDownloadUrl(att.driveUrl);
              const label = att.label || "Descargar archivo";
              const typeBadge = att.type ? ` (${att.type})` : "";
              return `
                <a class="attachment-link" href="${escapeAttr(dlUrl)}" target="_blank" rel="noopener noreferrer">
                  <span>${escapeHtml(label + typeBadge)}</span>
                  <span>Descargar ↗</span>
                </a>
              `;
            })
            .join("");
      } else {
        attBox.style.display = "none";
        attBox.innerHTML = "";
      }
    }

    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
  }

  function isProductModalOpen() {
    const modal = document.getElementById("productModal");
    return Boolean(modal && modal.classList.contains("open"));
  }

  function closeProductModal() {
    const modal = document.getElementById("productModal");
    if (modal) {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    }
    state.activeModalProduct = null;
  }

  function bindEvents() {
    const searchInput = document.getElementById("searchInput");
    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        state.searchQuery = e.target.value;
        renderProducts();
      });
    }

    const closeModalBtn = document.getElementById("closeModalBtn");
    const productModal = document.getElementById("productModal");
    const modalAddBtn = document.getElementById("modalAddBtn");

    if (closeModalBtn) closeModalBtn.addEventListener("click", closeProductModal);
    if (productModal) {
      productModal.addEventListener("click", (e) => {
        if (e.target === productModal) closeProductModal();
      });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isProductModalOpen()) closeProductModal();
    });

    if (modalAddBtn) {
      modalAddBtn.addEventListener("click", () => {
        if (state.activeModalProduct && window.CartManager) {
          window.CartManager.addItem(state.activeModalProduct, 1);
          closeProductModal();
          window.CartManager.openDrawer();
        }
      });
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeAttr(str) {
    return escapeHtml(str).replace(/'/g, "&#39;");
  }

  async function init() {
    bindEvents();

    // El carrito funciona aunque falle la carga del catálogo.
    if (window.CartManager) {
      window.CartManager.init({});
    }

    try {
      const [configData, productsData, themeRegistry] = await Promise.all([
        loadJson("data/config.json"),
        loadJson("data/products.json"),
        loadThemeRegistry()
      ]);

      state.config = configData || {};
      state.products = Array.isArray(productsData.products) ? productsData.products : [];

      await applyTheme(themeRegistry, state.config);
      applyBranding(state.config);
      revealPage();
      renderCategories();
      renderProducts();

      if (window.CartManager) {
        window.CartManager.setConfig(state.config);
        window.CartManager.syncWithCatalog(state.products);
      }
    } catch (err) {
      revealPage();
      const grid = document.getElementById("productGrid");
      if (grid) {
        grid.innerHTML = `<p style="color: #b91c1c; grid-column: 1 / -1;">Error cargando el catálogo: ${escapeHtml(err.message)}</p>`;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
