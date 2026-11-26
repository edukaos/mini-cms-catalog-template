/**
 * CartManager: Administra el carrito persistente en localStorage y su interfaz.
 */
window.CartManager = (() => {
  const STORAGE_KEY = "minicms_cart_v1";
  let items = [];
  let siteConfig = {};
  let onChangeCallback = null;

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

    if (items.length === 0) {
      container.innerHTML = `<p style="color: var(--text-secondary); text-align: center; padding: 32px 12px;">Tu carrito está vacío.</p>`;
      return;
    }

    container.innerHTML = items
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

  function init(config, onChange) {
    siteConfig = config || {};
    onChangeCallback = onChange || null;
    loadFromStorage();
    renderDrawer();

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
      sendBtn.addEventListener("click", () => {
        if (!window.PaymentAdapter) return;
        const result = window.PaymentAdapter.processCheckout(items, siteConfig);
        if (!result.ok && result.error) {
          alert(result.error);
        }
      });
    }
  }

  return {
    init,
    addItem,
    updateQty,
    removeItem,
    openDrawer,
    closeDrawer,
    getItems: () => [...items]
  };
})();
