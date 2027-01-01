# surtidom

Tienda en línea al detalle y al por mayor para República Dominicana.
Next.js 16, TypeScript, Tailwind CSS y Supabase.

**Estado: las 5 fases están terminadas.** Falta publicarla con tus cuentas y tus datos: sigue [docs/publicar.md](docs/publicar.md). El diseño completo está en [docs/fase-1-diseno.md](docs/fase-1-diseno.md).

## Empezar en Windows

Necesitas Node.js 22 y Docker Desktop encendido. Corre cada comando en PowerShell, dentro de esta carpeta.

```powershell
npm install
```
```powershell
npm run db:iniciar
```
```powershell
npm run env:local
```
```powershell
npm run ejemplos:cargar
```
```powershell
npm run dev
```

Si ya tenías una fase anterior instalada, aplica los cambios de la base sin perder datos con `npx supabase migration up`.

- Tienda: http://localhost:3000
- Correos de prueba: http://localhost:45324 (en local ningún correo sale a internet)

La primera vez, `db:iniciar` descarga varios GB. Surtidom usa los puertos 45320 a 45329 para no chocar con otros proyectos de Supabase.

### Crear tu administrador

1. Regístrate en http://localhost:3000/crear-cuenta
2. Corre este comando con tu correo:

```powershell
npm run admin:crear -- correo@ejemplo.com
```

Para el resto del equipo usa Panel, Equipo y roles (cada persona crea antes su cuenta en la tienda). El panel está en `/admin` y la vista de repartidor en `/reparto`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Abre la app en modo desarrollo |
| `npm run build` | Compila para producción (Supabase debe estar encendido) |
| `npm test` | Pruebas unitarias |
| `npm run test:seguridad` | Pruebas de RLS contra Supabase local |
| `npm run test:e2e` | Flujos completos en Edge a 360 px (necesita los ejemplos cargados y `npm run build`) |
| `npm run medir` | Mide la velocidad en un celular con 4G lento (después de `npm run build`) |
| `npm run publicar:revisar` | Dice qué falta antes de vender (usa `.env.produccion`) |
| `npm run iconos` | Rehace los iconos de la app si cambias `public/brand/surtidom-simbolo.svg` |
| `npm run lint` / `npm run tipos` | Revisión de código y de tipos |
| `npm run ejemplos:cargar` | Carga 12 productos, 5 zonas y un banner de EJEMPLO (si ya existen, los reemplaza) |
| `npm run ejemplos:borrar` | Borra todo lo marcado EJEMPLO del catálogo, zonas y banners |
| `npm run db:detener` | Apaga Supabase y conserva los datos |
| `npm run db:reiniciar` | **Borra todos los datos locales** y aplica las migraciones desde cero |
| `npm run db:tipos` | Regenera los tipos después de cambiar la base |

## Problema conocido: "exec format error" en PostgREST

Si `db:iniciar` falla con ese mensaje, la copia local de la imagen `postgrest:v16.8` está dañada. En la PC de desarrollo original se resolvió usando la v16.5 mediante `supabase/.temp/rest-version`. Ese archivo es local y no se sube a Git.

## Seguridad

- La política de contenido (`next.config.ts`) impide cargar código de otros sitios o enviarles datos. Permite los scripts en línea de Next, porque las páginas precalculadas no admiten una clave por visita. Si agregas un servicio externo, como Azul, CardNET o analítica, autorízalo ahí.

- Todas las tablas tienen RLS y permisos explícitos. Una tabla nueva no se expone hasta que una migración lo permita.
- Costos, escalas y precios especiales viven en tablas separadas de los productos.
- El navegador no puede escribir pedidos, pagos ni inventario.
- `SUPABASE_SECRET_KEY` salta RLS: solo se usa en el servidor (`clienteSecreto`) y nunca lleva el prefijo `NEXT_PUBLIC_`.
- Los roles se asignan solo en `staff_members`. Los datos del registro no los conceden.
- El registro de cambios (`audit_log`) no se puede editar ni borrar.

## Precios

Orden: precio especial del negocio, escala al por mayor, oferta, detalle. Nunca se cobra más que el precio al detalle vigente.

