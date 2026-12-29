# Feel Nothing Web

Sitio estatico con servidor Node para servir archivos locales y registrar pedidos.

## Comandos

```bash
npm start
```

El servidor levanta la web en `http://localhost:3000` por defecto. Se puede cambiar el puerto con la variable `PORT`.

## Checkout con Mercado Pago y Supabase

El checkout usa Checkout Pro de Mercado Pago. El navegador envía el carrito y los datos del comprador a `/api/orders`; el servidor vuelve a calcular los precios y el envío con `lib/catalog.js`, registra la orden como pendiente en Supabase y crea la orden de pago con el Access Token privado. El cliente paga en Mercado Pago y vuelve a `payment.html`, donde el servidor consulta el estado directamente a Mercado Pago.

Las notificaciones se reciben en `/api/mercadopago/webhook`. La firma se valida en el servidor antes de guardar el estado de pago. El carrito solo se limpia cuando Mercado Pago confirma la orden como `processed` y `accredited`.

Variables necesarias en `.env`:

```bash
SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_SECRET_KEY=tu_secret_key_de_supabase
SUPABASE_ORDERS_TABLE=orders
MP_ACCESS_TOKEN=tu_access_token_privado_de_mercado_pago
MP_WEBHOOK_SECRET=tu_firma_secreta_de_webhook
PUBLIC_SITE_URL=https://tu-dominio.com
SUPABASE_REVIEWS_TABLE=reviews
```

Ejecutá `supabase/mercadopago-orders.sql` una vez en el SQL Editor de Supabase para crear o actualizar la tabla `orders`. En `SUPABASE_URL` podés usar la URL del proyecto o la URL de Data API; el servidor quita `/rest/v1/` si viene incluido. La clave `SUPABASE_SECRET_KEY` y `MP_ACCESS_TOKEN` son secretos de servidor; no deben ir en archivos del navegador.

En Mercado Pago, configurá un Webhook para el evento **Order** con la URL pública `https://tu-dominio.com/api/mercadopago/webhook`. Copiá la firma secreta que genera Mercado Pago a `MP_WEBHOOK_SECRET`. Cargá `PUBLIC_SITE_URL`, `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `SUPABASE_URL` y `SUPABASE_SECRET_KEY` en las variables de entorno de Vercel y redeployá.

La API de opiniones sigue en `api/reviews.js` y usa la tabla `reviews`; ejecutá `supabase/reviews.sql` una vez en el SQL Editor de Supabase. También acepta `SUPABASE_REVIEWS_URL` si necesitás una URL separada.

## Estructura

- `index.html`: home.
- `remeras.html`, `pantalones.html`, `bermudas.html`, `buzos.html`: catalogos.
- `*-html` de producto: paginas de detalle.
- `checkout.html` y `payment.html`: checkout y retorno de Mercado Pago.
- `api/orders.js`, `api/mercadopago/webhook.js` y `lib/checkout-orders.js`: creación y verificación de pagos.
- `lib/catalog.js`: nombres, precios y talles verificados en el servidor.
- `css/main.css`: estilos de la web.
- `js/`: comportamiento de catalogo, carrito, checkout y detalle de producto.
- `img/`, `imgremeras/`, `imgpantalones/`: imagenes del sitio.
