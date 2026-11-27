# Mini-CMS Catálogo + Carrito WhatsApp (GitHub + Cloudflare Pages)

Catálogo de productos con imágenes en Google Drive, carrito persistente y envío del pedido por WhatsApp,
más un panel Admin que guarda los cambios directo en GitHub.

Funciona de dos formas:

- **Sitio base** (este repo tal cual): sitio estático, sin compilación, con un diseño simple.
- **Dentro de un tema de Astro**: el diseño lo pone el tema y el catálogo se integra como módulo.
  Ver [`astro/INTEGRACION.md`](astro/INTEGRACION.md).

## Estructura

```text
mini-catalog/          Módulo portable (sin dependencias)
  mini-catalog.js      Catálogo, detalle, carrito, WhatsApp y Drive. Se monta solo.
  mini-catalog.css     Estilos aislados (.mc-*) con variables --mc-* para adaptarlos a cada diseño
  admin.js             Lógica del panel Admin
admin/index.html       Panel Admin (se abre en /admin/)
data/config.json       Datos del negocio, WhatsApp y textos
data/products.json     Productos
index.html             Sitio base
assets/css/site.css    Diseño del sitio base
astro/                 Componentes y guía para integrar el módulo en temas de Astro
```

## 1. Convertir este repo en Template en GitHub
1. En GitHub, entrá a **Settings → General** y marcá **Template repository**.
2. Para cada cliente: **Use this template → Create a new repository**.

## 2. Publicar en Cloudflare Pages
1. **Cloudflare → Workers & Pages → Create → Pages → Connect to Git** y elegí el repo.
2. Sitio base: **Build command** vacío y **Build output directory** `/`.
   Tema Astro: preset **Astro**, build `npm run build`, salida `dist`.
3. Cada cambio en `main` (incluidos los del panel Admin) se publica solo.

## 3. Imágenes y archivos en Google Drive
1. Compartí cada archivo como **Cualquier persona con el enlace (Lector)**.
2. Pegá el enlace o el ID en el panel Admin. El módulo lo convierte en imagen o en descarga directa.

## 4. Usar el módulo en cualquier página
```html
<link rel="stylesheet" href="/mini-catalog/mini-catalog.css" />
<script src="/mini-catalog/mini-catalog.js" data-data-url="/data/" defer></script>

<button data-mc-cart-button></button>                     <!-- botón del carrito -->
<div data-mc-catalog></div>                               <!-- catálogo completo -->
<div data-mc-catalog data-mc-featured-only data-mc-limit="3" data-mc-toolbar="false"></div>  <!-- destacados -->
<span data-mc-text="siteName"></span>                     <!-- textos de config.json -->
```

## 5. Textos por rubro
Botones y mensajes se cambian desde `labels` en `data/config.json` (por ejemplo "Consultar" en vez de
"Agregar" para inmobiliarias). La lista completa está en `DEFAULT_LABELS` en `mini-catalog/mini-catalog.js`.

## 6. Escalabilidad futura
- **Pagos online:** `processCheckout` en `mini-catalog.js` es el punto para sumar Mercado Pago u otras pasarelas.
