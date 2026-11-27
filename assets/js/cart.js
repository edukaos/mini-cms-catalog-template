/**
 * CartManager: Administra el carrito persistente en localStorage y su interfaz.
 */
window.CartManager = (() => {
  const STORAGE_KEY = "minicms_cart_v1";
  let items = [];
  let siteConfig = {};
  let onChangeCallback = null;
  let syncNotice = "";
  let initialized = false;

  function loadFromStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      items = Array.isArray(parsed) ? parsed : [];
    } catch {
      items = [];
    }
  }

  function saveToStorage() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignorar si localStorage no está disponible
    }
  }

  function getTotalCount() {
    return items.reduce((acc, item) => acc + (Number(item.qty) || 1), 0);
  }

  function getTotalAmount() {
    return items.reduce((acc, item) => acc + (Number(item.qty) || 1) * (Number(item.price) || 0), 0);
  }

  function notify() {
    saveToStorage();
    renderDrawer();
    if (typeof onChangeCallback === "function") {
      onChangeCallback(items);
    }
  }

  function addItem(product, qtyToAdd = 1) {
    if (!product || !product.id) return;
    const existing = items.find((i) => i.id === product.id);
    if (existing) {
      existing.qty += qtyToAdd;
    } else {
      items.push({
        id: product.id,
        title: product.title,
        price: Number(product.price) || 0,
        shortDescription: product.shortDescription || "",
        fullDescription: product.fullDescription || "",
        imageSrc: window.DriveHelper ? window.DriveHelper.getImageUrl(product.imageDrive) : "",
        qty: qtyToAdd
      });
    }
    notify();
  }

  function updateQty(id, delta) {
    const target = items.find((i) => i.id === id);
    if (!target) return;
    target.qty += delta;
    if (target.qty <= 0) {
      items = items.filter((i) => i.id !== id);
    }
    notify();
  }

  function removeItem(id) {
    items = items.filter((i) => i.id !== id);
    notify();
  }

  function openDrawer() {
    const backdrop = document.getElementById("cartDrawerBackdrop");
    if (backdrop) {
      backdrop.classList.add("open");
      backdrop.setAttribute("aria-hidden", "false");
    }
  }

  function closeDrawer() {
    const backdrop = document.getElementById("cartDrawerBackdrop");
    if (backdrop) {
      backdrop.classList.remove("open");
      backdrop.setAttribute("aria-hidden", "true");
    }
  }

  function renderDrawer() {
    const badge = document.getElementById("cartCount");
    const container = document.getElementById("cartItemsContainer");
    const totalEl = document.getElementById("cartTotal");
    const fmt = window.PaymentAdapter ? window.PaymentAdapter.formatMoney : (v) => `$${v}`;

    if (badge) badge.textContent = String(getTotalCount());
    if (totalEl) totalEl.textContent = fmt(getTotalAmount(), siteConfig);
    if (!container) return;

    const noticeHtml = syncNotice
      ? `<p class="cart-notice" role="status">${escapeHtml(syncNotice)}</p>`
      : "";

    if (items.length === 0) {
      container.innerHTML = `${noticeHtml}<p style="color: var(--text-secondary); text-align: center; padding: 32px 12px;">Tu carrito está vacío.</p>`;
      return;
    }

    container.innerHTML = noticeHtml + items
      .map((item) => {
        const subtotal = (Number(item.qty) || 1) * (Number(item.price) || 0);
        return `
          <div class="cart-item">
            <div class="cart-item-top">
              <div>
                <strong>${escapeHtml(item.title)}</strong>
                <div style="font-size: 0.85rem; color: var(--text-secondary);">
                  ${fmt(item.price, siteConfig)} c/u
                </div>
              </div>
              <button type="button" class="btn btn-outline" style="padding: 4px 10px; font-size: 0.8rem;" data-remove-id="${escapeAttr(item.id)}">
                Quitar
              </button>
            </div>
            <div class="cart-item-controls">
              <div class="qty-box">
                <button type="button" data-dec-id="${escapeAttr(item.id)}" aria-label="Restar cantidad">−</button>
                <span>${item.qty}</span>
                <button type="button" data-inc-id="${escapeAttr(item.id)}" aria-label="Sumar cantidad">+</button>
              </div>
              <strong>${fmt(subtotal, siteConfig)}</strong>
            </div>
          </div>
        `;
      })
      .join("");

    container.querySelectorAll("[data-inc-id]").forEach((btn) => {
      btn.addEventListener("click", () => updateQty(btn.dataset.incId, 1));
    });
    container.querySelectorAll("[data-dec-id]").forEach((btn) => {
      btn.addEventListener("click", () => updateQty(btn.dataset.decId, -1));
    });
    container.querySelectorAll("[data-remove-id]").forEach((btn) => {
      btn.addEventListener("click", () => removeItem(btn.dataset.removeId));
    });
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

  /**
   * Actualiza los ítems guardados con los datos vigentes del catálogo:
   * precios, títulos, descripciones e imágenes. Quita productos eliminados u ocultos.
   */
  function syncWithCatalog(products) {
    if (!Array.isArray(products)) return;
    const byId = new Map(products.filter((p) => p && p.id).map((p) => [p.id, p]));

    const removed = [];
    let priceChanged = false;

    items = items.filter((item) => {
      const prod = byId.get(item.id);
      if (!prod || prod.active === false) {
        removed.push(item.title);
        return false;
      }
      const newPrice = Number(prod.price) || 0;
      if (newPrice !== Number(item.price)) priceChanged = true;

      item.title = prod.title;
      item.price = newPrice;
      item.shortDescription = prod.shortDescription || "";
      item.fullDescription = prod.fullDescription || "";
      item.imageSrc = window.DriveHelper ? window.DriveHelper.getImageUrl(prod.imageDrive) : "";
      return true;
    });

    const notes = [];
    if (removed.length) {
      notes.push(`Quitamos del carrito productos que ya no están disponibles: ${removed.join(", ")}.`);
    }
    if (priceChanged) {
      notes.push("Algunos precios se actualizaron según el catálogo vigente.");
    }
    syncNotice = notes.join(" ");
    notify();
  }

  function setConfig(config) {
    siteConfig = config || {};
    renderDrawer();
  }

  function isDrawerOpen() {
    const backdrop = document.getElementById("cartDrawerBackdrop");
    return Boolean(backdrop && backdrop.classList.contains("open"));
  }

  function init(config, onChange) {
    siteConfig = config || {};
    onChangeCallback = onChange || null;
    loadFromStorage();
    renderDrawer();

    if (initialized) return;
    initialized = true;

    const openBtn = document.getElementById("openCartBtn");
    const closeBtn = document.getElementById("closeCartBtn");
    const backdrop = document.getElementById("cartDrawerBackdrop");
    const sendBtn = document.getElementById("sendWhatsappBtn");

    if (openBtn) openBtn.addEventListener("click", openDrawer);
    if (closeBtn) closeBtn.addEventListener("click", closeDrawer);
    if (backdrop) {
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) closeDrawer();
      });
    }
    if (sendBtn) {
      sendBtn.addEventListener("click", async () => {
        if (!window.PaymentAdapter) return;
        try {
          const result = await window.PaymentAdapter.processCheckout(items, siteConfig);
          if (result && !result.ok && result.error) {
            alert(result.error);
          }
        } catch (err) {
          alert(`No se pudo enviar el pedido: ${err.message}`);
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && isDrawerOpen()) closeDrawer();
    });
  }

  return {
    init,
    setConfig,
    syncWithCatalog,
    isDrawerOpen,
    addItem,
    updateQty,
    removeItem,
    openDrawer,
    closeDrawer,
    getItems: () => [...items]
  };
})();
