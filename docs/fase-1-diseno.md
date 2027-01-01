# Surtidom: diseño de la Fase 1

Estado: **pendiente de confirmación**. Todavía no hay código.

## 1. Principios del esquema

- **Dinero en centavos enteros** (`bigint`). RD$ 1,250.00 se guarda como `125000`, para evitar errores de redondeo.
- **Los datos privados van en tablas aparte.** RLS protege filas, no columnas. Por eso costos, escalas y precios especiales no viven en la tabla pública de productos.
- **El cliente nunca escribe pedidos, pagos ni inventario directamente.** Lo hace el servidor con funciones transaccionales de PostgreSQL.
- **Existencia siempre en unidades.** Una caja es una forma de vender (`units_per_box`), no otra existencia.
- **Preparado para otros vendedores:** productos y almacenes llevan `seller_id`. Hoy habrá un solo vendedor y no se construye nada más de eso.
- Las fechas se guardan en UTC y se muestran en America/Santo_Domingo.

## 2. Tablas

Acceso: **Público** = cualquiera lee lo activo. **Dueño** = solo el cliente de esa fila. **Interno** = personal según su rol. **Admin** = solo administrador.

### Personas y permisos

| Tabla | Campos principales | Quién lee |
|---|---|---|
| `profiles` | id (de Auth), nombre, teléfono, pago al recibir bloqueado, cantidad de rechazos | Dueño, Admin |
| `staff_members` | user_id, rol (`admin`, `almacen`, `repartidor`), almacén, activo | La propia persona, Admin |
| `businesses` | user_id, nombre, RNC o cédula, teléfono, dirección, tipo, estado (`pendiente`, `aprobado`, `rechazado`, `suspendido`), motivo, aprobado por y fecha | Dueño, Admin |
| `addresses` | user_id, provincia, municipio, sector, calle, número, referencia, teléfono, latitud y longitud opcionales, principal | Dueño, Admin |
| `favorites` | user_id, product_id | Dueño |

El cliente no puede cambiar el estado de su negocio, su rol ni su bloqueo de pago al recibir.

### Catálogo

| Tabla | Campos principales | Quién lee |
|---|---|---|
| `sellers` | nombre, activo (una sola fila) | Público |
| `categories` | nombre, slug, icono, orden, activa | Público |
| `brands` | nombre, slug | Público |
| `products` | seller_id, categoría, marca, nombre, slug, descripción, garantía, tasa de ITBIS (18% por defecto), tipo (`simple`, `combo`), destacado, activo, es_ejemplo, texto de búsqueda | Público |
| `product_variants` | product_id, SKU, código de barras, nombre, atributos, **precio al detalle**, **precio de oferta** con inicio y fin, peso en gramos, activa | Público |
| `product_images` | product_id, variant_id opcional, archivo, texto alternativo, orden | Público |
| `bundle_items` | variante del combo, variante incluida, cantidad | Público |

La existencia de un combo se calcula con sus componentes, y al venderlo se reservan esos componentes.

### Precios privados

| Tabla | Campos principales | Quién lee |
|---|---|---|
| `variant_costs` | variant_id, costo | Admin |
| `wholesale_rules` | product_id, cantidad mínima, vende por (`unidad`, `caja`), unidades por caja | Negocio aprobado, Admin |
| `price_tiers` | variant_id, desde, hasta (vacío = sin tope), precio | Negocio aprobado, Admin |
| `business_prices` | business_id, variant_id, precio, vigencia | Ese negocio aprobado, Admin |

La base de datos rechaza escalas que se solapen.

### Almacenes e inventario

| Tabla | Campos principales | Quién lee |
|---|---|---|
| `warehouses` | nombre, provincia, principal, activo | Interno |
| `inventory_levels` | almacén, variante, existencia, reservado, mínimo | Interno |
| `stock_reservations` | pedido, artículo, almacén, variante, cantidad, estado (`activa`, `consumida`, `liberada`), vence | Interno |
| `inventory_movements` | tipo (`entrada`, `ajuste`, `traslado`, `despacho`, `devolución`), cantidad, motivo, usuario, fecha | Interno |
| `stock_transfers` | origen, destino, estado, pedido relacionado | Interno |
| `stock_transfer_items` | traslado, variante, cantidad | Interno |

Regla en la base de datos: `0 <= reservado <= existencia`. El público solo recibe "disponible", "quedan pocas" o "agotado".

