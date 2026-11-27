# Integrar el Mini-Catálogo en un tema de Astro

El diseño lo pone el tema; el módulo agrega catálogo, carrito, pedido por WhatsApp y panel Admin.
Se hace **una vez por tema** y el resultado queda como plantilla para nuevos clientes.

## 1. Copiar archivos al tema

| Desde este repo | Hacia el tema Astro |
|---|---|
| `mini-catalog/` | `public/mini-catalog/` |
| `data/config.json`, `data/products.json` | `public/data/` |
| `admin/index.html` | `public/admin/index.html` |
| `astro/components/*.astro` | `src/components/mini-catalog/` |

En `public/admin/index.html` cambiá esta línea, porque en Astro los datos viven en `public/data/` dentro del repo:

```html
<meta name="mc-repo-data-path" content="public/data/" />
```

## 2. Conectar en el layout

En el layout principal del tema (por lo general `src/layouts/Layout.astro` o `BaseLayout.astro`), dentro de `<head>`:

```astro
---
import MiniCatalogHead from "../components/mini-catalog/MiniCatalogHead.astro";
---
<head>
  ...
  <MiniCatalogHead />
</head>
```

## 3. Botón del carrito en el menú

En el componente del encabezado (`Header.astro`, `Nav.astro`, `Navbar.tsx`…):

```astro
---
import CartButton from "../components/mini-catalog/CartButton.astro";
---
<CartButton />
<!-- o con las clases del tema: -->
<CartButton class="btn btn-primary">Pedido <span data-mc-cart-count>0</span></CartButton>
```

Si el encabezado es un componente React/Vue/Svelte, no hace falta un componente:
cualquier elemento con el atributo `data-mc-cart-button` abre el carrito, y cualquier
`data-mc-cart-count` muestra la cantidad.

## 4. Página de catálogo y secciones

Crear `src/pages/catalogo.astro` con el layout del tema:

```astro
---
import Layout from "../layouts/Layout.astro";
import Catalog from "../components/mini-catalog/Catalog.astro";
---
<Layout title="Catálogo">
  <section class="container">   <!-- usar el contenedor del tema -->
    <h1>Catálogo</h1>
    <Catalog />
  </section>
</Layout>
```

Sección de destacados en la home:

```astro
<Catalog featuredOnly limit={3} toolbar={false} />
```

## 5. Ajustar el estilo al tema

El módulo hereda la tipografía y el color de texto. Para que use los colores del tema,
agregá en el CSS global del tema (por ejemplo `src/styles/global.css`):

```css
:root {
  --mc-accent: var(--color-primary, #0f766e);   /* color de botones y filtros activos */
  --mc-accent-text: #ffffff;
  --mc-radius: 16px;                            /* bordes de tarjetas */
  --mc-btn-radius: 999px;                       /* bordes de botones */
  --mc-card-aspect: 4 / 3;                      /* 16 / 10 para inmobiliarias, 3 / 4 para moda */
  --mc-font-heading: inherit;                   /* o la fuente de títulos del tema */
}
```

Todas las variables están al principio de `mini-catalog/mini-catalog.css`.

## 6. Textos según el rubro

Los textos de botones y del carrito se cambian en `data/config.json`, sin tocar código.
Ejemplo para una inmobiliaria:

```json
"labels": {
  "cart": "Mis consultas",
  "cartTitle": "Propiedades a consultar",
  "add": "Consultar",
  "addLong": "Agregar a la consulta",
  "send": "Enviar consulta por WhatsApp",
  "empty": "Todavía no agregaste propiedades."
}
```

La lista completa de textos está en `DEFAULT_LABELS`, al principio de `mini-catalog/mini-catalog.js`.

## 7. Limpiar el tema y publicar

- Quitar banners o enlaces promocionales del autor del tema y la página de demo que no se use.
- Mantener el archivo `LICENSE` del tema (MIT y similares exigen conservar el aviso de copyright).
- Cloudflare Pages: **Framework preset: Astro**, build command `npm run build`, output `dist`.
- Probar: `npm run dev`, abrir `/catalogo`, agregar un producto y enviar el pedido.

## Compatibilidad

- Funciona con o sin View Transitions de Astro (`<ClientRouter />`): el módulo se vuelve a montar al navegar.
- No depende de React, Tailwind ni otra librería: sirve igual en temas hechos con cualquier stack.
