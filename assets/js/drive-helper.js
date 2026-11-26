/**
 * DriveHelper: Normaliza enlaces e IDs de Google Drive para imágenes y descargas.
 * Requisito en Drive: el archivo debe tener permiso "Cualquier persona con el enlace (Lector)".
 */
window.DriveHelper = (() => {
  const PLACEHOLDER_SVG =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600">
        <rect width="800" height="600" fill="#efeae2"/>
        <rect x="40" y="40" width="720" height="520" rx="16" fill="none" stroke="#c8beb0" stroke-width="2" stroke-dasharray="8 8"/>
        <text x="400" y="290" text-anchor="middle" font-family="sans-serif" font-size="22" fill="#7c7265">Imagen del producto</text>
        <text x="400" y="325" text-anchor="middle" font-family="sans-serif" font-size="14" fill="#9a8f80">Configurar enlace de Google Drive en Admin</text>
      </svg>
    `);

  function extractFileId(input) {
    if (!input || typeof input !== "string") return "";
    const trimmed = input.trim();
    if (!trimmed) return "";

    if (/^https?:\/\//i.test(trimmed) && !trimmed.includes("google.com")) {
      return null;
    }

    const pathMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{15,})/);
    if (pathMatch && pathMatch[1]) return pathMatch[1];

    const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
    if (queryMatch && queryMatch[1]) return queryMatch[1];

    if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) {
      return trimmed;
    }

    return "";
  }

  function getImageUrl(driveInput) {
    if (!driveInput || !driveInput.trim()) return PLACEHOLDER_SVG;

    const id = extractFileId(driveInput);
    if (id === null) return driveInput.trim();
    if (!id) return PLACEHOLDER_SVG;

    return `https://lh3.googleusercontent.com/d/${id}=w1200`;
  }

  function getDownloadUrl(driveInput) {
    if (!driveInput || !driveInput.trim()) return "";

    const id = extractFileId(driveInput);
    if (id === null) return driveInput.trim();
    if (!id) return "";

    return `https://drive.google.com/uc?export=download&id=${id}`;
  }

  function handleImageError(imgElement) {
    if (!imgElement || imgElement.dataset.fallbackApplied === "true") return;
    imgElement.dataset.fallbackApplied = "true";
    imgElement.src = PLACEHOLDER_SVG;
  }

  return {
    PLACEHOLDER_SVG,
    extractFileId,
    getImageUrl,
    getDownloadUrl,
    handleImageError
  };
})();