- `private.price_lines` y `quote_cart` (SQL) deciden lo que se cobra. El navegador solo envía variantes y cantidades.
- `src/lib/precios.ts` repite la regla para mostrar el precio al cambiar la cantidad. Una prueba compara ambos: si cambias uno, cambia el otro.
- Las variantes de un producto suman para la escala. Los productos por caja solo reciben precio al por mayor en cajas completas.
- Si un negocio no llega al pedido mínimo al por mayor, todo el pedido va al detalle.
- El catálogo guardado en caché solo lleva precios al detalle y se renueva cada minuto aproximadamente.

## Compra

- **Carrito:** el del visitante vive en una cookie de su navegador; el de una cuenta, en la base. Al entrar se unen. Nunca guarda precios.
- **Pedido:** `create_order` (SQL) hace todo en una transacción: bloquea la existencia, recalcula, reserva y guarda la copia fija. Si algo falla, no queda nada a medias.
- **Total visto:** el navegador manda el total que vio el cliente solo para compararlo. Si no coincide, se le avisa y no se crea el pedido.
- **Almacén:** el preferido de la zona si tiene todo; si no, otro que lo tenga; si ninguno, el principal con un traslado pendiente.
- **Existencia:** sigue al estado del pedido (`stock_follows_status`). Cancelar libera lo reservado; despachar lo descuenta.
- **Transferencias:** una tarea de la base (`pg_cron`) revisa cada 5 minutos y cancela las vencidas sin comprobante. Las que están en revisión no se cancelan solas.
- **Envío gratis:** cubre la tarifa de la zona. El recargo por peso se cobra aparte.
- **Comprobantes:** van directo al almacenamiento privado, con un permiso de un solo archivo. Se ven con enlaces de 5 minutos.
- **Invitados:** abren su pedido con un enlace secreto. En la base solo queda su huella (hash). Si cambias `RATE_LIMIT_SALT`, los enlaces ya entregados siguen funcionando.
- **Tarjeta y e-CF:** `src/lib/pagos.ts` y `src/lib/fiscal.ts` son las interfaces para Azul o CardNET y Alanube. Hoy no cobran ni emiten nada.

## Operación

- **Tus datos:** Panel, Configuración. Hasta que guardes tu WhatsApp y tus cuentas reales, la tienda oculta el botón de WhatsApp y pide no transferir. En productos, zonas y banners, quita la marca EJEMPLO al poner datos reales: `ejemplos:borrar` elimina todo lo que la conserve.
- **Estados:** solo avanzan en orden y los cambia `set_order_status` y las demás funciones de `20261227000100_operacion.sql`, con la sesión de quien actúa. Cada función comprueba el rol y el registro guarda quién fue.
- **Ganancia:** total sin ITBIS, menos costo de los artículos al momento de vender, menos lo que pagas tú por el envío (se anota en el pedido). Un pedido cuenta desde que se confirma.
- **Encargado de almacén:** prepara y despacha pedidos y mueve existencia. No ve costos, ganancia ni comprobantes. Si le asignas un almacén, solo mueve existencia ahí.
- **Inventario:** elige el almacén y escribe cuántas hay de cada artículo, incluidas las apartadas; el sistema calcula la diferencia. «Llegó mercancía» suma lo recibido. Todo se guarda de una vez, y si la existencia cambió mientras contabas, ese artículo se vuelve a contar.
- **Repartidor:** `/reparto`. Solo ve sus entregas. Para entregar necesita foto y nombre de quien recibe; al marcar entregado, el cobro queda registrado.
- **Rechazos:** si el cliente rechaza una entrega, deja de poder pagar al recibir hasta que lo permitas en Clientes o en el pedido.
- **Devoluciones:** una pieza vuelve a existencia solo cuando se marca como buena.
- **Rastreo:** `/rastreo` pide el número y los últimos 4 dígitos del teléfono. Muestra estados, fechas y guía, nunca datos personales. Tras 10 fallos en un pedido se bloquea por 24 horas.
- **Tiempo real:** la base envía un aviso vacío por cada cambio y la página pide de nuevo sus datos al servidor. Por el canal no viaja información.
- **Avisos:** los botones abren WhatsApp con el mensaje escrito; tú lo envías. Para enviarlos solos, implementa `CanalAviso` en `src/lib/avisos.ts`.