### Territorio y envío

| Tabla | Campos principales | Quién lee |
|---|---|---|
| `provinces` | código, nombre | Público |
| `municipalities` | código, provincia, nombre | Público |
| `shipping_zones` | nombre, costo, días mínimo y máximo, método (`motorista`, `moto_app`, `paqueteria`), envío gratis desde, acepta pago al recibir, peso incluido, costo por kg extra, almacén preferido, activa | Público |
| `shipping_zone_areas` | zona, municipio, sector opcional | Público |

Si un sector tiene su propia zona, gana sobre la zona del municipio.

### Carrito y pedidos

| Tabla | Campos principales | Quién lee |
|---|---|---|
| `carts` | user_id | Dueño |
| `cart_items` | carrito, variante, cantidad (nunca precio) | Dueño |
| `orders` | número (`SD-1024`), clave contra duplicados, user_id o invitado, negocio, tipo de precio, estado, copia de contacto y dirección, zona, almacén, repartidor, subtotal, descuento, envío, ITBIS, total, necesita traslado, vencimiento de pago, RNC, razón social y tipo de comprobante solicitado | Dueño, Interno, repartidor asignado |
| `order_items` | pedido, variante, **copia fija** de nombre, SKU, precio, regla aplicada, tasa y monto de ITBIS, cantidad | Dueño, Interno |
| `order_item_costs` | artículo, copia fija del costo | Admin |
| `order_status_history` | pedido, estado anterior y nuevo, usuario, nota, fecha | Dueño, Interno |
| `shipments` | pedido, empresa, guía, enlace, recibido por, foto privada, motivo de fallo, campos de GPS futuros | Dueño, Interno |
| `shipment_costs` | envío, lo que pago yo | Admin |
| `returns` | pedido, artículo, cantidad, motivo, estado, aprobado para existencia por | Dueño, Interno |

El invitado no tiene cuenta. Ve su pedido con un enlace secreto o con el rastreo público limitado. El carrito del visitante vive en su navegador.

### Pagos, promoción y sistema

| Tabla | Campos principales | Quién lee |
|---|---|---|
| `payment_methods` | código, nombre, instrucciones, monto máximo, activo, configurado | Público si está activo |
| `payments` | pedido, método, monto, estado, referencia, aprobado por | Dueño, Admin |
| `payment_fees` | pago, comisión | Admin |
| `payment_proofs` | pago, archivo privado, estado, motivo de rechazo | Dueño, Admin |
| `coupons` | código, tipo, valor, mínimo, límites, vigencia, activo | Admin (el servidor los valida) |
| `coupon_redemptions` | cupón, pedido, usuario o teléfono | Admin |
| `banners` | título, texto, botón, enlace, imagen, color, orden, vigencia, activo | Público |
| `store_settings` | clave, valor, es público, es ejemplo | Público si está marcado, Admin |
| `help_pages` | slug, título, contenido, es borrador | Público |
| `fiscal_documents` | pedido, tipo solicitado, proveedor, estado (`no_emitido` por ahora) | Admin |
| `notifications` | pedido, canal, plantilla, estado | Admin |
| `audit_log` | usuario, acción, tabla, fila, antes, después, fecha | Admin (nadie edita ni borra) |
| `rate_limits` | acción, identificador cifrado, intentos, ventana | Nadie (solo servidor) |

**Archivos:** `productos` y `banners` son públicos. `comprobantes` y `entregas` son privados, con enlaces temporales.

## 3. Reglas clave

### Precio

1. Precio vigente al detalle = oferta activa, o precio al detalle si no hay oferta.
2. Para un negocio aprobado: precio especial; si no hay, la escala que corresponda a la cantidad; si no, el vigente.
3. Resultado final = el menor entre ese precio y el vigente al detalle.

Ejemplo con detalle a RD$ 200 y escalas 6-23, 24-99 y 100+: con 5 unidades paga detalle; con 6 y 23, la primera; con 24 y 99, la segunda; con 100, la tercera.

### Creación del pedido, en una sola transacción

1. Revisa el límite de intentos y la clave contra duplicados.
2. Bloquea las filas de existencia, siempre en el mismo orden.
3. Recalcula precios, cupón, zona, envío, ITBIS y total.
4. Elige el almacén preferido de la zona si tiene todo; si no, el otro; si ninguno, el principal.
5. Reserva, guarda las copias fijas y crea el pedido.

