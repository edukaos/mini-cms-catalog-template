# Mini-CMS Catálogo + Carrito WhatsApp (GitHub + Cloudflare Pages)

Plantilla base estática y escalable para lanzar sitios con catálogo, archivos alojados en Google Drive, carrito persistente y envío de pedidos por WhatsApp con detalle de producto y espacio para comentarios.

## 1. Convertir este repo en Template en GitHub
1. Subí este proyecto a un repositorio en GitHub (ej. `mini-cms-catalog-template`).
2. En GitHub, entrá a **Settings → General** y marcá la casilla **Template repository**.
3. Cada vez que quieras un sitio nuevo para un cliente, hacé clic en **Use this template → Create a new repository**.

## 2. Conectar a Cloudflare Pages
1. En el dashboard de **Cloudflare → Workers & Pages → Create → Pages → Connect to Git**.
2. Seleccioná el nuevo repositorio creado desde la plantilla.
3. Dejá el **Build command** vacío (sitio estático directo) y el **Build output directory** en `/` (o vacío/raíz).
4. Guardá y desplegá. Cada cambio en `main` se publicará automáticamente.

## 3. Imágenes y archivos en Google Drive
1. En el Google Drive del cliente, compartí las imágenes y archivos (PDF, catálogos, etc.) con permiso **Cualquier persona con el enlace (Lector)**.
2. Pegá el enlace completo o el ID del archivo en `admin.html` o directamente en `data/products.json`.
3. `drive-helper.js` convierte automáticamente las imágenes para mostrarlas y los archivos adjuntos para descarga directa.

## 4. Escalabilidad futura
- **Más plantillas:** agregá nuevos archivos `assets/css/theme-<nombre>.css` y habilitalos en `data/config.json` y el selector de `admin.html`.
- **Pagos online o base de datos:** extendé `assets/js/payment-adapter.js` para sumar pasarelas o conectar un worker / base de datos cuando el cliente lo requiera.