### Importar productos por CSV

La plantilla está en Panel, Productos, Importar CSV. Cada fila es una variante; repite el nombre del producto para agruparlas. Acepta coma o punto y coma, y archivos guardados con Excel. Primero revisa todo y dice la línea de cada error; no guarda nada hasta que confirmes. Las columnas `existencia_<almacén>` solo se usan con variantes nuevas.

## Reportes

- Cuentan los pedidos confirmados, por la fecha en que se hicieron. Cancelados y devueltos no entran; lo que gastaste en envíos de devueltos se muestra aparte.
- **Ganancia:** venta sin ITBIS, menos costo al momento de vender, envío que pagas tú y comisiones. `private.order_accounts` es la única cuenta: la usan el resumen y los reportes.
- El envío y la comisión se anotan en cada pedido. Si faltan, la ganancia sale más alta que la real.
- Una devolución parcial se ve como unidades devueltas, pero no baja la venta: el sistema no registra cuánto dinero devolviste.
- **Tasa de rechazo:** pedidos que el cliente rechazó, entre los despachados.

## App instalable

- `public/sw.js` solo muestra `sin-conexion.html` cuando no hay internet. No guarda precios, pedidos ni datos de cuentas en el teléfono, así que sin internet no se puede comprar ni ver el catálogo.
- La invitación a instalar aparece en Cuenta. En iPhone explica cómo hacerlo desde Safari.

## Velocidad

Medido el 24 de diciembre de 2026 en local, con 4G lento y procesador 4 veces más lento: LCP entre 0.95 y 1.40 s (meta: 2.5 s) y CLS 0. Repítelo con la tienda publicada y tus fotos.

## Funciones nuevas en la base

Ninguna función queda abierta al navegador por defecto. Si creas una, otórgale permiso en su migración y agrégala a la lista de `tests/seguridad/rls.test.ts`.

## Provincias y municipios

Fuente: Oficina Nacional de Estadística (ONE), distribuida por OCHA en [HDX, COD-AB](https://data.humdata.org/dataset/cod-ab-dom), licencia CC BY-IGO. Consultada el 24 de diciembre de 2026.

Los sectores de cada municipio (`public/sectores/`) salen de la [División Territorial 2021 de la ONE](https://indotel.gob.do/wp-content/uploads/2022/09/division-territorial-2021.pdf): secciones, barrios, parajes y sub-barrios. Consultada el 26 de diciembre de 2026. San Víctor, Matanzas y Baitoa, municipios nuevos, van con Moca, Baní y Santiago. Si un sector falta, el cliente lo escribe.

## Mapa de las direcciones

El pin es obligatorio en toda dirección de entrega. El mapa es de [OpenFreeMap](https://openfreemap.org) y el buscador de [Photon](https://photon.komoot.io), los dos con datos de OpenStreetMap, gratis y sin clave. Ninguno garantiza el servicio: si el mapa no carga entra el de imágenes de OpenStreetMap, y sin buscador el pin se pone a mano. Casi ninguna casa del país tiene número en esos datos, así que el número lo pone el cliente. El navegador del cliente les envía lo que busca y el punto que marca, nunca su nombre, teléfono ni cédula.

## Envíos con Juyendo

En Configuración, Juyendo se activa cobrar el envío con su tarifa. El servidor arma un paquete estimado con el peso y las medidas de lo comprado, pide el precio y lo cobra con la compra. El navegador nunca envía ese monto. El envío se crea en Juyendo solo cuando un administrador lo verifica y lo acepta en el pedido. La cédula de quien recibe queda en `order_recipients`, que solo lee un administrador, y en las direcciones guardadas de su dueño.

Contiene 31 provincias, el Distrito Nacional y 155 municipios, con límites publicados en 2017. **No incluye municipios creados después**, como La Victoria (Ley 15-24 de 2024, según prensa). Hay que confirmarlos con la ONE y agregarlos en una migración nueva.
