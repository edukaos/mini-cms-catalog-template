/**
 * AdminApp: Gestiona configuración y productos y publica cambios en GitHub.
 */
(() => {
  const SESSION_KEY = "minicms_gh_session_v1";

  function metaContent(name, fallback) {
    const el = document.querySelector(`meta[name="${name}"]`);
    return (el && el.content) || fallback;
  }

  // URL pública desde donde se leen los JSON (para el modo solo lectura).
  const DATA_URL = metaContent("mc-data-url", "/data/").replace(/\/?$/, "/");
  const DEFAULT_REPO_DATA_PATH = metaContent("mc-repo-data-path", "data/");

  const state = {
    config: {},
    products: [],
    shas: {}
  };

  function repoPath(file) {
    const input = document.getElementById("ghDataPath");
    const base = ((input && input.value.trim()) || DEFAULT_REPO_DATA_PATH).replace(/^\/+/, "").replace(/\/?$/, "/");
    return `${base}${file}`;
  }

  function showStatus(message, type = "ok") {
    const bar = document.getElementById("statusBar");
    if (!bar) return;
    bar.textContent = message;
    bar.className = `status-bar show ${type}`;
    bar.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function getGhCreds() {
    const owner = document.getElementById("ghOwner").value.trim();
    const repo = document.getElementById("ghRepo").value.trim();
    const branch = document.getElementById("ghBranch").value.trim() || "main";
    const token = document.getElementById("ghToken").value.trim();
    const dataPath = document.getElementById("ghDataPath").value.trim();

    if (owner || repo || branch) {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ owner, repo, branch, dataPath }));
    }

    return { owner, repo, branch, token };
  }

  function restoreSessionMeta() {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const meta = JSON.parse(raw);
      if (meta.owner) document.getElementById("ghOwner").value = meta.owner;
      if (meta.repo) document.getElementById("ghRepo").value = meta.repo;
      if (meta.branch) document.getElementById("ghBranch").value = meta.branch;
      if (meta.dataPath) document.getElementById("ghDataPath").value = meta.dataPath;
    } catch {
      // Ignorar errores de storage
    }
  }

  function encodeUtf8ToBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function decodeBase64ToUtf8(b64) {
    const clean = b64.replace(/\n/g, "");
    const binary = atob(clean);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }

  async function fetchGithubFile(path, creds) {
    const url = `https://api.github.com/repos/${encodeURIComponent(creds.owner)}/${encodeURIComponent(creds.repo)}/contents/${path}?ref=${encodeURIComponent(creds.branch)}`;
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${creds.token}`,
        Accept: "application/vnd.github+json"
      }
    });
    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(`Error leyendo ${path} (${res.status}): ${errBody.message || res.statusText}`);
    }
    const data = await res.json();
    state.shas[path] = data.sha;
    return JSON.parse(decodeBase64ToUtf8(data.content));
  }

  async function putGithubFile(path, jsonObj, commitMessage, creds) {
    if (!creds.owner || !creds.repo || !creds.token) {
      throw new Error("Completá Owner, Repositorio y Personal Access Token de GitHub.");
    }

    if (!state.shas[path]) {
      try {
        await fetchGithubFile(path, creds);
      } catch {
        // Si el archivo no existe aún, se creará sin sha
      }
    }

    const body = {
      message: commitMessage,
      content: encodeUtf8ToBase64(JSON.stringify(jsonObj, null, 2) + "\n"),
      branch: creds.branch
    };
    if (state.shas[path]) {
      body.sha = state.shas[path];
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(creds.owner)}/${encodeURIComponent(creds.repo)}/contents/${path}`;
    const res = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${creds.token}`,
        Accept: "application/vnd.github+json",
        "Content-Type": "application/json"
      },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => ({}));
      throw new Error(`Error guardando ${path} (${res.status}): ${errBody.message || res.statusText}`);
    }

    const result = await res.json();
    if (result.content && result.content.sha) {
      state.shas[path] = result.content.sha;
    }
  }

  function populateConfigForm(cfg) {
    document.getElementById("cfgSiteName").value = cfg.siteName || "";
    document.getElementById("cfgWhatsapp").value = cfg.whatsappNumber || "";
    document.getElementById("cfgCurrency").value = cfg.currency || "$";
    document.getElementById("cfgLogoDrive").value = cfg.logoDriveId || "";
    document.getElementById("cfgInstagram").value = (cfg.contact && cfg.contact.instagram) || "";
    document.getElementById("cfgTagline").value = cfg.tagline || "";
    document.getElementById("cfgWaGreeting").value = cfg.whatsappGreeting || "Hola! Te paso el detalle de mi pedido:";
    document.getElementById("cfgWaClosing").value = cfg.whatsappClosingPrompt || "Comentarios o aclaraciones adicionales:";
  }

  function readConfigForm() {
    const prev = state.config || {};
    return {
      ...prev,
      siteName: document.getElementById("cfgSiteName").value.trim(),
      whatsappNumber: document.getElementById("cfgWhatsapp").value.trim(),
      currency: document.getElementById("cfgCurrency").value.trim() || "$",
      logoDriveId: document.getElementById("cfgLogoDrive").value.trim(),
      tagline: document.getElementById("cfgTagline").value.trim(),
      whatsappGreeting: document.getElementById("cfgWaGreeting").value.trim(),
      whatsappClosingPrompt: document.getElementById("cfgWaClosing").value.trim(),
      contact: {
        ...(prev.contact || {}),
        instagram: document.getElementById("cfgInstagram").value.trim()
      }
    };
  }

  function addAttachmentRow(att = { label: "", driveUrl: "", type: "PDF" }) {
    const container = document.getElementById("attachmentsList");
    const row = document.createElement("div");
    row.className = "att-item";
    row.innerHTML = `
      <input type="text" class="att-label" placeholder="Nombre visible (ej: Ficha técnica)" value="${escapeAttr(att.label || "")}" />
      <input type="text" class="att-url" placeholder="Link o ID de Google Drive" value="${escapeAttr(att.driveUrl || "")}" />
      <input type="text" class="att-type" placeholder="Tipo (PDF)" value="${escapeAttr(att.type || "Archivo")}" />
      <button type="button" class="btn-danger att-remove" title="Quitar archivo">✕</button>
    `;
    row.querySelector(".att-remove").addEventListener("click", () => row.remove());
    container.appendChild(row);
  }

  function readAttachmentRows() {
    const rows = document.querySelectorAll("#attachmentsList .att-item");
    const list = [];
    rows.forEach((row) => {
      const label = row.querySelector(".att-label").value.trim();
      const driveUrl = row.querySelector(".att-url").value.trim();
      const type = row.querySelector(".att-type").value.trim() || "Archivo";
      if (driveUrl || label) {
        list.push({ label: label || "Archivo adjunto", driveUrl, type });
      }
    });
    return list;
  }

  function resetProductForm() {
    document.getElementById("formHeading").textContent = "3. Nuevo Producto";
    document.getElementById("prodId").value = "";
    document.getElementById("prodTitle").value = "";
    document.getElementById("prodCategory").value = "";
    document.getElementById("prodPrice").value = "";
    document.getElementById("prodShortDesc").value = "";
    document.getElementById("prodFullDesc").value = "";
    document.getElementById("prodImageDrive").value = "";
    document.getElementById("prodActive").checked = true;
    document.getElementById("prodFeatured").checked = false;
    document.getElementById("attachmentsList").innerHTML = "";
  }

  function editProduct(prod) {
    document.getElementById("formHeading").textContent = `3. Editando: ${prod.title}`;
    document.getElementById("prodId").value = prod.id;
    document.getElementById("prodTitle").value = prod.title || "";
    document.getElementById("prodCategory").value = prod.category || "";
    document.getElementById("prodPrice").value = prod.price ?? "";
    document.getElementById("prodShortDesc").value = prod.shortDescription || "";
    document.getElementById("prodFullDesc").value = prod.fullDescription || "";
    document.getElementById("prodImageDrive").value = prod.imageDrive || "";
    document.getElementById("prodActive").checked = prod.active !== false;
    document.getElementById("prodFeatured").checked = prod.featured === true;

    const attContainer = document.getElementById("attachmentsList");
    attContainer.innerHTML = "";
    (prod.attachments || []).forEach((att) => addAttachmentRow(att));

    document.getElementById("formHeading").scrollIntoView({ behavior: "smooth" });
  }

  function renderProductsList() {
    const listEl = document.getElementById("productsList");
    if (!listEl) return;

    if (!state.products.length) {
      listEl.innerHTML = `<p style="color: var(--muted);">No hay productos cargados todavía.</p>`;
      return;
    }

    listEl.innerHTML = state.products
      .map((p, idx) => {
        const isActive = p.active !== false;
        const attCount = Array.isArray(p.attachments) ? p.attachments.filter((a) => a.driveUrl).length : 0;
        return `
          <div class="prod-row">
            <div>
              <strong>${escapeHtml(p.title)}</strong>
              <span class="badge">${escapeHtml(p.category || "Sin categoría")}</span>
              <span class="badge ${isActive ? "" : "off"}">${isActive ? "Activo" : "Oculto"}</span>
              ${p.featured ? `<span class="badge">Destacado</span>` : ""}
              ${attCount ? `<span class="badge">${attCount} archivo(s)</span>` : ""}
              <div style="font-size: 0.88rem; color: var(--muted); margin-top: 4px;">
                Precio: ${escapeHtml(String(p.price ?? 0))} · ID: ${escapeHtml(p.id)}
              </div>
            </div>
            <div class="row-actions">
              <button type="button" class="btn-ghost" data-edit-idx="${idx}">Editar</button>
              <button type="button" class="btn-danger" data-del-idx="${idx}">Eliminar</button>
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-edit-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const prod = state.products[Number(btn.dataset.editIdx)];
        if (prod) editProduct(prod);
      });
    });

    listEl.querySelectorAll("[data-del-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.delIdx);
        state.products.splice(idx, 1);
        renderProductsList();
        showStatus("Producto eliminado de la lista local. Recordá pulsar 'Publicar catálogo completo en GitHub' para guardar.", "ok");
      });
    });
  }

  function saveProductToLocalList() {
    const title = document.getElementById("prodTitle").value.trim();
    if (!title) {
      showStatus("Ingresá al menos el título del producto.", "err");
      return;
    }

    const existingId = document.getElementById("prodId").value.trim();
    const id = existingId || `prod-${Date.now()}`;
    const prevObj = state.products.find((p) => p.id === id) || {};

    const productObj = {
      ...prevObj,
      id,
      title,
      category: document.getElementById("prodCategory").value.trim() || "General",
      price: Number(document.getElementById("prodPrice").value) || 0,
      shortDescription: document.getElementById("prodShortDesc").value.trim(),
      fullDescription: document.getElementById("prodFullDesc").value.trim(),
      imageDrive: document.getElementById("prodImageDrive").value.trim(),
      attachments: readAttachmentRows(),
      active: document.getElementById("prodActive").checked,
      featured: document.getElementById("prodFeatured").checked
    };

    const idx = state.products.findIndex((p) => p.id === id);
    if (idx >= 0) {
      state.products[idx] = productObj;
    } else {
      state.products.push(productObj);
    }

    renderProductsList();
    resetProductForm();
    showStatus("Producto guardado en la lista. Ahora pulsá 'Publicar catálogo completo en GitHub' para actualizar el sitio.", "ok");
  }

  async function loadLocalFallback() {
    try {
      const [cfgRes, prodRes] = await Promise.all([
        fetch(`${DATA_URL}config.json?v=${Date.now()}`),
        fetch(`${DATA_URL}products.json?v=${Date.now()}`)
      ]);
      state.config = await cfgRes.json();
      const prodData = await prodRes.json();
      state.products = Array.isArray(prodData.products) ? prodData.products : [];
      populateConfigForm(state.config);
      renderProductsList();
      showStatus("Datos locales cargados (modo lectura; para publicar necesitás token de GitHub).", "ok");
    } catch (err) {
      showStatus(`No se pudieron cargar archivos locales: ${err.message}`, "err");
    }
  }

  async function loadFromGithub() {
    const creds = getGhCreds();
    if (!creds.owner || !creds.repo || !creds.token) {
      showStatus("Completá Owner, Repositorio y Personal Access Token para leer desde GitHub.", "err");
      return;
    }
    try {
      showStatus("Cargando configuración y catálogo desde GitHub...", "ok");
      const [cfg, prodData] = await Promise.all([
        fetchGithubFile(repoPath("config.json"), creds),
        fetchGithubFile(repoPath("products.json"), creds)
      ]);
      state.config = cfg || {};
      state.products = Array.isArray(prodData.products) ? prodData.products : [];
      populateConfigForm(state.config);
      renderProductsList();
      showStatus("Datos sincronizados desde GitHub correctamente.", "ok");
    } catch (err) {
      showStatus(err.message, "err");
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

  function bindEvents() {
    document.getElementById("loadRepoBtn").addEventListener("click", loadFromGithub);
    document.getElementById("loadLocalBtn").addEventListener("click", loadLocalFallback);
    document.getElementById("addAttachmentBtn").addEventListener("click", () => addAttachmentRow());
    document.getElementById("resetFormBtn").addEventListener("click", resetProductForm);
    document.getElementById("saveProductToListBtn").addEventListener("click", saveProductToLocalList);

    document.getElementById("saveConfigBtn").addEventListener("click", async () => {
      try {
        const creds = getGhCreds();
        state.config = readConfigForm();
        await putGithubFile(repoPath("config.json"), state.config, "chore(admin): update site configuration", creds);
        showStatus("Configuración guardada en GitHub. Cloudflare Pages actualizará el sitio en segundos.", "ok");
      } catch (err) {
        showStatus(err.message, "err");
      }
    });

    document.getElementById("publishCatalogBtn").addEventListener("click", async () => {
      try {
        const creds = getGhCreds();
        const payload = {
          updatedAt: new Date().toISOString(),
          products: state.products
        };
        await putGithubFile(repoPath("products.json"), payload, "chore(admin): update products catalog", creds);
        showStatus("Catálogo publicado en GitHub. Cloudflare Pages actualizará el sitio en segundos.", "ok");
      } catch (err) {
        showStatus(err.message, "err");
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("ghDataPath").placeholder = DEFAULT_REPO_DATA_PATH;
    restoreSessionMeta();
    bindEvents();
    loadLocalFallback();
  });
})();
