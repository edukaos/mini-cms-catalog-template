/**
 * PaymentAdapter: Capa extensible para cerrar el pedido.
 * Hoy genera el enlace de WhatsApp con detalle completo de productos y comentarios;
 * a futuro permite enchufar Mercado Pago, pasarelas o webhooks.
 */
window.PaymentAdapter = (() => {
  function cleanPhone(phone) {
    return String(phone || "").replace(/\D+/g, "");
  }

  function formatMoney(amount, config) {
    const currency = (config && config.currency) || "$";
    const locale = (config && config.locale) || "es-AR";
    const numeric = Number(amount) || 0;
    const formatted = numeric.toLocaleString(locale, {
      minimumFractionDigits: Number.isInteger(numeric) ? 0 : 2,
      maximumFractionDigits: 2
    });
    return `${currency} ${formatted}`;
  }

  function buildWhatsappMessage(items, config) {
    const cfg = config || {};
    const greeting = cfg.whatsappGreeting || "Hola! Te paso mi pedido:";
    const closingPrompt = cfg.whatsappClosingPrompt || "Comentarios adicionales:";

    const lines = [greeting];
    if (cfg.siteName) {
      lines.push(`*${cfg.siteName}*`);
    }
    lines.push("");

    let total = 0;

    items.forEach((item, index) => {
      const qty = Number(item.qty) || 1;
      const unitPrice = Number(item.price) || 0;
      const subtotal = qty * unitPrice;
      total += subtotal;

      const desc = (item.shortDescription || item.fullDescription || "").trim();

      lines.push(`${index + 1}. *${item.title}*`);
      lines.push(`   • Cantidad: ${qty}`);
      lines.push(`   • Precio unitario: ${formatMoney(unitPrice, cfg)}`);
      if (desc) {
        lines.push(`   • Descripción: ${desc}`);
      }
      lines.push(`   • Subtotal: ${formatMoney(subtotal, cfg)}`);
      lines.push("");
    });

    lines.push(`*Total del pedido: ${formatMoney(total, cfg)}*`);
    lines.push("");
    lines.push(`${closingPrompt} `);

    return lines.join("\n");
  }

  function checkoutViaWhatsapp(items, config) {
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false, error: "El carrito está vacío." };
    }

    const phone = cleanPhone(config && config.whatsappNumber);
    if (!phone) {
      return { ok: false, error: "Configurá el número de WhatsApp en data/config.json o en el panel Admin." };
    }

    const message = buildWhatsappMessage(items, config);
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
    window.open(url, "_blank", "noopener,noreferrer");

    return { ok: true, url };
  }

  async function processCheckout(items, config) {
    const mode = (config && config.checkout && config.checkout.mode) || "whatsapp";

    if (mode === "whatsapp") {
      return checkoutViaWhatsapp(items, config);
    }

    return checkoutViaWhatsapp(items, config);
  }

  return {
    formatMoney,
    buildWhatsappMessage,
    checkoutViaWhatsapp,
    processCheckout
  };
})();
