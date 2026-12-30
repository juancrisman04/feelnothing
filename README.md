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

## Seguridad

- Los archivos `.env` y `.env.*` se excluyen de Git y Vercel; solo `.env.example` se versiona. Nunca pegues claves privadas en el código ni en el chat.
- `SUPABASE_SECRET_KEY`, `MP_ACCESS_TOKEN` y `MP_WEBHOOK_SECRET` se usan únicamente en funciones de servidor. Las tablas `orders` y `reviews` tienen RLS y no otorgan acceso a `anon` ni `authenticated`.
- El formulario de compra guarda los datos del cliente en `sessionStorage` para borrarlos al cerrar la pestaña; no los conserva en el almacenamiento permanente del navegador.
- Las APIs aceptan JSON acotado, validan el origen para operaciones del navegador y aplican límites por dirección IP. Las reviews también usan un límite compartido en Supabase, con huellas HMAC de IP en lugar de guardar direcciones IP. Mercado Pago verifica la firma del webhook antes de consultar o actualizar una orden.
- Vercel aplica cabeceras contra MIME sniffing, iframes, envío de referrer y permisos de dispositivos. Vercel Firewall limita `POST /api/orders`; las notificaciones de `/api/mercadopago/webhook` no deben entrar en esa regla para permitir sus reintentos.
- Las órdenes contienen datos necesarios para entregar la compra. Limitá el acceso al proyecto Supabase y definí un plazo de retención/borrado para los pedidos que ya no necesites.

Para habilitar el límite compartido de reviews, ejecutá `supabase/secure-api-rate-limits.sql` en el SQL Editor de Supabase antes de desplegar la versión que lo usa. La tabla solo admite acceso desde el rol `service_role`; la función permite hasta 5 envíos por hora por IP.

Para validar Checkout Pro sin pagos reales, usá una deployment Preview con el Access Token de prueba de Mercado Pago y las variables de Supabase limitadas a Preview. El retorno de pago usa la URL propia de esa deployment; no configures `PUBLIC_SITE_URL` para Preview.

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
