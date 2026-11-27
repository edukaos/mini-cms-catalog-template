/*!
 * Mini-Catálogo: catálogo + carrito + pedido por WhatsApp, sin dependencias.
 *
 * Se monta solo sobre estos marcadores, en cualquier sitio (HTML plano o Astro):
 *   <div data-mc-catalog></div>               Catálogo con filtros y buscador
 *     data-mc-category="Iluminación"          Solo una categoría
 *     data-mc-featured-only                   Solo destacados
 *     data-mc-limit="6"                       Máximo de productos
 *     data-mc-toolbar="false"                 Sin filtros ni buscador
 *   <button data-mc-cart-button></button>     Botón del carrito (si está vacío, se completa solo)
 *   <span data-mc-cart-count></span>          Contador del carrito, en cualquier lugar
 *   <span data-mc-text="siteName"></span>     Texto desde config.json (admite "contact.instagram" y "contactLine")
 *   <img data-mc-img="logoDriveId" hidden>    Imagen de Drive desde config.json
 *
 * El script lee los datos de "/data/" o de la carpeta indicada en data-data-url:
 *   <script src="/mini-catalog/mini-catalog.js" data-data-url="/data/" defer></script>
 */
(() => {
  if (window.MiniCatalog) {
    window.MiniCatalog.mount();
    return;
  }

  const scriptEl = document.currentScript;
  const DATA_URL = String(
    (scriptEl && scriptEl.dataset.dataUrl) || window.MiniCatalogDataUrl || "/data/"
  ).replace(/\/?$/, "/");
  const CART_KEY = "minicms_cart_v1";

  const DEFAULT_LABELS = {
    cart: "Carrito",
    cartTitle: "Tu pedido",
    add: "Agregar",
    addLong: "Agregar al carrito",
    view: "Ver",
    remove: "Quitar",
    close: "Cerrar",
    total: "Total estimado",
    send: "Enviar pedido por WhatsApp",
    empty: "Tu carrito está vacío.",
    commentLabel: "Comentarios para el pedido (opcional)",
    commentPlaceholder: "Ej: color, medidas, forma de entrega…",
    search: "Buscar producto o descripción…",
    all: "Todos",
    featured: "Destacado",
    hasFile: "Incluye archivo",
    files: "Archivos disponibles:",
    download: "Descargar ↗",
    noResults: "No se encontraron productos con ese filtro.",
    loading: "Cargando catálogo…"
  };

  const state = {
    config: {},
    products: [],
    loadPromise: null,
    loadError: null,
    cart: [],
    cartLoaded: false,
    synced: false,
    syncNotice: "",
    activeProduct: null,
    globalsBound: false
  };

  /* ---------------------------------------------------------------- utilidades */

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function label(key) {
    const custom = state.config && state.config.labels;
    return (custom && custom[key]) || DEFAULT_LABELS[key] || key;
  }

  function getPath(obj, path) {
    return path.split(".").reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
  }

  /* ------------------------------------------------------------- Google Drive */

  const PLACEHOLDER_SVG =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
        <rect width="800" height="600" fill="#8882"/>
        <rect x="40" y="40" width="720" height="520" rx="16" fill="none" stroke="#8886" stroke-width="2" stroke-dasharray="8 8"/>
        <text x="400" y="290" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#888">Imagen del producto</text>
        <text x="400" y="325" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#999">Configurar enlace de Google Drive en Admin</text>
      </svg>`
    );

  function extractDriveId(input) {
    if (!input || typeof input !== "string") return "";
    const trimmed = input.trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed) && !trimmed.includes("google.com")) return null; // URL externa
    const pathMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
    if (pathMatch) return pathMatch[1];
    const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
    if (queryMatch) return queryMatch[1];
    if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;
    if (/^\/|^\.\.?\//.test(trimmed)) return null; // ruta local del sitio
    return "";
  }

  function imageUrl(input) {
    if (!input || !String(input).trim()) return PLACEHOLDER_SVG;
    const id = extractDriveId(input);
    if (id === null) return input.trim();
    if (!id) return PLACEHOLDER_SVG;
    return `https://lh3.googleusercontent.com/d/${id}=w1200`;
  }

  function downloadUrl(input) {
    if (!input || !String(input).trim()) return "";
    const id = extractDriveId(input);
    if (id === null) return input.trim();
    if (!id) return "";
    return `https://drive.google.com/uc?export=download&id=${id}`;
  }

  function onImgError(img) {
    if (!img || img.dataset.mcFallback === "1") return;
    img.dataset.mcFallback = "1";
    img.src = PLACEHOLDER_SVG;
  }

  /* -------------------------------------------------------------- dinero y WhatsApp */

  function formatMoney(amount) {
    const currency = state.config.currency || "$";
    const locale = state.config.locale || "es-AR";
    const n = Number(amount) || 0;
    const formatted = n.toLocaleString(locale, {
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
      maximumFractionDigits: 2
    });
    return `${currency} ${formatted}`;
  }

  function buildWhatsappMessage(items, comment) {
    const cfg = state.config;
    const lines = [cfg.whatsappGreeting || "Hola! Te paso el detalle de mi pedido:"];
    if (cfg.siteName) lines.push(`*${cfg.siteName}*`);
    lines.push("");

    let total = 0;
    items.forEach((item, i) => {
      const qty = Number(item.qty) || 1;
      const unit = Number(item.price) || 0;
      const subtotal = qty * unit;
      total += subtotal;
      const desc = (item.shortDescription || item.fullDescription || "").trim();
      lines.push(`${i + 1}. *${item.title}*`);
      lines.push(`   • Cantidad: ${qty}`);
      lines.push(`   • Precio unitario: ${formatMoney(unit)}`);
      if (desc) lines.push(`   • Descripción: ${desc}`);
      lines.push(`   • Subtotal: ${formatMoney(subtotal)}`);
      lines.push("");
    });

    lines.push(`*Total del pedido: ${formatMoney(total)}*`);
    lines.push("");
    const closing = cfg.whatsappClosingPrompt || "Comentarios o aclaraciones adicionales:";
    lines.push(comment && comment.trim() ? `${closing} ${comment.trim()}` : `${closing} `);
    return lines.join("\n");
  }

  /**
   * Punto de extensión para pasarelas de pago: hoy solo "whatsapp".
   * Devuelve { ok, error?, url? }.
   */
  async function processCheckout(items, comment) {
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: "El carrito está vacío." };
    }
    const phone = String(state.config.whatsappNumber || "").replace(/\D+/g, "");
    if (!phone) {
      return { ok: false, error: "Configurá el número de WhatsApp en data/config.json o en el panel Admin." };
    }
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(buildWhatsappMessage(items, comment))}`;
    window.open(url, "_blank", "noopener,noreferrer");
    return { ok: true, url };
  }

  /* -------------------------------------------------------------------- datos */

  async function fetchJson(name) {
    const res = await fetch(`${DATA_URL}${name}?v=${Date.now()}`);
    if (!res.ok) throw new Error(`No se pudo cargar ${DATA_URL}${name} (${res.status})`);
    return res.json();
  }

  function loadData() {
    if (state.loadPromise) return state.loadPromise;
    state.loadPromise = Promise.all([fetchJson("config.json"), fetchJson("products.json")])
      .then(([cfg, prod]) => {
        state.config = cfg || {};
        state.products = Array.isArray(prod && prod.products) ? prod.products : [];
      })
      .catch((err) => {
        state.loadError = err;
      });
    return state.loadPromise;
  }

  /* ------------------------------------------------------------------ carrito */

  function loadCart() {
    if (state.cartLoaded) return;
    state.cartLoaded = true;
    try {
      const parsed = JSON.parse(localStorage.getItem(CART_KEY) || "[]");
      state.cart = Array.isArray(parsed) ? parsed : [];
    } catch {
      state.cart = [];
    }
  }

  function saveCart() {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(state.cart));
    } catch {
      // localStorage no disponible: el carrito vive solo en esta página
    }
  }

  function cartChanged() {
    saveCart();
    renderCart();
    document.dispatchEvent(new CustomEvent("minicatalog:cart-change", { detail: getCart() }));
  }

  function getCart() {
    return state.cart.map((i) => ({ ...i }));
  }

  function addToCart(productOrId, qty = 1) {
    const product =
      typeof productOrId === "string" ? state.products.find((p) => p.id === productOrId) : productOrId;
    if (!product || !product.id) return;
    const existing = state.cart.find((i) => i.id === product.id);
    if (existing) {
      existing.qty += qty;
    } else {
      state.cart.push({
        id: product.id,
        title: product.title,
        price: Number(product.price) || 0,
        shortDescription: product.shortDescription || "",
        fullDescription: product.fullDescription || "",
        imageSrc: imageUrl(product.imageDrive),
        qty
      });
    }
    cartChanged();
  }

  function updateQty(id, delta) {
    const item = state.cart.find((i) => i.id === id);
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) state.cart = state.cart.filter((i) => i.id !== id);
    cartChanged();
  }

  function removeFromCart(id) {
    state.cart = state.cart.filter((i) => i.id !== id);
    cartChanged();
  }

  /** Actualiza el carrito guardado con precios y datos vigentes; quita productos eliminados u ocultos. */
  function syncCartWithCatalog() {
    if (state.synced || state.loadError) return;
    state.synced = true;
    const byId = new Map(state.products.filter((p) => p && p.id).map((p) => [p.id, p]));
    const removed = [];
    let priceChanged = false;

    state.cart = state.cart.filter((item) => {
      const p = byId.get(item.id);
      if (!p || p.active === false) {
        removed.push(item.title);
        return false;
      }
      const price = Number(p.price) || 0;
      if (price !== Number(item.price)) priceChanged = true;
      Object.assign(item, {
        title: p.title,
        price,
        shortDescription: p.shortDescription || "",
        fullDescription: p.fullDescription || "",
        imageSrc: imageUrl(p.imageDrive)
      });
      return true;
    });

    const notes = [];
    if (removed.length) notes.push(`Quitamos del carrito productos que ya no están disponibles: ${removed.join(", ")}.`);
    if (priceChanged) notes.push("Algunos precios se actualizaron según el catálogo vigente.");
    state.syncNotice = notes.join(" ");
    cartChanged();
  }

  /* ------------------------------------------------- overlays (modal y carrito) */

  function ensureOverlays() {
    if (!document.getElementById("mc-drawer")) {
      const drawer = document.createElement("div");
      drawer.id = "mc-drawer";
      drawer.className = "mc-overlay mc-drawer-backdrop";
      drawer.setAttribute("aria-hidden", "true");
      drawer.innerHTML = `
        <aside class="mc-drawer" role="dialog" aria-modal="true" aria-labelledby="mc-drawer-title">
          <div class="mc-drawer-header">
            <h2 id="mc-drawer-title" data-mc-label="cartTitle"></h2>
            <button type="button" class="mc-btn mc-btn-outline" data-mc-close-cart data-mc-label="close"></button>
          </div>
          <div class="mc-drawer-items"></div>
          <div class="mc-drawer-footer">
            <div class="mc-total-row"><span data-mc-label="total"></span><span class="mc-total"></span></div>
            <label class="mc-comment">
              <span data-mc-label="commentLabel"></span>
              <textarea rows="2" class="mc-comment-input"></textarea>
            </label>
            <button type="button" class="mc-btn mc-btn-whatsapp" data-mc-send data-mc-label="send"></button>
          </div>
        </aside>`;
      document.body.appendChild(drawer);

      drawer.addEventListener("click", (e) => {
        if (e.target === drawer || e.target.closest("[data-mc-close-cart]")) return closeCart();
        const inc = e.target.closest("[data-mc-inc]");
        if (inc) return updateQty(inc.dataset.mcInc, 1);
        const dec = e.target.closest("[data-mc-dec]");
        if (dec) return updateQty(dec.dataset.mcDec, -1);
        const rem = e.target.closest("[data-mc-remove]");
        if (rem) return removeFromCart(rem.dataset.mcRemove);
        if (e.target.closest("[data-mc-send]")) return send();
      });
    }

    if (!document.getElementById("mc-modal")) {
      const modal = document.createElement("div");
      modal.id = "mc-modal";
      modal.className = "mc-overlay mc-modal-backdrop";
      modal.setAttribute("aria-hidden", "true");
      modal.innerHTML = `
        <div class="mc-modal" role="dialog" aria-modal="true" aria-labelledby="mc-modal-title">
          <button type="button" class="mc-modal-close" data-mc-close-modal aria-label="Cerrar">&times;</button>
          <div class="mc-modal-media"><img alt="" /></div>
          <div class="mc-modal-body">
            <span class="mc-cat"></span>
            <h2 id="mc-modal-title" class="mc-modal-title"></h2>
            <div class="mc-price"></div>
            <p class="mc-modal-desc"></p>
            <div class="mc-attachments" hidden></div>
            <button type="button" class="mc-btn mc-btn-primary" data-mc-modal-add data-mc-label="addLong"></button>
          </div>
        </div>`;
      document.body.appendChild(modal);
      modal.querySelector("img").addEventListener("error", (e) => onImgError(e.target));

      modal.addEventListener("click", (e) => {
        if (e.target === modal || e.target.closest("[data-mc-close-modal]")) return closeModal();
        if (e.target.closest("[data-mc-modal-add]") && state.activeProduct) {
          addToCart(state.activeProduct, 1);
          closeModal();
          openCart();
        }
      });
    }

    applyLabels(document);
  }

  function applyLabels(root) {
    root.querySelectorAll("[data-mc-label]").forEach((el) => {
      el.textContent = label(el.dataset.mcLabel);
    });
    const input = document.querySelector("#mc-drawer .mc-comment-input");
    if (input) input.placeholder = label("commentPlaceholder");
  }

  function setOpen(el, open) {
    if (!el) return;
    el.classList.toggle("mc-open", open);
    el.setAttribute("aria-hidden", open ? "false" : "true");
  }

  function openCart() {
    ensureOverlays();
    setOpen(document.getElementById("mc-drawer"), true);
  }

  function closeCart() {
    setOpen(document.getElementById("mc-drawer"), false);
  }

  function isOpen(id) {
    const el = document.getElementById(id);
    return Boolean(el && el.classList.contains("mc-open"));
  }

  async function send() {
    const input = document.querySelector("#mc-drawer .mc-comment-input");
    try {
      const result = await processCheckout(state.cart, input ? input.value : "");
      if (result && !result.ok && result.error) alert(result.error);
    } catch (err) {
      alert(`No se pudo enviar el pedido: ${err.message}`);
    }
  }

  function renderCart() {
    const count = state.cart.reduce((acc, i) => acc + (Number(i.qty) || 1), 0);
    const total = state.cart.reduce((acc, i) => acc + (Number(i.qty) || 1) * (Number(i.price) || 0), 0);
    document.querySelectorAll("[data-mc-cart-count]").forEach((el) => {
      el.textContent = String(count);
    });

    const drawer = document.getElementById("mc-drawer");
    if (!drawer) return;
    drawer.querySelector(".mc-total").textContent = formatMoney(total);

    const notice = state.syncNotice ? `<p class="mc-notice" role="status">${escapeHtml(state.syncNotice)}</p>` : "";
    const list = drawer.querySelector(".mc-drawer-items");

    if (!state.cart.length) {
      list.innerHTML = `${notice}<p class="mc-empty">${escapeHtml(label("empty"))}</p>`;
      return;
    }

    list.innerHTML =
      notice +
      state.cart
        .map((item) => {
          const id = escapeHtml(item.id);
          const subtotal = (Number(item.qty) || 1) * (Number(item.price) || 0);
          return `
            <div class="mc-cart-item">
              <div class="mc-cart-item-top">
                <div>
                  <strong>${escapeHtml(item.title)}</strong>
                  <div class="mc-muted">${escapeHtml(formatMoney(item.price))} c/u</div>
                </div>
                <button type="button" class="mc-btn mc-btn-outline mc-btn-sm" data-mc-remove="${id}">${escapeHtml(label("remove"))}</button>
              </div>
              <div class="mc-cart-item-controls">
                <div class="mc-qty">
                  <button type="button" data-mc-dec="${id}" aria-label="Restar cantidad">−</button>
                  <span>${item.qty}</span>
                  <button type="button" data-mc-inc="${id}" aria-label="Sumar cantidad">+</button>
                </div>
                <strong>${escapeHtml(formatMoney(subtotal))}</strong>
              </div>
            </div>`;
        })
        .join("");
  }

  function openModal(product) {
    ensureOverlays();
    state.activeProduct = product;
    const modal = document.getElementById("mc-modal");
    const img = modal.querySelector("img");
    img.dataset.mcFallback = "0";
    img.src = imageUrl(product.imageDrive);
    img.alt = product.title || "";
    modal.querySelector(".mc-cat").textContent = product.category || "General";
    modal.querySelector(".mc-modal-title").textContent = product.title || "";
    modal.querySelector(".mc-price").textContent = formatMoney(product.price);
    modal.querySelector(".mc-modal-desc").textContent = product.fullDescription || product.shortDescription || "";

    const box = modal.querySelector(".mc-attachments");
    const atts = (product.attachments || []).filter((a) => a && a.driveUrl && a.driveUrl.trim());
    if (atts.length) {
      box.hidden = false;
      box.innerHTML =
        `<strong>${escapeHtml(label("files"))}</strong>` +
        atts
          .map((a) => {
            const text = (a.label || "Descargar archivo") + (a.type ? ` (${a.type})` : "");
            return `<a class="mc-attachment" href="${escapeHtml(downloadUrl(a.driveUrl))}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(text)}</span><span>${escapeHtml(label("download"))}</span></a>`;
          })
          .join("");
    } else {
      box.hidden = true;
      box.innerHTML = "";
    }
    setOpen(modal, true);
  }

  function closeModal() {
    setOpen(document.getElementById("mc-modal"), false);
    state.activeProduct = null;
  }

  /* ----------------------------------------------------------------- catálogo */

  function activeProducts() {
    return state.products.filter((p) => p && p.active !== false);
  }

  function mountCatalog(el) {
    if (el.dataset.mcMounted === "1") return;
    el.dataset.mcMounted = "1";
    el.classList.add("mc-catalog");

    const opts = {
      category: el.dataset.mcCategory || "",
      featuredOnly: el.hasAttribute("data-mc-featured-only"),
      limit: Number(el.dataset.mcLimit) || 0,
      toolbar: el.dataset.mcToolbar !== "false"
    };
    const local = { category: "", q: "" };

    el.innerHTML = `
      ${opts.toolbar ? `<div class="mc-toolbar"><div class="mc-pills"></div><input type="search" class="mc-search" aria-label="Buscar producto" /></div>` : ""}
      <div class="mc-grid" aria-live="polite"><p class="mc-empty">${escapeHtml(label("loading"))}</p></div>`;

    const grid = el.querySelector(".mc-grid");
    const pills = el.querySelector(".mc-pills");
    const search = el.querySelector(".mc-search");

    function baseList() {
      return activeProducts().filter(
        (p) => (!opts.category || p.category === opts.category) && (!opts.featuredOnly || p.featured === true)
      );
    }

    function renderPills() {
      if (!pills) return;
      const cats = [...new Set(baseList().map((p) => p.category).filter(Boolean))];
      if (cats.length < 2) {
        pills.innerHTML = "";
        return;
      }
      pills.innerHTML = ["", ...cats]
        .map(
          (c) =>
            `<button type="button" class="mc-pill${c === local.category ? " mc-active" : ""}" data-mc-cat="${escapeHtml(c)}">${escapeHtml(c || label("all"))}</button>`
        )
        .join("");
    }

    function renderGrid() {
      if (state.loadError) {
        grid.innerHTML = `<p class="mc-error">Error cargando el catálogo: ${escapeHtml(state.loadError.message)}</p>`;
        return;
      }
      const q = local.q.trim().toLowerCase();
      let list = baseList().filter((p) => {
        const matchCat = !local.category || p.category === local.category;
        const hay = `${p.title || ""} ${p.shortDescription || ""} ${p.category || ""}`.toLowerCase();
        return matchCat && (!q || hay.includes(q));
      });
      // Destacados primero (sort estable: respeta el orden original dentro de cada grupo).
      list = list.sort((a, b) => Number(b.featured === true) - Number(a.featured === true));
      if (opts.limit) list = list.slice(0, opts.limit);

      if (!list.length) {
        grid.innerHTML = `<p class="mc-empty">${escapeHtml(label("noResults"))}</p>`;
        return;
      }

      grid.innerHTML = list
        .map((p) => {
          const id = escapeHtml(p.id);
          const hasFiles = (p.attachments || []).some((a) => a && a.driveUrl);
          return `
            <article class="mc-card${p.featured ? " mc-is-featured" : ""}">
              <div class="mc-card-media" data-mc-open="${id}">
                <img src="${escapeHtml(imageUrl(p.imageDrive))}" alt="${escapeHtml(p.title)}" loading="lazy" />
                ${p.featured ? `<span class="mc-badge-featured">${escapeHtml(label("featured"))}</span>` : ""}
                ${hasFiles ? `<span class="mc-badge-file">${escapeHtml(label("hasFile"))}</span>` : ""}
              </div>
              <div class="mc-card-body">
                <span class="mc-cat">${escapeHtml(p.category || "General")}</span>
                <h3 class="mc-card-title" data-mc-open="${id}">${escapeHtml(p.title)}</h3>
                <p class="mc-card-desc">${escapeHtml(p.shortDescription || "")}</p>
                <div class="mc-card-footer">
                  <span class="mc-price">${escapeHtml(formatMoney(p.price))}</span>
                  <div class="mc-card-actions">
                    <button type="button" class="mc-btn mc-btn-outline" data-mc-open="${id}">${escapeHtml(label("view"))}</button>
                    <button type="button" class="mc-btn mc-btn-primary" data-mc-add="${id}">${escapeHtml(label("add"))}</button>
                  </div>
                </div>
              </div>
            </article>`;
        })
        .join("");
      grid.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => onImgError(img)));
    }

    el.addEventListener("click", (e) => {
      const cat = e.target.closest("[data-mc-cat]");
      if (cat) {
        local.category = cat.dataset.mcCat;
        renderPills();
        renderGrid();
        return;
      }
      const add = e.target.closest("[data-mc-add]");
      if (add) {
        addToCart(add.dataset.mcAdd, 1);
        openCart();
        return;
      }
      const open = e.target.closest("[data-mc-open]");
      if (open) {
        const p = state.products.find((x) => x.id === open.dataset.mcOpen);
        if (p) openModal(p);
      }
    });

    if (search) {
      search.placeholder = label("search");
      search.addEventListener("input", () => {
        local.q = search.value;
        renderGrid();
      });
    }

    loadData().then(() => {
      if (search) search.placeholder = label("search");
      renderPills();
      renderGrid();
    });
  }

  /* -------------------------------------------------- textos y botones del sitio */

  function contactLine() {
    const c = state.config.contact || {};
    return [state.config.siteName, c.location, c.schedule, c.instagram ? `IG: ${c.instagram}` : ""]
      .filter(Boolean)
      .join(" · ");
  }

  function fillTexts() {
    document.querySelectorAll("[data-mc-text]").forEach((el) => {
      const key = el.dataset.mcText;
      const value = key === "contactLine" ? contactLine() : getPath(state.config, key);
      if (value) el.textContent = String(value);
    });
    document.querySelectorAll("img[data-mc-img]").forEach((img) => {
      const value = getPath(state.config, img.dataset.mcImg);
      if (!value) return;
      img.src = imageUrl(value);
      img.hidden = false;
      img.onerror = () => {
        img.hidden = true;
      };
    });
  }

  function bindCartButtons() {
    document.querySelectorAll("[data-mc-cart-button]").forEach((btn) => {
      if (btn.dataset.mcMounted === "1") return;
      btn.dataset.mcMounted = "1";
      if (!btn.innerHTML.trim()) {
        btn.classList.add("mc-cart-button");
        btn.innerHTML = `<span data-mc-label="cart">${escapeHtml(label("cart"))}</span><span class="mc-cart-count" data-mc-cart-count>0</span>`;
      }
      btn.setAttribute("aria-haspopup", "dialog");
    });
  }

  /** Fondo sólido para modal y carrito, tomado del sitio que contiene el módulo. */
  function detectSurface() {
    const isTransparent = (c) => !c || c === "transparent" || /rgba\(.*,\s*0\)$/.test(c);
    let bg = getComputedStyle(document.body).backgroundColor;
    if (isTransparent(bg)) bg = getComputedStyle(document.documentElement).backgroundColor;
    if (!isTransparent(bg)) document.documentElement.style.setProperty("--mc-surface-auto", bg);
  }

  function bindGlobals() {
    if (state.globalsBound) return;
    state.globalsBound = true;
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (isOpen("mc-modal")) closeModal();
      else if (isOpen("mc-drawer")) closeCart();
    });

    // Clic delegado: funciona aunque un framework (React, Vue…) vuelva a dibujar el botón.
    document.addEventListener("click", (e) => {
      const btn = e.target.closest && e.target.closest("[data-mc-cart-button]");
      if (!btn) return;
      e.preventDefault();
      openCart();
    });

    // Monta marcadores que aparecen después (islas de Astro hidratadas más tarde, contenido dinámico).
    const SELECTOR =
      "[data-mc-catalog]:not([data-mc-mounted]), [data-mc-cart-button]:not([data-mc-mounted]), [data-mc-cart-count], [data-mc-text], img[data-mc-img]";
    let scheduled = false;
    const observer = new MutationObserver((mutations) => {
      if (scheduled) return;
      const relevant = mutations.some((m) =>
        Array.from(m.addedNodes).some(
          (n) =>
            n.nodeType === 1 &&
            !n.closest(".mc-overlay, .mc-grid") &&
            (n.matches(SELECTOR) || n.querySelector(SELECTOR))
        )
      );
      if (!relevant) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        mount();
      });
    });
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }

  /* -------------------------------------------------------------------- montaje */

  function mount() {
    loadCart();
    detectSurface();
    bindGlobals();
    ensureOverlays();
    bindCartButtons();
    document.querySelectorAll("[data-mc-catalog]").forEach(mountCatalog);
    renderCart();

    loadData().then(() => {
      applyLabels(document);
      fillTexts();
      syncCartWithCatalog();
      renderCart();
    });
  }

  window.MiniCatalog = {
    mount,
    addToCart,
    removeFromCart,
    openCart,
    closeCart,
    getCart,
    formatMoney,
    imageUrl,
    downloadUrl,
    extractDriveId,
    processCheckout,
    buildWhatsappMessage,
    get config() {
      return state.config;
    },
    get products() {
      return state.products;
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount);
  } else {
    mount();
  }
  // Astro con View Transitions reemplaza el <body> al navegar: volver a montar.
  document.addEventListener("astro:page-load", mount);
})();