Si ningún almacén tiene todo pero **entre los dos sí alcanza**, reserva cada pieza donde está, marca "necesita traslado" y no deja despachar hasta completarlo. Si ni entre los dos alcanza, el pedido no se crea y se indica qué artículo falta.

### Estados

| Desde | Puede pasar a |
|---|---|
| Pago pendiente | Confirmado (transferencia aprobada), Cancelado |
| Recibido (pago al recibir) | Confirmado, Cancelado |
| Confirmado | Preparando, Cancelado |
| Preparando | Despachado, Cancelado |
| Despachado | En camino, Devuelto |
| En camino | Entregado, Intento fallido |
| Intento fallido | En camino, Devuelto |
| Entregado | Devuelto |
| Cancelado, Devuelto | Final |

- La existencia se descuenta en **Despachado**. Desde ahí no se cancela: se devuelve, y entra a existencia solo cuando tú confirmes que está bueno.
- A las 24 horas se cancela la transferencia **sin comprobante**. Si el cliente ya lo subió y falta tu revisión, no se cancela solo.

## 4. Pantallas

### Tienda

1. Inicio
2. Categorías
3. Listado de categoría, ofertas y combos
4. Búsqueda
5. Producto
6. Carrito (página en celular, panel lateral en computadora)
7. Pago: datos, dirección, envío, método y resumen
8. Pedido confirmado y subida de comprobante
9. Mis pedidos
10. Detalle y seguimiento del pedido
11. Rastreo público
12. Cuenta y perfil
13. Direcciones
14. Favoritos
15. Solicitud de cuenta de negocio y su estado
16. Entrar, crear cuenta y recuperar contraseña
17. Ayuda: envíos, garantía, devoluciones, términos y privacidad (BORRADOR)
18. Sin conexión, no encontrado y error

### Panel (`/admin`)

19. Resumen
20. Pedidos
21. Detalle del pedido
22. Hoja de despacho y etiqueta para imprimir
23. Pagos por revisar
24. Productos
25. Editor de producto: variantes, fotos, costos, escalas y combos
26. Importar CSV
27. Inventario
28. Entradas, ajustes, traslados e historial
29. Devoluciones
30. Clientes
31. Negocios: aprobación y precios especiales
32. Zonas y tarifas
33. Banners
34. Cupones
35. Métodos de pago
36. Reportes
37. Equipo y roles
38. Configuración y textos de ayuda
39. Registro de cambios

### Repartidor (`/reparto`)

40. Entregas de hoy
41. Detalle de entrega: llamar, WhatsApp, Maps, cobrar, entregar o intento fallido

### Qué se construye en la Fase 1

La base completa de datos con RLS, la marca y los componentes, las pantallas 12 y 15-18, y la estructura vacía del panel protegida por rol. Las demás llegan en su fase.

## 5. Decisiones

Si solo confirmas, uso la columna "Propuesta".

| # | Pregunta | Propuesta |
|---|---|---|
| 1 | ¿Dónde va el proyecto? Esta carpeta tiene logos y PDF de otros clientes. | Subcarpeta `surtidom-app`, para no publicarlos por accidente |
| 2 | ¿Base de datos para desarrollar? | Supabase local con Docker Desktop; la nube al publicar |
| 3 | ¿Cómo entran los clientes? | Correo y contraseña. El código por SMS necesita un proveedor de pago; se puede agregar después |
| 4 | ¿Las variantes del mismo producto suman para la escala? (3 negros + 3 blancos = 6) | Sí, suman |
| 5 | ¿Qué pasa si un negocio no llega al pedido mínimo al por mayor? | Compra, pero todo al detalle, con aviso de cuánto falta |
| 6 | ¿Los cupones aplican sobre precios al por mayor? | No |
| 7 | ¿El encargado de almacén ve costos y ganancias? | No, solo el administrador |
| 8 | ¿El precio de envío lleva ITBIS? | Configurable, sin desglose hasta que tu contador lo confirme |

## 6. Pendientes de verificar

- **Municipios:** las fuentes consultadas no coinciden en la cantidad (155, 156 o 158). La carga se hará desde una publicación de la ONE y quedará citada en el README. No se escribirá de memoria.
- **Logo:** no hay archivos de Surtidom en esta carpeta. Se usará el símbolo SVG de tu documento hasta que copies los tuyos.
