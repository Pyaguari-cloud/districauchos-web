# Districauchos · Avance del proyecto

Bitácora para retomar el trabajo en cualquier momento. **Leer primero esto**; el detalle técnico está en
`README.md` y `web/README.md`, y el encargo original en `BRIEF-districauchos-etapa1.md` (privado, solo local).

Última actualización: 2026-12-30 (cierre). POS real activa v421 = out/pos-real-429 VERIFICADA (remates + pulido del origen); celular real v=38; Gestor real v56. PRUEBAS POS @173 = pos-131 (genéricos fuera de Compras ABC), celular pruebas v=49. Candidato real out/pos-real-430 (Compras 1.1-1.3 + genéricos) SIN SUBIR, espera aprobación del cliente. Mañana: pestaña "Por consumo" (33 productos marcados por el cliente). Ver §7 Pendientes.

---

## 1. Qué es

Página web de **Districauchos VCH** (Quito, 3 locales + bodega, repuestos de caucho automotriz):

- un catálogo que se alimenta solo de las hojas de Google del cliente;
- carrito con precio por mayor;
- cotización por WhatsApp y pago en línea con PayPhone;
- "Mi garaje" para filtrar por vehículo;
- las páginas del negocio: locales, cómo comprar y nosotros.

Reemplaza la tienda WordPress/WooCommerce actual en `districauchosvch.com`.

**Stack:**
- datos y servidor: .NET 8 (API y Worker), PostgreSQL 16 y Meilisearch;
- web: Next.js 16;
- todo corre en Docker Compose.

## 2. Reglas que no se negocian

1. **Las hojas de Google del cliente solo se LEEN.** Nunca se escribe, borra ni modifica nada en ellas.
2. **Nunca se muestran** costos ni en qué local está cada repuesto. **La cantidad total sí** (decisión del cliente 2026-11-19): suma de los locales y bodega con stock **positivo** (los negativos no restan: son datos sin cuadrar); si es 0, "Bajo pedido"/"Consultar".
3. **Los secretos van solo en `.env`**, que nunca se sube a git. Son tokens (PayPhone, Meilisearch, admin), contraseñas y la cuenta de Google en `secrets/`.
4. **Estos archivos no se suben a git:**
   - `BRIEF-*.md`, con los IDs de las hojas;
   - `out/`, con los archivos del cliente: el Excel con costos, el PDF y las capturas;
   - `samples/` y `media/`.
5. **El repositorio de GitHub tiene que ser PRIVADO.**
6. **Del Excel "costos y precios sugeridos" solo se leen** `ID Producto` y `precio x mayor sugerido`. La columna de costo nunca se lee.
7. **Nadie pega tokens ni contraseñas en el chat.** Se ponen directamente en `.env`.

## 3. Estado por etapas

| Etapa | Estado | Qué incluye |
|---|---|---|
| Semana 1: datos | ✅ | Lectura de las 5 pestañas, limpieza, OEM, stock total (locales + bodega), vehículos, reporte para el cliente |
| Semana 2: buscador y web | ✅ | Meilisearch, API pública, web Next.js, fichas, SEO, redirecciones de las URLs viejas de WordPress |
| Mejoras 2 y 5 | ✅ | Categorías automáticas (`data/categories.json`) y títulos legibles |
| Semana 3: vehículo, carrito y cotización | ✅ | Mi garaje (hasta 5 vehículos), carrito, cotización por WhatsApp calculada en el servidor |
| Página del negocio | ✅ | Inicio, /locales, /como-comprar (FAQ), /nosotros, pie de página, datos estructurados para Google |
| Importación directa VCH | ✅ | Productos VCH primero en el buscador, sección en el inicio, filtro `/buscar?importado=1` y etiqueta |
| Envíos | ✅ | Retiro, Quito gratis, provincia +$5 por cooperativa (`ENVIO_NACIONAL`) |
| Pago en línea PayPhone | ✅ **Activo y probado** (`PAYMENTS_MODE=payphone`) | Compra real de $1 hecha el 2026-11-23 (pedido #1002) |
| Semana 4: servidor y lanzamiento | ✅ **En vivo desde el 2026-11-19** | VPS ffxf, Caddy, Cloudflare (proxy + Full strict), Brevo y PayPhone activo y probado con una compra real |

Pruebas: 139 en `tests/` (`dotnet test`). Lint de la web: `cd web && npx tsc --noEmit && npx eslint .`

## 4. Decisiones del cliente (confirmadas)

**Precio por mayor**
- Solo para productos **Importadora VCH**.
- Se aplica cuando la suma de productos VCH **a precio por mayor** llega a **$200 o más**.
- El resto se cobra a precio público.
- Precio por mayor: el del Excel de sugeridos si está; si no, el 40% de descuento (`MAYOR_DESCUENTO`).

**Precios e impuestos**
- Los precios de la hoja **ya incluyen IVA**.

**Cotizaciones y avisos**
- Todas las cotizaciones y avisos de venta van al **WhatsApp de Cusubamba**: +593 98 559 5439.
- Aviso de cada venta pagada por **correo a districauchosich@hotmail.com** (confirmado). Hoy por WhatsApp les llega solo "tenemos un nuevo pedido confirmado" con los datos del cliente y lo pedido; el correo nuestro trae eso y más.

**Envíos**
- Quito gratis.
- Provincia +$5 por cooperativa.
- Internacional: se consulta.

**Pagos**
- **PayPhone directo en la página**: el comprador paga como invitado, sin cuenta.
- También **transferencia** al Banco Pichincha (los datos están en `web/src/content/negocio.ts`).

**Sin stock**
- Se puede pagar como **"Bajo pedido, llega en ~4 días"**, y el comprador lo acepta antes de pagar (`BACKORDER_DAYS=4`). **Confirmado por el cliente (2026-11-18).**
- Los importados VCH están en bodega.

**Factura**
- **Siempre con cédula, RUC o pasaporte**, sea cual sea el monto. No hay consumidor final.
- El local factura en **su POS**, que envía la factura por WhatsApp o correo. La página no factura: solo pasa los datos.

**Horarios**
- Los tres locales: lunes a viernes 8:00–18:00 y sábado 8:00–15:00.
- Domingo 8:00–15:00 **solo Cusubamba**.

**Otros**
- "Compra y Facturación" **no va** en la página: es su POS interno.
- **Mapas:** Tabiazo (matriz, Av. Mariscal Sucre), Cusubamba y Maldonado. Los enlaces están en `negocio.ts`.
- **Historia:** +30 años, importadores directos de Corea, Japón y Tailandia, +10.000 mangueras, +8.000 bujes.

Todo el contenido del negocio está en un solo archivo: **`web/src/content/negocio.ts`**.

## 5. Cómo se paga (resumen)

1. `/carrito` → `/pagar`: el comprador llena contacto, factura y entrega.
2. La API recalcula todo y guarda el pedido en la tabla `orders`.
3. La API pide el enlace a PayPhone y el comprador paga en la página de PayPhone.
4. PayPhone lo devuelve a `/pago/respuesta`.
5. La API **confirma con PayPhone**. Hay 5 minutos para hacerlo; si no, PayPhone reversa el cobro solo.
6. Al local le llega un correo (`SMTP_*`) con todo para facturar. El comprador tiene un botón para avisar por WhatsApp.

Modos (`PAYMENTS_MODE`):
- `off`: solo WhatsApp. Es el actual.
- `payphone`: cobro real.
- `fake`: simulador, solo en localhost.

Probar con el simulador:
`SITE_URL=http://localhost:3000 PAYMENTS_MODE=fake docker compose --profile web up -d --build api web`

## 6. Dónde nos quedamos (2026-11-25)

**2026-12-29 — Corregir un producto en una factura YA TERMINADA + stock al crear/enlazar en el celular (pedido del usuario mientras hace inventario).** Parche `corrterm-2912` (CEL_CAP 17, va después de repu-2812). (1) Celular: al crear un producto o enlazarlo con "Es este", el reparto no mostraba el stock (x.inv se armaba sin stock; había que refrescar): ahora `stkDeInv` pide `stock` y lo pone en el producto abierto o en la lista. En la PC ya funcionaba (la clave del stock incluye el código del inventario). (2) Servidor `recepCorregirTerminada` (solo facturas RECIBIDA): cambia cuántas llegaron y el reparto, con cajero y motivo obligatorios y firma (`rctFirma_`: llegó|devuelta|estado|reparto ordenado; la PC y el celular la calculan igual). Stock: si ya estaba cargado, solo la diferencia (`recepCorregirCargada_`); si no (no llegó / en espera) se carga con `recepCargarEnEspera_`. Si cambia lo que falta, anula el crédito por faltante de la factura y hace otro con lo que falta ahora (`recepAnularCreditoPor_` deja el motivo). La devolución NO se cambia aquí. La factura pasa a RECIBIDA OK / CON NOVEDADES según quedó. Registro en hoja nueva `BD_Correcciones_Recepcion` (BD) + nota en la línea. PC: botón "Corregir este producto" en la tarjeta del producto revisado (factura terminada) → formulario de Editar con motivo y "Guardar corrección". Celular: en una factura terminada (se abre con "¿En qué factura vino?") tocar el producto abre "Corregir (factura terminada)" (sin devolución, con motivo). `test-corrterm-2912.js` (46) + todas bien (test-repu acepta CEL_CAP >= 16). PRUEBAS **@163 = `pos-pruebas-scripts/pos-123`**, pantalla de pruebas v=44 (respaldo VPS `~/respaldos-bodega/pruebas-v43-2912`). En vivo PRUEBAS: cap 17 y en factura no terminada rechaza. **PUBLICADO 29/12** ("ya lo probaron, publica"): HEAD real antes = v413 sin cambios del cliente (respaldo `respaldos-pos-real/head-2912`); push de `out/pos-real-422` (= pos-real-421 + corrterm-2912; 9 suites bien sobre el candidato) → `verif-422` igual en los 4 archivos. Pantalla real /bodega/ v=34 (`out/pos-real-422-bodega`; respaldo VPS `~/respaldos-bodega/v33-2912`); lo nuevo se activa con CEL_CAP 17. **v414 VERIFICADA 29/12**: activa @414; `respaldos-pos-real/v414` (pull --versionNumber 414) = pos-real-422 en los 4 archivos; en vivo real: cap 17, corregir en factura no terminada rechaza. Vigilar la primera fila de `BD_Correcciones_Recepcion`.

**2026-12-31 — Compras ABC: pestaña "Por consumo" y stock negativo como 0 (parche `compras-3112`), PRUEBAS @176 = `pos-132` (= pos-131 + compras).** Excel actualizado por el cliente: **36 Sí / 26 No** (cambios: 1233, 1300, 15702, 11900, 80209 a Sí; 7862102032678 a No); cobertura 2 meses. (1) **Por consumo**: esos 36 salen de A/B/C y van en su pestaña: ventas promedio de 90 días en los 3 locales x meses, menos lo que debería quedar del último pedido. Hallazgo: ninguno de los 36 tiene llegadas PROVEEDOR registradas, por eso se descuenta lo PEDIDO desde esa pestaña (queda en "Gestionar pedidos con proveedores" como `POR CONSUMO (MRP)`) y, si algún día llega por factura con ese código, no se suma dos veces. Los pedidos viejos del asistente no cuentan (el 26/09 se mandaron inflados por el negativo). Tarda unos 15 s al abrir la pestaña. (2) **Stock negativo**: se calcula como 0 y la fila dice "Falta contar" (medido en el real, solo lectura: 1353 productos normales en negativo, 9487 unidades de más; el código 1 pasa de 335 a unos 40). `test-compras-3112.js` (40) + 33 suites bien; cifras en vivo iguales al cálculo aparte con datos reales. NO probado en vivo: enviar un pedido desde la pestaña (solo simulado). **SUBIDO AL HEAD REAL 31/12 ("publica") = `out/pos-real-431`** (= pos-real-430 + compras-3112; 34 suites bien; HEAD antes = pos-real-429 exacto, respaldo `respaldos-pos-real/head-3112`; `verif-431` igual). Falta que el cliente cree la v422 y verificarla. Pruebas en paralelo: `correr-paralelo.sh <carpeta>` (unos 50 s).

**2026-12-30 (12) — Productos "por consumo" (difíciles de contar): propuesta.** Idea aprobada por el usuario para consultar: pestaña "Por consumo" en Compras ABC que no usa el stock sino ventas (caja) + lo que llegó en la última factura (stock estimado desde la última compra), y opcional botón "Se acabó una funda" (dos fundas) en el celular. Lista propuesta (solo lectura; ventas 30/09-29/12 de Historico principal + caja Maldonado; sin stock ni costo): `out/cliente/por-consumo-propuesta.xlsx`, 62 productos en 3 grupos: 1) 13 genéricos con ventas (51 vinchas, 3 y 3A abrazaderas, 36 orings, 7A mangueras…: ahí están casi todos los difíciles de contar); 2) 10 piezas sueltas (31 amarras, regatones, topes, tapones); 3) 39 con stock descuadrado (11 por metro = por consumo; el resto, contar una vez). **Respondido 30/12:** 33 Sí (grupos 1 y 2 completos + 10 del grupo 3), 29 No (contar una vez); lista en `out/cliente/por-consumo-respuesta.json`. En los códigos 1 y 7 comentaron "codigo por mayor" (preguntar). Faltan meses de cobertura y si quieren el botón de la funda.

**2026-12-30 (11) — Genéricos, servicios y unidos fuera de Compras ABC (`genabc-3012`), PRUEBAS @173 = `pos-131` (= pos-130 + genabc).** Consolidado guarda UNA fila por código (la primera de InventarioTabiazo): el 2.º producto de un código repetido (p. ej. el buje Delta del 23) nunca sale en Compras ABC, así que sacar por código solo quita la fila genérica. Fuera: genéricos de caja (bloque de filas 7-59 de Codigos Existentes: 2, 3, 3A, 4, 50, 50G, 6A, 7A, 8-10, 11A-18A, 19-23, 28A, 29, 30, 31A, 34-49, "-", 51-54), no mercadería (55 SEGURO DE TRANSPORTE, ENVIO = LOGISTICA, nulo) y UNIDO-* / "NO USAR". También fuera de la A/B/C del mes (los totales de las pestañas cuentan lo que se ve). Aviso "No se muestran N … ver cuáles" con código, descripción y porqué (sin stock). Quedaron DENTRO por dudosos: 25112M, 7404, 26 CAUCHO DE PUERTA RUDON, 27 GDH-226 MANGUERA DEPURADOR, 32 CABLE FIAT (preguntar). Hallazgo: 27 filas con código "nulo" (productos reales sin código, solo ve la 1.ª). Pruebas `test-genabc-3012.js` 11 OK; 33 suites OK; visto en el navegador (51 fuera en la copia). **Candidato real `out/pos-real-430` = pos-real-429 (v421) + abc-1812 + entrega-1812 + valor-1812 + genabc-3012**, 18 suites OK sobre él, SIN SUBIR. Pendiente de decidir: stock negativo de productos reales (amarras, regatones…) infla "A pedir".

**2026-12-30 (10) — Grupo B (código propio) hecho por el usuario en el real, revisado (solo lectura, código y descripción).** 19→P35 (fila 511), 20→P36 (512), 21→P39 (513), 34→066234460 (1707, con el 0 adelante), 43→551225002 (1328), 55→8944336720 (1457): iguales en el principal y en Maldonado, descripción intacta, cada código nuevo una sola vez, los genéricos siguen en su otra fila (1 vez), ningún otro código cambió (9684 filas en ambos). Faltan: reetiquetar esos 6 en los locales; 53 y 61 (confirmar); grupo C (especificaciones).

**2026-12-30 (9) — Pulido del origen PUBLICADO.** El cliente ya había creado la v420 = `pos-real-428` (verificada por md5, `respaldos-pos-real/v420`). Subido a HEAD `out/pos-real-429` (= v420 + remate2-3012), verificado (`verif-429`); v421 creada por el cliente = pos-real-429, VERIFICADA 30/12 (`respaldos-pos-real/v421`). Celular real v=38 (app.js md5 5fe48331, igual al de pruebas), respaldo `~/respaldos-bodega/v37-3012`; `bodega/` del repo actualizado.

**2026-12-30 (8) — Pulido del origen en el ingreso sin factura (`remate2-3012`), PRUEBAS @172 = `pos-130` (= pos-129 + remate2), celular pruebas v=49.** El usuario vio campos raros al cambiar VCH / Remate / Otro. Causas: el nombre de VCH llegaba tarde del servidor y pisaba lo elegido; cada botón redibujaba todo (parpadeo, cursor saltaba; con VCH dos veces); "Otro" borraba lo escrito; al abrir salía VCH sin botón marcado; en el celular los 3 botones iban en una fila de 2; el borde naranja de precio obligatorio no se quitaba; el borrador recordaba el origen aunque la lista estuviera vacía. Ahora: hay que elegir de dónde viene (si no, no deja crear); VCH y Remate dejan el proveedor fijo en gris; "Otro" se escribe y se recuerda; tocar un botón solo cambia esa parte; el nombre de VCH solo se usa si VCH está elegido; si borran el precio vuelve a costo + 40 %; con la lista vacía cada ingreso empieza sin nada elegido. Pruebas: `test-remate2-3012.js` 26 OK; 32 suites OK; revisado en el navegador. Candidatos real: `out/pos-real-429` (= pos-real-428 + remate2) y `out/pos-real-429-bodega` (celular v=38), probados, SIN SUBIR.

**2026-12-30 (7) — Remates PUBLICADO (salvo la versión del POS).** POS: HEAD real = `out/pos-real-428` (= v419 + remate-3012; HEAD antes = v419 exacto, `verif-428` = candidato); falta que el cliente cree la v420 y verificarla. Celular real `/bodega/` **v=37** (= v36 + remate-3012/celular.js, `out/pos-real-428-bodega`; respaldo `~/respaldos-bodega/v36-3012`; `bodega/` del repo al día); lo nuevo solo aparece cuando el POS responda CEL_CAP 20 (v420). Gestor real **v56** = `out/gestor-real-58` (= v55 + remate-3012-gestor.js), publicado con -u districauchos7 y verificado con pull de la versión; volver atrás: deploy -V 55. Hasta que exista la v420, el Gestor ya suma los ingresos con costo en el cupo y el recuadro de la caja todavía no.

**2026-12-30 (6) — Ingreso sin factura para remates y otros, EN PRUEBAS: POS @170 = `pos-129` (= pos-128 + `remate-3012`), celular pruebas v=47, Gestor pruebas @73 = `out/gestor-pruebas-67` (= 66 + `remate-3012-gestor.js`).** Pedido del cliente (mercadería de remate sin factura). Decisiones del cliente: lo que tenga costo cuenta en el cupo; precio sugerido = costo + 40 %; si se pone otro precio a un producto que ya existe, cambia para todos los locales. Hecho: botones de origen (Importadora VCH / Remate-subasta / Otro) + proveedor + nota; por producto costo (opcional) y precio de venta (obligatorio si es nuevo; el nuevo sigue al costo + 40 % mientras no se escriba a mano; el existente sale con su precio y avisa "cambia para todos"; se confirma con un segundo clic). Servidor: `sfPrecio_`, `sfAplicarPrecios_` (ingCambiarPrecio_ en los 2 archivos + Consolidado + Firebase, registro en BD_Cambios_Producto), `recepPrecioSugerido_` usa `precioVenta` del ingreso al crear el producto en la revisión; el buscador del celular trae el precio; las pantallas viejas (sin `precios:true`) siguen funcionando; CEL_CAP 20. Cupo: `cupoMovimientosExtra_` (igual en POS y Gestor) suma los INGRESO con costo (tipo SIN_FACTURA, mes del ingreso; los de VCH caen en el grupo VCH); el recuadro del cupo del POS y el Gestor lo muestran aparte. Pruebas: `test-remate-3012.js` 36 OK; 31 suites OK sobre pos-129. Revisado en el navegador (PRUEBAS). Candidato Gestor real `out/gestor-real-58` (= 57 + remate) armado, sin subir.

**2026-12-30 (5) — Grupo A UNIDO EN EL REAL (8 de 8), revisado en las hojas (solo lectura).** Filas 3689→12671, 4331→8984.285, 4363→48654'22010, 1408→8944088401, 1195→33415, 515→8941712741, 516→8942233660, 4166→12213: código `UNIDO-…` y descripción "NO USAR - UNIDO A …" iguales en principal y Maldonado; los genéricos (22 Tapa radiador, 39 Aditivo, 41 Abrazadera, 42 Foco, 51 Vinchas + Total factura proveedores, 56 Tapones, 57 Fusibles, 60 Borne) siguen con su código; cada destino tiene una sola fila. Diferencias de código principal vs Maldonado: 30, todas de antes (29 ceros a la izquierda + 2.81E+205). Falta en los locales: reetiquetar y contar los 8 destinos. Siguiente: grupo B (código propio).

**2026-12-30 (4) — Apariencia de Productos duplicados (`unircss-3012`), PRUEBAS @169 = `pos-128` (= pos-127 + unircss).** El estilo general de las celdas (una línea con "...") cortaba la descripción, la marca "la caja ve este" y el botón "Unir a otro". Ahora las celdas de esa ventana muestran todo, las columnas toman el ancho que necesitan y los botones van uno debajo del otro. En la pestaña nueva se esconde la explicación de "Productos parecidos". Revisado en el navegador (PRUEBAS). **SUBIDO AL HEAD REAL = `out/pos-real-427`** (= v418 + unircss, solo ventas.html; HEAD antes = v418 exacto, `verif-427` = candidato). **v419 creada por el cliente y VERIFICADA 30/12** (`respaldos-pos-real/v419`).

**2026-12-30 (3) — Unir por fila: SUBIDO AL HEAD REAL = `out/pos-real-426` (= v417 + unir-3012), **v418 creada por el cliente y VERIFICADA 30/12 (= pos-real-426, `respaldos-pos-real/v418`).** HEAD antes de subir = v417 exacto (`respaldos-pos-real/head-3012`); después, `verif-426` = pos-real-426. 14 suites OK sobre el candidato. Tienda web: `SheetLoader.IsMerged` salta filas `UNIDO-*` en el maestro y en los inventarios (prueba nueva, 234 OK); desplegado con `./deploy.sh` (commit b41840e), sync 5599 ok: 8821 fichas, 5994 disponibles. **Ojo:** la carpeta `bodega/` del repo estaba en v=32 y el servidor en v=36 (los cambios del celular se subían a mano): se copió la del servidor al repo antes de desplegar; desde ahora al subir el celular real hay que actualizar también `bodega/` del repo, o `./deploy.sh` lo regresaría.

**2026-12-30 (2) — Mismo código en varios productos: herramienta para cambiar código o unir POR FILA, PRUEBAS @167 = `out/pos-pruebas-scripts/pos-127` (= pos-126 + `unir-3012`).** Pestaña nueva "Mismo código en varios productos" dentro de Productos duplicados (PC). Lista los códigos que llevan 2+ filas en Codigos Existentes y marca cuál ve la caja (la primera). Por fila: **Código propio** (solo letras y números, comprobado contra códigos y alternos de todos, sin signos; borra el OEM si era el código viejo) o **Unir a otro** (el que se queda no puede tener código repetido; la fila vieja pasa a `UNIDO-<código>` y "NO USAR - UNIDO A …", se registra COMBINADO en BD_Combinados: la caja, Compras ABC (usa INVENTARIO_LOCAL), la recepción y el celular la esconden y su etiqueta C… busca al que se queda). Cambia la misma fila en el principal y en Maldonado (comprueba código + descripción; si Maldonado no cuadra, no toca nada). El stock NO se mueve (estaba mezclado con el genérico): pide conteo en los 3 locales. Registro y **Deshacer** en BD_Cambios_Codigo (también BD_Cambios_Producto). Al final rehace el Consolidado (`unirInventariosPorFila`) y borra cachés. Pruebas: `test-unir-3012.js` 35 OK; las 30 suites OK sobre pos-127. Falta: que el usuario lo pruebe con las 8 uniones del grupo A y los cambios del grupo B (`out/cliente/codigos-genericos-revision.md`); en el real, la tienda web debe saltar las filas `UNIDO-*`. Sin permiso de administrador (el POS no tiene ese concepto): cualquier cajero con nombre puede usarlo, igual que Combinar duplicados.

**2026-12-30 — Tienda web: stock de la columna M (segunda "Stock Actual") + negativos de los códigos genéricos.** Leído (solo lectura) en InventarioTabiazo/Cusubamba/Maldonado: I = conteo inicial a mano; J "Stock actual" = I − ventas + devoluciones de caja (Resumen_Tabiazo: Diario + Historico); M "Stock Actual" = J + W (traslados/llegadas del POS, IMPORTRANGE) + X (hoja Ingresos) + R (Maestro Bodega). El POS usa la M (col. 13) en los 3 locales; la tienda usaba la J (respuesta del 18/11). Diferencia: Tabiazo 553 / Cusubamba 544 / Maldonado 536 productos salían sin stock en la web y sí tienen. **Cliente confirmó usar la M:** `.env` del servidor `STOCK_COLUMN_OCCURRENCE=2` (respaldo `~/respaldos-env-2912-*`), worker y api recreados; sync 5591 ok, 8818 fichas, **5990 disponibles** (antes ~5540). README 12.4 y comentario de SheetLoader al día. Negativos enormes = códigos genéricos de caja (50, 51 [3 productos con el mismo código], 3, 36, 7A, 3A, 30, 18A, 8, 50G, 49…): se venden y nunca se les ingresa. El cliente aprobó dejarlos fuera de Compras ABC: ya existe la clase V (vetado, col. P del Consolidado) y la lista negra por navegador; falta confirmar la lista exacta y aplicarla junto con 1.1-1.3 rearmados sobre la v417.
**2026-12-29 (4) — Cambiar el código de la etiqueta en el recuadro del producto (pedido del usuario: imprime al revisar y subir el stock, no quiere ir a la lista de etiquetas de la factura terminada).** Parche `etqlinea-2912` (solo computadora, va después de encontrar-2912, NO depende de sinfac-2912). En el recuadro azul "Etiqueta Districauchos" de la tarjeta del producto se ve el código que va a salir (el guardado en BD_Codigo_Etiqueta, si hay) y "Cambiar código" abre ahí mismo los botones (mismos de la lista: códigos del producto, "¿Otro?"); lo elegido se guarda para el producto y lo imprime ese mismo botón. Las funciones etqCod* aceptan fila de la lista (número) o el producto abierto ('L<linea>'). `test-etqlinea-2912.js` (9) + suite completa (29 grupos) bien. PRUEBAS **@166 = `pos-pruebas-scripts/pos-126`** (= pos-125 + etqlinea). **PUBLICADO 29/12 SOLO esto** ("ya lo probé, publica en el real solo eso"): HEAD real antes = v415 sin cambios (respaldo `respaldos-pos-real/head-2912c`); push de `out/pos-real-424` (= v415/pos-real-423 + etqlinea-2912; Código.js igual, solo ventas.html; 13 suites bien) → `verif-424` igual en los 4 archivos. Celular sin cambios (/bodega/ v=35). **v416 ACTIVA Y VERIFICADA (29/12):** `pull --versionNumber 416` = pos-real-424 en los 4 archivos (respaldo `respaldos-pos-real/v416` = siguiente base). sinfac-2912 sigue solo en pruebas: para el real irá sobre pos-real-424.
**2026-12-29 (3) — Ingreso sin factura (mercadería de IMPORTADORA VCH que trae el mismo cliente, suelta y sin papel; antes la escribían a mano en la hoja).** Respuestas del usuario: sin ningún papel, solo dicen que es de VCH y que se suba y se imprima etiqueta; costo sí (opcional); por ahora solo stock (no cuentas con VCH); por ahora solo VCH. Parche `sinfac-2912` (CEL_CAP 19, va después de encontrar-2912). Botón "Ingreso sin factura" junto a "Factura en papel" (PC) y en la lista de facturas del celular ("Ingreso sin factura (VCH)"): proveedor por defecto el de BD_Proveedores que diga VCH; productos por escáner/código/descripción (código exacto entra directo, repetido suma), o nuevo con código + descripción (se crea al revisar); cantidad y costo c/u opcional (celular sugiere el de la última compra); borrador guardado en el equipo. `recepIngresoSinFactura` crea una fila en BD_Facturas_XML con **tipo `INGRESO`** (POR `SINFACTURA`, sin clave, número propio `SF-0001`…, id `XML-…-S`): el Gestor solo mira tipo FACTURA (`xmlEsFilaCorreo_`, cupo y llegadas por PAPEL/FOTO), así que no aparece por registrar, no cuenta en el cupo ni se paga (revisado en gestor-real-57). El POS acepta INGRESO en recepFactura_, la lista de facturas (PC y celular) y "¿en qué factura viene?"; luego se revisa igual que una factura (reparto, etiquetas, por encontrar, corregir terminada). Sin crédito por faltante (terminar, llegó después, por encontrar) y sin devolución. El producto elegido del inventario se respeta aunque su proveedor sea otro (`codigoInv` en el ítem). Desde el celular lo anotado queda ya contado ("Confirmar lo contado"). `test-sinfac-2912.js` (35) + suite completa bien (test-encontrar ajustado a CEL_CAP ≥ 18). PRUEBAS **@165 = `pos-pruebas-scripts/pos-125`**, pantalla de pruebas v=46 (respaldo VPS `~/respaldos-bodega/pruebas-v45-2912`). En vivo PRUEBAS (solo lectura): cap 19, proveedor IMPORTADORA VCH, ingreso vacío rechazado. **PUBLICADO 29/12** ("ya probaron lo de VCH, publica"): HEAD real antes = v416 sin cambios (respaldo `respaldos-pos-real/head-2912d`); push de `out/pos-real-425` (= v416/pos-real-424 + sinfac-2912; 14 suites bien) → `verif-425` igual en los 4 archivos. Pantalla real /bodega/ v=36 (`out/pos-real-425-bodega`, app.js = el de pruebas, md5 bdee88a1…; respaldo VPS `~/respaldos-bodega/v35-2912`); el botón del celular sale con CEL_CAP 19, o sea cuando creen la versión. **v417 ACTIVA Y VERIFICADA (29/12):** `pull --versionNumber 417` = pos-real-425 en los 4 archivos (respaldo `respaldos-pos-real/v417` = siguiente base). En vivo real (solo lectura): cap 19, proveedor IMPORTADORA VCH, ingreso vacío rechazado.
**2026-12-29 (2) — Por encontrar, "No es producto" en el celular, comentarios en el celular y código de etiqueta por producto (pedido del usuario).** Parche `encontrar-2912` (CEL_CAP 18, va después de corrterm-2912). (1) **Por encontrar**: caso de Cerón con 3 cajas (llegan 4 de 5 y la quinta está en otra caja). Columna nueva 25 `Por_Encontrar` en BD_Recepcion_Facturas (`recepRevision_` la limita a lo que falta; NO ES PRODUCTO / YA INGRESADO = 0). Esas unidades no suben al stock y NO entran al crédito por faltante (`peFaltaCredito_` en terminar, llegó después y corregir terminada). `recepPorEncontrar` (marcar/cambiar), `recepEncontrado` (cantidad + local, Tabiazo por defecto: sube llegó y reparto; stock por diferencia si ya estaba cargado, si no lo carga) y `recepNoAparecio` (pasa a faltante); en factura terminada se rehace el crédito de la factura solo si cambia (`peRehacerCredito_`). Todo deja nota en la línea; cajero obligatorio. PC: casilla en "Llegó incompleto"/"No recibido", aviso morado arriba de la factura, recuadro en la tarjeta del producto (La encontré / No apareció / Marcar), aviso antes de Terminar ("Terminar igual"), texto en la tabla y en la lista de facturas. Celular: casilla al confirmar lo contado (incompleto marcado), recuadro en el producto confirmado, aviso arriba, aviso al terminar y caja "Por encontrar" en la lista de facturas con TODAS (también terminadas, `pePendientes_`). (2) Celular: botón "No es un producto (flete, servicio…)" con "Recordar para el proveedor" y "Sí es producto" para quitar la marca (recepNoEsProducto / recepDeshacer). (3) Celular: se ve el comentario de cada producto revisado (`celEstado_` manda nota, pe y falta) y las novedades de la factura. (4) Código de la etiqueta guardado POR PRODUCTO en hoja nueva `BD_Codigo_Etiqueta` (BD; caché `etq_codmap`): celular y PC eligen con la misma lista (`recepCodigosEtq`, registrar con `recepCodigoEtqNuevo`), `recepCodEtqPoner` valida que sea del producto (elegir el normal borra); al imprimir sin código se usa el guardado (`etqCodParaImprimir_` en celImprimir_ y `etqCodPC_` en etqDesdePC); la PC además lo pone en la lista y en lo que imprime por navegador. Lo que cada celular tenía en su memoria se sube una vez (`codEtqSubir`, no pisa) y se borra del teléfono. `test-encontrar-2912.js` (62) + suite completa bien (ajustados test-ordfac-1812, test-etqpc-2612 y test-corrterm a lo nuevo). PRUEBAS **@164 = `pos-pruebas-scripts/pos-124`**, pantalla de pruebas v=45 (respaldo VPS `~/respaldos-bodega/pruebas-v44-2912b`). En vivo PRUEBAS: cap 18, lista con porEncontrar y codEtq, "encontrado" sin nada por encontrar rechaza. **PUBLICADO 29/12** ("ya lo probaron, publica"): HEAD real antes = v414 sin cambios del cliente (respaldo `respaldos-pos-real/head-2912b`); push de `out/pos-real-423` (= pos-real-422 + encontrar-2912; 12 suites bien sobre el candidato) → `verif-423` igual en los 4 archivos. Pantalla real /bodega/ v=35 (`out/pos-real-423-bodega`, app.js = el de pruebas; respaldo VPS `~/respaldos-bodega/v34-2912`); lo nuevo se activa con CEL_CAP 18 cuando creen la versión. **v415 ACTIVA Y VERIFICADA (29/12):** `pull --versionNumber 415` = pos-real-423 en los 4 archivos (respaldo `out/respaldos-pos-real/v415` = siguiente base). En vivo real (solo lectura): cap 18, lista con porEncontrar y codEtq, abrir con novedades; /bodega/ v=35 con el mismo app.js (md5 igual).

**2026-12-29 — Factura 003-100-000024218 (Tabiazo, 28/12, $10, fiado de orings):** anulada en el POS a las 17:42 (Henry, "Anulación fiado"), pero en el SRI sigue AUTORIZADA: el POS no anula en el SRI. A las 17:38 se rehízo solo lo de los orings NBR con la 24223. Comprador con RUC → anulación en SRI en línea con aceptación del comprador, o nota de crédito; lo decide el contador. Propuesta pendiente: aviso al anular una venta con factura autorizada + lista "por anular en el SRI".

**2026-12-28 (2) — Repartir por unidades sueltas un producto que viene en paquete (ej. 2 paquetes de 100 amarras: Tabiazo 100, Maldonado 50, Cusubamba 50; antes solo por paquete entero).** Parche `repu-2812` (CEL_CAP 16, va después de pedirmas-2812). El servidor lo reconoce por la suma del reparto: = paquetes → como siempre; = paquetes × unidades → en unidades (columna nueva 24 `Reparto_En_Unidades` = SI en BD_Recepcion_Facturas; si todo da paquetes enteros, se guarda en paquetes). Al stock, corregir lo ya cargado (deltas en unidades, también al cambiar de modo), llegó después, resumen de Terminar y Confirmar lo contado del celular usan `recepRepFactor_`. PC: en Distribución de inventario, botón "Repartir por unidades" / "Repartir por paquete" (total = paquetes × unidades); la tabla muestra "u.". Celular: se escribe el reparto en unidades y cuadra si suma paquetes × unidades ("Repartido completo (200 unidades sueltas)"), también en corregir/devolver. 30 pruebas + todas las demás bien (test-devolucion-1512 y test-pedirmas-2812 ajustados). EN PRUEBAS: POS @162 = `out/pos-pruebas-scripts/pos-122` (= pos-121 + repu-2812), celular /bodega/pruebas/ v=43 (respaldo VPS ~/respaldos-bodega/pruebas-v42-2812); en vivo cap 16. Candidato real `out/pos-real-421` (= v412 + pedirmas-2812 + repu-2812) y pantalla `out/pos-real-421-bodega` (v=33). **PUBLICADO 28/12 ("publica en el real"), junto con "Pedir más":** HEAD del POS real = `out/pos-real-421` (HEAD antes = v412 sin cambios de ellos, respaldo `respaldos-pos-real/head-2812`; push verificado con pull en `verif-421`), /bodega/ real v=33 (respaldo VPS ~/respaldos-bodega/v32-2812). **v413 ACTIVA Y VERIFICADA (28/12):** `pull --versionNumber 413` = pos-real-421 en los 4 archivos (respaldo `respaldos-pos-real/v413` = siguiente base); en vivo cap 16 y el número de Henry. Vigilar el primer uso: primera fila en BD_Pedir_Mas y el primer reparto con Reparto_En_Unidades = SI.

**2026-12-28 — "Pedir más" al proveedor desde la factura + aviso a Henry (pedido del cliente: a veces se pide menos de lo que se necesitaba).** Parche `pedirmas-2812` (CEL_CAP 15). (1) En la tarjeta de cada producto de la factura (computadora, también en facturas terminadas) y en el producto abierto del celular: "Pedir más al proveedor" → cuántas más + nota; el código con que vino, proveedor y factura los pone el sistema. Se guarda en `BD_Pedir_Mas` (PENDIENTE / QUITADO / PEDIDO; una fila por factura y línea). (2) Arriba de la factura (PC y celular) y en el resumen al terminar: lista de lo anotado + "Avisar a Henry por WhatsApp" (wa.me con el mensaje armado por proveedor y factura, sin emojis; queda la hora del aviso; lo anotado después vuelve a salir "falta avisar"). Número de Henry 0980251298 (`PM_WA`; se cambia con la propiedad del script `WA_PEDIDOS`). Todo va a Henry, de cualquier local. (3) En Llegadas: "Por pedir a proveedores (N)" = lista de Henry de todas las facturas por proveedor, "Mandar toda la lista por WhatsApp" y "Ya los pedí" (pasa a PEDIDO, se ven los últimos 15 días). 39 pruebas + todas las demás bien. EN PRUEBAS: POS @161 = `out/pos-pruebas-scripts/pos-121` (= pos-120 + pedirmas-2812), celular /bodega/pruebas/ v=42 (respaldo VPS ~/respaldos-bodega/pruebas-v41-2812); en vivo cap 15 y número de Henry. Candidato real `out/pos-real-420` (= v412 + pedirmas-2812) y pantalla `out/pos-real-420-bodega` (v=33) SIN subir: al real solo con "publica".

**2026-12-26 (2) — Solo etiqueta 38 × 25 y escala 92 % (el usuario probó: 38 × 25 con escala personalizada 92 sale perfecto).** (1) POS: parche `tam-2612` quita 50 × 40 y 98 × 48 (una PC con otra medida guardada vuelve a 38 × 25) y el aviso de la ventana dice "escala personalizada 92"; el servidor manda `escala: ETQ_ESCALA` (0,92) al programa con los pedidos. (2) Programa de etiquetas (`agente-etiquetas/`): `Config.Escala` (vacío = la del POS, si no 0,92) → `ScaleFactor`; probado con --pdf (achica al 92 % desde la esquina, como Chrome). Paquete para instalar `out/agente-etiquetas/Actualizar-Etiquetas-2612.zip` (exe + ACTUALIZAR.txt; la config de la PC se queda; sirve en los 3 locales). 6 pruebas + todas bien. PRUEBAS @160 = `pos-120`. PUBLICADO 26/12: HEAD del POS real = `out/pos-real-419` (= v411 + tam-2612; HEAD antes = v411 sin cambios de ellos, respaldo `head-2612b`; push verificado con pull en `verif-419`). **v412 ACTIVA Y VERIFICADA (26/12):** pull 412 = pos-real-419 (respaldo `respaldos-pos-real/v412` = siguiente base); en vivo el servidor manda escala 0.92 al programa. 27/12: el usuario instaló el programa nuevo en Tabiazo y "todo funcionó". Falta solo ver el primer pedido "(computadora)" en la cola.

**2026-12-26 — Etiquetas de la computadora como las del celular.** Causa: el diseño 38 × 25 es el mismo (el programa usa una copia exacta de `rcEtq3825Html`; comparado 26/12, sin cambios), pero lo del celular lo imprime el programa de Tabiazo (BD_Cola_Etiquetas: 111 pedidos impresos por "Impresora Tabiazo", 1 Maldonado) a tamaño exacto, y desde una factura la PC abre la ventana de impresión del navegador (escala y márgenes). Parche `etqpc-2612`: en 38 × 25 y con el programa del local prendido (`etq_agente_<LOCAL>`), `rcImprimirLista` manda las etiquetas a la misma cola (`etqDesdePC`, agrupadas por producto, "Nombre (computadora)"); si no, ventana del navegador como antes (también lo del celular que se imprime en la PC). 12 pruebas + todas bien. PRUEBAS @159 = `pos-pruebas-scripts/pos-119` (en PRUEBAS NO se ve: el programa escucha el POS real). PUBLICADO 26/12 ("publica en el real las etiquetas"): HEAD del POS real = `out/pos-real-418` (= v410 + etqpc-2612; HEAD antes = v410 sin cambios de ellos, respaldo `respaldos-pos-real/head-2612`; push verificado con pull en `verif-418`). **v411 ACTIVA Y VERIFICADA (26/12):** pull 411 = pos-real-418 en los 4 archivos (respaldo `respaldos-pos-real/v411` = siguiente base); el programa de Tabiazo sigue imprimiendo (11:30). Falta ver en BD_Cola_Etiquetas el primer pedido "(computadora)" impreso por "Impresora Tabiazo". Aparte, sin publicar ni subir a pruebas: `etq-2612.js` (imprimir la etiqueta de un producto ya revisado siempre que esté en el inventario, también en facturas terminadas); el usuario aún no decide.

**2026-12-24 — PROBADO por el cliente y PUBLICADO ("publica en el real"): HEAD del POS real = `out/pos-real-417` (HEAD antes = v409 sin cambios de ellos, respaldo `out/respaldos-pos-real/head-2412`; push verificado con pull en `verif-417`), /bodega/ v=32 (respaldo VPS ~/respaldos-bodega/v31-2412). **v410 ACTIVA Y VERIFICADA (24/12):** `pull --versionNumber 410` = pos-real-417 en los 4 archivos (respaldo `out/respaldos-pos-real/v410` = siguiente base); en vivo cap 14, Poner en 0 rechaza Bodega, 27722 → factura 9456. — 2 pedidos: (1) PC: "¿En qué factura viene este producto?" arriba de la lista de facturas en Llegadas (escanear o escribir código/descripción; misma búsqueda del celular, últimos 4 meses; si es una sola factura sin terminar la abre y abre la tarjeta del producto). (2) Celular: botón "Poner en 0" junto a un local en negativo (Tabiazo/Cusubamba/Maldonado; Bodega no) en el producto abierto de la factura, las coincidencias y "Buscar un producto"; pide confirmar, hace el mismo ajuste AJN0 de la PC (nota "desde el celular · por <nombre>"), deja el conteo pendiente en la sucursal y luego sale "Avisar a <local> por WhatsApp" con el link para confirmar. Parche `cero-2412` (CEL_CAP 14), 24 pruebas + todas las demás bien. EN PRUEBAS: POS @158 = `out/pos-pruebas-scripts/pos-118`, celular /bodega/pruebas/ v=41 (respaldo VPS ~/respaldos-bodega/pruebas-v40-2412); probado en vivo (cap 14, Bodega rechazada, 27722 → factura 9456). Candidato real `out/pos-real-417` (= v409 + cero-2412) y pantalla `out/pos-real-417-bodega` (v=32) SIN subir: al real solo con "publica". El arreglo del correo SRI se armará encima de este.**

**2026-12-23 — Pedidos del cliente para el celular (`out/cliente/requisitos 2026-12-23.txt`). PROBADOS por el cliente y PUBLICADOS ("publica en el celular real"): HEAD del POS real = `out/pos-real-416` (= v408 + info-2312, verificado con pull), /bodega/ v=31 (respaldo VPS ~/respaldos-bodega/v30-2312). **v409 ACTIVA Y VERIFICADA (23/12, la creó el usuario con la cuenta de Chris):** `pull --versionNumber 409` = pos-real-416 en los 4 archivos (respaldo `out/respaldos-pos-real/v409` = siguiente base). En vivo: cap 13, marca INR, códigos de etiqueta de 27722M (C939 normal, 27722M, 27722, OEM 1H0819371 sin registrar), costo de última compra (MF87312 $6,05; 4241278K00J $2,42). Detalle a pulir: la fecha del costo sale a veces 2026-12-22 y a veces 21/12/2026 (la hoja guarda texto o fecha). 27722M sin costo: su factura 9456 aún no tiene la línea confirmada y el inventario no tiene costo. Antes: EN PRUEBAS (POS @157 = `out/pos-pruebas-scripts/pos-117` = pos-116 + parche `info-2312`; celular /bodega/pruebas/ v=40). Falta que el cliente lo pruebe; al real solo con "publica".**
- 1) Marca al lado del proveedor en las coincidencias, en "buscar para enlazar" y en "Buscar un producto" (de la hoja "Marcas por proveedor"; si el proveedor no tiene regla, no sale marca).
- 2) Código de la etiqueta: sigue saliendo el alterno (C939); "Cambiar código de la etiqueta" muestra los códigos del producto (Districauchos, código, otros alternos, códigos de barras, OEM) y "¿Otro código? Escríbelo". El OEM o uno escrito se registra como código de barras del producto (bloqueado si es de otro producto; la caja lo reconoce al actualizar inventario). El celular recuerda lo elegido por producto (en ese teléfono). Va en Etiquetas de la factura y en Buscar un producto (y en la etiqueta de auditoría). El servidor solo imprime códigos que sean del producto.
- 3) Stock por sucursal en cada coincidencia (se pide aparte, de 15 en 15, al verse la tarjeta).
- 4) Costo/precio/ganancia en lo "Ya confirmado" y al corregirlo; en "Buscar un producto" también, con el costo de la ÚLTIMA factura revisada (con IVA, por unidad) y si no hay, el del inventario (solo ~40 % de los productos lo tiene: 3774 de 9550). Dice de dónde sale el costo.
- CEL_CAP 13; caché del maestro del celular ahora `cel_maestro_v2` (con costo y proveedor). Pruebas: `test-info-2312.js` (34) + todas las anteriores OK. Para el real: armar sobre `out/respaldos-pos-real/v408` (= pos-real-415) con coinc-2212 ya puesto + info-2312.

**2026-12-22 — Celular: "casi el mismo código", buscar para enlazar y proveedor en las coincidencias. PUBLICADO (el usuario dijo "publica en el celular real"): HEAD del POS real = `out/pos-real-415` (= v407/pos-real-411 + coinc-2212 con SIN_VALOR=1, SIN las compras 412-414; CEL_CAP 12), verificado bajándolo (`out/respaldos-pos-real/verif-415`; HEAD anterior en `head-2212` = pos-real-411). `/bodega/` real = v=30 (respaldo v29 en el VPS `~/respaldos-bodega/v29-2212`). FALTA que el cliente cree la v408 (cuenta de Chris) y verificarla igual a pos-real-415; hasta entonces el celular real responde cap 11 y esconde el buscador y la línea del proveedor (sin errores). Pruebas `/bodega/pruebas/` v=39.**
- **v408 ACTIVA Y VERIFICADA (22/12):** `pull --versionNumber 408` = pos-real-415 en los 4 archivos (respaldo `out/respaldos-pos-real/v408` = siguiente base). En vivo (solo lectura): celular real cap 12; Ecuamangueras 9456 línea 6 → 27722M primero ("una letra de diferencia", ECUAMANGUERAS), línea 5 → 27721M con aviso; buscar 27722M lo encuentra con su proveedor. Ojo: el siguiente candidato de compras debe armarse sobre pos-real-415 (412-414 están sobre 411 y NO llevan coinc-2212).
- Pantalla: la línea del proveedor y el buscador solo salen con cap ≥ 12 (con el POS anterior el proveedor llega vacío y diría "Sin proveedor" en todo).
- Pedido del cliente (22/12): en las coincidencias del celular sale el proveedor de cada producto ("Sin proveedor en el inventario" si no tiene), también en lo buscado a mano. Mismo parche coinc-2212 (34 pruebas). `rearmar.sh` ya no deja archivos marcados en git (usa git show). Simulador de pruebas (jsdom 31.3.0) reinstalado en `out/pos-pruebas-scripts/domlib` (el del scratchpad viejo se borró).
- Caso real: Ecuamangueras N° 005-002-000009456, línea 6 `27722` "MANG CALEFAC ENTRADA VOLKSWAGEN GOL F A3"; en el inventario es `27722M` (VW Golf). No salía en las coincidencias: el código no es igual, y el filtro de carros (17/12) lo quitaba porque leía "GOL F" como el modelo Gol. Lo mismo con la línea 5 (`27721` → `27721M`). En el celular no había cómo enlazarlo a mano (solo "Es este" en lo sugerido o crear duplicado).
- Parche `coinc-2212.js <carpeta POS>` (después de valor-1812; CEL_CAP 12) + `coinc-2212/celular.js <pantalla> <versión>` (en `rearmar.sh`). 1) Código de la factura con una letra de más o de menos al final (27722 ↔ 27722M, base de 4+ con número) sale PRIMERO como "mismo código con una letra de diferencia"; nunca se enlaza solo; aviso si la descripción no se parece; si además es de otro proveedor, no sale. 2) "GOL F" también se lee como GOLF si eso es un modelo (se compara con los dos). 3) Celular: "¿No sale? Buscarlo en el inventario" en cada producto por crear (escribir o escanear) → "Es este" con las reglas de siempre; de otro proveedor no se enlaza. Afecta también a la PC (mismas coincidencias); la PC no tiene botón nuevo.
- Medido con datos reales (solo lectura, 36 facturas desde el 05/12, 796 líneas, 241 sin encontrar): 12 productos reciben la sugerencia nueva; correctas las de Ecuamangueras (26288, 27721, 27722) y Jaroma (WE01-15-186 → WE01-15-186A, que está 3 veces en el inventario); las de Dávila son de otro proveedor. En el inventario hay 674 productos de Ecuamangueras "número + M" y solo 4 tienen guardado el código sin M.
- Pruebas: `test-coinc-2212.js` (31, en `correr-pruebas.sh`) + todas las anteriores sin fallos. Respaldo de la pantalla de pruebas anterior en el VPS `~/respaldos-bodega/pruebas-v36-2212`. La pantalla de pruebas se subió SOLO con tar de bodega/pruebas (no con deploy.sh: el HEAD tiene la tienda con Merchant sin publicar).
- Para el real (solo con "publica"): armar `pos-real-415` = HEAD real + coinc-2212 (pos-real-412/413/414 siguen sin subir; coinc-2212 exige valor-1812: si se sube solo, quitar esa comprobación) y la pantalla real con la parte del celular.

**2026-12-15 (2) — CORREGIDO lo del 14/12: POS pruebas @108 = `pos-96`; candidato real `out/pos-real-405` (= v401 del cliente + `celular-1512.js`) SIN SUBIR.**
- Un solo parche `out/pos-pruebas-scripts/celular-1512.js` (+ `celular-1512/servidor.js`) REEMPLAZA a celular-vivo/completo/sueltas-1412 (no volver a usarlos). Base: pos-92 en pruebas, v401 en el real.
- Falla extra encontrada: los parches 14/12 redefinían `rcPulso`/`recepPulso` de en-vivo.js y apagaban el aviso "quién está en este producto" entre computadoras. Nunca estuvo en la versión activa. Además el enlace de pruebas estaba en @106, no en @109.
- **1** presencia única PC + celulares (misma `rcpres_`), la PC recibe el conteo sin recargar. **2** "Confirmar lo contado" desde el celular (elige productos, local y etiqueta; no cierra; si otro cambió el conteo no confirma); "Terminar" no confirma solo, muestra la lista de no revisados y exige aceptarla (el servidor compara el número). **3** reparto y novedad guardados en BD_Recepcion_Conteo (columnas Reparto y Novedad) y pasan a la PC; debe sumar lo que llegó. **5** productos sueltos: local elegible, alterno en la etiqueta, códigos de barras vinculados y aprendidos, foto del código (html5-qrcode y, si no, Gemini: máx. 400/día), crear. **6** lo confirmado muestra lo que llegó. El servidor nunca manda costos al celular.
- Pantalla de pruebas SEPARADA: `bodega/pruebas/{index.html,app.js,app.css}`; `bodega/app.js` (real) no se tocó. La pantalla mira `cap` del servidor: con un POS anterior esconde los botones nuevos. OJO: la pantalla real subida el 14/12 tiene botones (Terminar, buscar suelto, reparto) que la v401 no atiende: dan error o no guardan el reparto.
- Pruebas: `test-celular-1512.js <carpeta>` (51, Código.js real con hojas simuladas + 2 celulares + PC; NODE_PATH con jsdom) en pos-96 y pos-real-405; las antiguas del celular también. En vivo en pruebas: factura ECUAMANGUERA …9174 línea 2, 9 Tabiazo + 1 Cusubamba, stock correcto; foto leída. Tiempos: buscar 6-12 s, stock 4-6 s más, confirmar ~22 s.
- **Para publicar el real (solo con "publica"):** comprobar que la activa siga siendo v401 y bajar el HEAD; push de pos-real-405; copiar las 3 piezas de `bodega/pruebas/` a `bodega/` (URL del API real, rutas /bodega/, sin franja de PRUEBAS) y subirlas; luego el cliente crea la versión. Hasta entonces NO deben crear versión (HEAD = 404, sin sus mejoras).
- **Prueba del usuario (15/12): "todo parece que funciona".** Ajustes: en la PC, al actualizarse sola, la tabla volvía al inicio (rcPintar la rehace): ahora conserva el scroll (`celular-1512/cliente.html`); celular SIN emojis (tampoco los de los mensajes del POS). POS pruebas @109; pos-real-405 rearmado con lo mismo. Aviso de imprimir en la PC: solo sale si el programa de etiquetas de ese local no está abierto o falla su impresora (tarda hasta 5 min en notarlo); en pruebas sale siempre, porque los programas instalados apuntan al POS real.
- **Scroll de la PC, 2.ª parte (15/12, pruebas @110):** con la misma factura abierta en el celular la tabla se corría sola en cada actualización (las filas crecen unas décimas después de dibujarse y se guardaban píxeles). Ahora `celular-1512/cliente.html` conserva la FILA visible. Medido en un Chrome aparte con un celular simulado: misma fila tras 9 actualizaciones. pos-real-405 rearmado con lo mismo, sin subir. La foto del código le funcionó al usuario en su teléfono.
- **Reclamo "H432 no aparece" (15/12, solo lectura en el real):** es H4-32 de ECUAMANGUERA 005-002-000008896, línea 195: revisada (4 u., 15/12 9:26) pero el producto NUNCA se creó en el inventario (no está en Codigos Existentes, Inventario, Maldonado, Pendientes ni Codigos por proveedor) y su stock no se cargó. Se arregla creándolo en "Productos sin inventario": el stock en espera sube solo. Igual están 33231 (misma factura), 1240.09101-ISZ (Cerón 161550) y MMGR-453X24, HTT-074, HGD-003 (Jaroma 647996). Mejora propuesta: avisar "en espera, no está en el inventario" en la fila durante la revisión (hoy solo sale al terminar la factura).
- **Aviso rojo "No está en el inventario: falta crearlo" (15/12, pruebas @111):** sale en la fila de la PC apenas se confirma un producto que no está en el inventario, con botón "Crear o elegir Es este"; también en el celular (campo `espera` en revisadas). pos-real-405 rearmado con lo mismo, sin subir. 54 pruebas.
- **PUBLICADO 15/12 13:36 (el usuario dijo "súbelo"):** HEAD del POS real = out/pos-real-405 (v401 del cliente + celular-1512), verificado bajándolo; respaldo del HEAD anterior en out/respaldos-pos-real/head-antes-405. Pantalla real `bodega/` = la de pruebas. Activa todavía v401: FALTA que el cliente cree la v402 (debe quedar igual a pos-real-405); hasta entonces la pantalla esconde los botones nuevos (cap < 2). Los 6 productos sin inventario del real los crea el cliente.
- **v402 ACTIVA Y VERIFICADA (15/12):** el cliente la creó; los 4 archivos iguales a pos-real-405; el celular real ya recibe cap 2 (botones nuevos). Respaldo out/respaldos-pos-real/v402 = siguiente base. Pendiente del cliente: crear los 6 productos sin inventario (al verificar seguían sin crear).
- **15/12 (tarde) — 3 pedidos, EN PRUEBAS @113 = pos-97 (falta probar el usuario y "publica"):** parche `devolucion-1512.js` sobre celular-1512. (1) PC: botón "Pasar a devolución" en lo ya revisado y repartido (todas o una parte, motivo obligatorio, conserva el reparto de las sucursales, baja el stock solo); también en facturas YA TERMINADAS (solo devolver, no cambia lo que llegó). (2) Celular: tocar un producto confirmado → "Corregir o devolver"; sin confirmar → "Devolver al proveedor"; acción `corregir`, CEL_CAP 3, con firma para no pisar a otra persona ni duplicar. Facturas terminadas: solo en la PC. (3) Celular: total $ en la lista y al abrir. Extra: avisa si un local queda en negativo. 39 pruebas nuevas + 54 + 3 suites OK, y probado en vivo en pruebas (stock vuelve exacto). Candidato real `out/pos-real-406` (= v402 + parche) SIN subir; al publicar: HEAD + copiar app.js/app.css a `bodega/` (subir ?v=). En pruebas Bodega sale 0 porque Firebase está apagado.
- **PUBLICADO 15/12 16:34 (el usuario dijo "publica"):** HEAD del POS real = out/pos-real-406, verificado bajándolo; respaldo en out/respaldos-pos-real/head-antes-406 (= v402). Pantalla real `bodega/` (app.js v13, app.css v11) subida. **v403 ACTIVA Y VERIFICADA (15/12):** los 4 archivos iguales a pos-real-406; celular real responde cap 3 con total $. Respaldo out/respaldos-pos-real/v403 = siguiente base. Falta ver una devolución real hecha por el cliente.
- **URGENTE, 15/12 noche — error nuestro en la v403:** `celFirma_` de devolucion-1512 pisó la función que firma las sesiones del celular: se acepta una sesión con firma inventada (sin la clave del enlace). Arreglado (`celFirmaLinea_` + control de nombres repetidos en el parche + 2 pruebas) en pruebas @114 = pos-97. Candidato real `out/pos-real-407` (= v403 con solo ese cambio de nombre) SUBIDO al HEAD real y verificado (15/12 noche); falta que el cliente cree la v404.
- **Pedidos 15/12 noche** (`out/cliente/requisitos 2026-12-15.txt`): crear solo el producto escaneado, foto con IA, buscar factura por producto, auditoría de inventario (sin credencial, 3 locales + Bodega, sumar si aparece en otro puesto). EN PRUEBAS @117 = pos-98 (15/12 noche), falta que pruebe el usuario.
- **Cómo quedó (parche `out/pos-pruebas-scripts/auditoria-1612.js` sobre devolucion-1512; CEL_CAP 4):** (1) al escanear, abrir, confirmar o ver en la lista un producto sin inventario sale "Crear este producto" y solo ese, con coincidencias; la cámara tiene "leer el código escrito" (IA) y entre varios códigos elige solo el que es nuestro. (2) En Facturas: "¿Llegó un cartón sin factura?" buscar/escanear/foto → abre la factura que lo trae o lista hasta 12 (últimos 120 días). (3) Auditoría: celular (`?v=auditoria&local=`) + botón Auditoría en el POS junto a Duplicados (enlace por WhatsApp y lo contado). Hoja nueva `BD_Auditoria`; los ajustes salen en el Historial de ajustes (motivo AUDITORÍA; se corrigen contando otra vez). Protecciones: no pisa ventas hechas durante el conteo, diferencias de 10 o más se confirman, ya contado en 30 días avisa y pregunta si suma, guardado por detrás (13-18 s en Google) que no se repite ni se pierde sin señal, comprueba que el stock quedó.
- **Pruebas:** `correr-pruebas.sh <carpeta POS>` (auditoria 54, devolucion 41, celular 54 y las antiguas). En vivo: subir, sumar y volver dejó el stock exacto; Bodega no se puede probar en vivo en la copia (Firebase apagado), solo simulado. **Candidato real `out/pos-real-408` (= 407 + esto) SIN SUBIR**; al publicar, copiar también la pantalla `bodega/pruebas` a `bodega/`.
- **16/12 — el usuario probó todo y salió bien; afinado en PRUEBAS @121 (pos-98) y pos-real-408 rearmado (sin subir):** el nombre del producto sale al instante al escanear (lista en el celular, acción `catalogo`, sin precio ni stock); el stock tarda 6-9 s, casi todo demora de Google (nuestro código: 2 s; copia del inventario de 5 min en caché); si dos personas cuentan el mismo producto a la vez, avisa; avisos sin señal en español; no deja salir mientras guarda; un código en la casilla de cantidad no se guarda. Pruebas 60/41/54. La activa real sigue en @403: falta que el cliente cree la v404.
- **PUBLICADO 16/12 (el usuario dijo "publica"):** HEAD del POS real = out/pos-real-408 (407 con la corrección de seguridad + auditoria-1612), verificado bajándolo; respaldo del HEAD anterior en out/respaldos-pos-real/head-antes-408 (= 407). Pantalla real `bodega/` (app.js v18, app.css v13) subida; con la v403 activa los botones nuevos no se ven (cap 3). **Falta que el cliente cree la v404: debe ser = pos-real-408**; luego verificar, comprobar que rechaza sesiones falsas y revisar juntos el primer ajuste de Bodega.
- **v404 ACTIVA Y VERIFICADA (16/12):** los 4 archivos iguales a pos-real-408. En vivo: el celular real responde cap 4 (botones nuevos y Auditoría), rechaza sesiones con firma falsa y la pantalla `bodega/` en línea es igual a la del repo. Respaldo out/respaldos-pos-real/v404 = siguiente base. Falta: revisar juntos el primer ajuste real de Bodega (solo se probó simulado). El cliente "espera la nueva versión de la web": aclarar si es la pantalla del celular (ya está en línea) o algo de la tienda (no hay nada pendiente de publicar anotado).
- **16/12 (tarde) — 8 observaciones tras usar la v404 (`out/cliente/requisitos 2026-12-16.txt`), HECHAS EN PRUEBAS @123 = pos-99 (falta que pruebe el usuario):** parche `requisitos-1612.js` sobre auditoria-1612 (CEL_CAP 5); la pantalla se arma con `requisitos-1612/celular.js <carpeta> <versión>`.
  (1) "Es la misma empresa" en celular y PC: une los dos proveedores en un grupo de BD_Proveedores (agrega el que falte; no toca plazo, tipo ni RUC; si cada uno ya tiene otro grupo, manda al Gestor). El celular escondía la coincidencia exacta de otro proveedor (09-073): ya sale. (2) 11048 sí encontraba 1104.8; si no está, muestra los parecidos por un carácter. (3) Costo con IVA y ganancia en el celular, SIN clave: decisión del cliente (excepción a "nunca mostrar costo", solo en bodega). (4 y 5) Se ven los otros códigos de la foto y se guarda o quita el OEM; buscar o escanear por OEM y por el código de la descripción (6PK1822). (6 y 7) Coincidencias por el código que viene dentro de la descripción, también de otro proveedor y primero. Marcas: 3.ª columna "Solo si la descripción dice" (AUTORADIADOR/GATES/GATES se agrega sola) y botón Marcas en el POS (no en el Gestor). (8) Etiquetas: abre solo con el producto actual; lo no contado y lo ya enviado salen sin marcar.
  Dato: 1104'8 tiene OEM 96456716 GM, el de la etiqueta de la foto del cliente: el enlace con la línea 1104.8 parece correcto y la rara es la descripción de la factura. Pruebas: `test-requisitos-1612.js` (49) + anteriores. Vivo en pruebas: coincidencias, costo, OEM y pantalla del celular; unir empresas, Marcas y los botones de la PC solo simulados. **Candidato real `out/pos-real-409` (= v404 + parche) SIN SUBIR**; al publicar, correr celular.js sobre `bodega/`.
- **16/12 (noche) — Proveedores y grupos desde el celular, EN PRUEBAS @124 = pos-100 (falta que pruebe el usuario):** parche `proveedores-1612.js` (después de requisitos-1612; CEL_CAP 6) y pantalla `proveedores-1612/celular.js <carpeta> <versión>` (después de requisitos-1612/celular.js). Lista, crear, editar (grupo, plazo, tipo, RUC, correo, nota), armar grupo con varios y sacar del grupo, sobre la misma BD_Proveedores del Gestor. Avisa si hay un nombre parecido, no repite nombre ni RUC, no cambia el nombre, no borra y no recalcula vencimientos (eso sigue en el Gestor). También: precios y costos en cuadros grandes y botón morado "Unir: es la misma empresa". Pruebas: `test-requisitos-1612.js` (73). En pruebas quedaron PRUEBA CELULAR XYZ y QRS (se pueden borrar). **`out/pos-real-409` ya incluye los dos parches, SIN SUBIR**; al publicar, correr los DOS celular.js sobre `bodega/`.
- **16/12 18:12 — PUBLICADO EN EL REAL (8 puntos del 16/12 + proveedores y grupos en el celular):** HEAD = `out/pos-real-409`, verificado; pantalla `/bodega/` v=24 en línea. **Falta que el cliente cree la v405** (hasta entonces la v404 sigue activa y las opciones nuevas no salen); después verificar que v405 = pos-real-409 y que el celular responda cap 6. Publicado sin que el usuario confirmara la prueba manual en la copia (pidió publicar de una vez).
- **16/12 (noche, 2) — LECTOR NUEVO en la pantalla de PRUEBAS (solo pantalla, v=24; el POS no cambia):** el cliente: "se demora en leer y no lee nada". Causa: html5-qrcode achica la cámara al ancho de la pantalla (~330 puntos) y en iPhone usa un motor viejo. Parche `lector-1612/celular.js <carpeta> <versión>` (después de proveedores-1612/celular.js): zxing-wasm 3.1.9 (MIT, en `bodega/lib/`) sobre la imagen completa; 2 lecturas iguales como antes; UPC-A/UPC-E salen igual que con el lector anterior; ayuda a los 3,5 s; "Otra cámara"; foto con varios códigos; html5-qrcode queda de respaldo (solo si el motor no carga, o con el botón "Usar el anterior"). Banco: `out/lector-banco/` (app.js = pantalla completa con cámara simulada). Falta probarlo en celulares reales; luego aplicar sobre `bodega/`.
- **16/12 (noche, 3) — Prueba de estrés del lector, en PRUEBAS (pantalla v=25):** `/bodega/pruebas/codigos.html` (PC: 28 códigos difíciles, 2 son trampas) y `/bodega/pruebas/estres.html` (celular: mismo código del lector, no guarda en el inventario). Se arman con `estres-1612/armar.js`; todo se rearma con `rearmar.sh <versión>`. Simulado: nuevo 23 de 26, anterior 2 de 26, ninguna trampa. Mejoras sacadas de ahí: promediar filas, contraste por zonas, giros, negativo. Contra lecturas equivocadas: ITF corto y UPC-E solo se aceptan derechos, 4 iguales y si al girar no sale uno más largo; queda un riesgo mínimo con ITF inclinado y medio tapado (4 de 1.100 casos al azar). **Al publicar el lector NO copiar codigos.html ni estres.html a `bodega/`.**
- **16/12 (noche, 4) — LECTOR NUEVO PUBLICADO EN EL REAL (`/bodega/` v=26, autorizado: "publica el lector nuevo"):** `lector-1612/celular.js` sobre `bodega/`; no depende de la versión del POS (probado con v404 y con pos-real-409). Prueba del usuario en iPhone (códigos en pantalla): nuevo 24/26, anterior 20/26, ninguna lectura equivocada. Para volver atrás: botón "Usar el anterior" en cada celular, o `git revert` de este commit y `./deploy.sh --files`. Falta ver cómo va en bodega con papel y bolsas. **La v405 del POS sigue pendiente del cliente.**
- **18/12 — El cliente probó todo y dio el visto bueno; pidió solo: al repartir, el número de la orden en grande al lado de cada sucursal. HECHO en PRUEBAS (@133 = `pos-104`, `/bodega/pruebas/` v=30)** con `reparto-1712.js` + `reparto-1712/celular.js` (acción `ordAbiertas`, `ordAbiertasReparto()`; PC: etiqueta "ORDEN n" 22px en cada fila de Cusubamba/Maldonado, "ORDEN NUEVA · se crea al confirmar" si no hay abierta, se pide aparte cada 60 s sin redibujar; celular: franja "ORDEN n" en el reparto). Pruebas `test-reparto-1712.js` (14) + todas.
  - **LISTO PARA EL REAL, SIN SUBIR:** HEAD real = pos-real-409 (= v405, comprobado 18/12). Candidato `out/pos-real-410` = 409 + requisitos-1712 + ordenes-1712 + auditoria-1712 + reparto-1712 (IDs del real, sin franja de pruebas, CEL_CAP 7; todas las pruebas bien). Pantalla real armada en `out/bodega-real-1812` (v=27; app.js/app.css idénticos a pruebas). Al decir "publica": push de pos-real-410 al HEAD (-u districauchos7), subir out/bodega-real-1812 a bodega/ del VPS y copiarla a `bodega/` del repo; el cliente crea la versión; luego verificar.
  - **18/12 — Bodega también con órdenes (respuesta del cliente): HECHO en PRUEBAS @134 = `pos-105`, `/bodega/pruebas/` v=31** con `bodega-1812.js` + `bodega-1812/celular.js`. Lo que sale de Matriz (proveedor o Tabiazo) a Bodega entra en una orden de Bodega (número grande al repartir, etiqueta "PARA BODEGA"); lo que manda una sucursal a Bodega sigue igual. El stock de Bodega sube al repartir, como siempre. Cuando Matriz la marca enviada, al celular le sale arriba "Cartones en camino a Bodega": se revisa producto por producto (escanear o corregir cantidad → lo que no llegó se descuenta con ajuste AJB en el historial) o con "OK: llegó toda la orden" (doble toque, sin mover stock). CEL_CAP 8. Pruebas `test-bodega-1812.js` (36) + todas.
  - **18/12 noche — SUBIDO AL REAL:** HEAD real = `out/pos-real-410` (comprobado igual tras el push; antes HEAD = v405 sin cambios del cliente). `/bodega/` real = v=27 (= out/bodega-real-1812; respaldo de la v26 en el VPS `~/respaldos-bodega/v26-1812`). Mientras la activa sea v405 el celular recibe cap 7 y no muestra lo de Bodega. **Falta: que el cliente cree la versión (Implementar > Gestionar implementaciones > editar > Nueva versión) y verificar con `pull --versionNumber` = pos-real-410.** Primer uso: vigilar la primera orden real (reparto → etiqueta → enviada → confirmar/revisar en Bodega).
  - **18/12 noche — REPASO FINAL (`refinar-1812.js` + `refinar-1812/celular.js`), PRUEBAS @135 = `pos-106`, pantalla v=32:** (1) FALLO REAL arreglado: desde ordenes-1712, corregir el reparto de una factura ya repartida no bajaba lo "por confirmar" (las filas llevan ORD… y `recepAjustarPorConfirmar_` buscaba "REC n"): la sucursal confirmaba menos y se descontaba dos veces. Ahora busca también por la factura (Detalle_Orden) y cubre Bodega. (2) Lo ANULADO no cuenta en la orden ni deja enviarla vacía. (3) Orden de Bodega sin pendientes queda RECIBIDA (no se queda "en camino"). (4) Revisar en Bodega: la cámara se vuelve a abrir sola tras cada producto. `test-bodega-1812.js` = 42; `test-lector-1212.js` acepta "linterna". Tiempos en vivo: base Apps Script 2,5-4 s; facturas 4,3-5 s.
  - **HEAD real RE-SUBIDO con el repaso** = `out/pos-real-410` (comprobado igual); `/bodega/` real = **v=28** (= out/bodega-real-1812). La activa sigue v405 (cap 6): el celular nuevo ignora en silencio lo que v405 no sabe.
  - **18/12 — VERSIÓN 406 CREADA POR EL CLIENTE Y VERIFICADA:** `pull --versionNumber 406` = `out/pos-real-410` (4 archivos iguales, respaldo en `out/ver-406`). En vivo: cap 8, ordAbiertas (Cusubamba/Maldonado/Bodega nuevas), ordenes vacía, /bodega/ v=28. Pendiente: acompañar la primera orden real (reparto → etiqueta → enviada → confirmar/revisar en Bodega).
  - **18/12 noche — Pedidos 7 y 8 (out/cliente/requisitos 2026-12-17.txt, capturas 1712_punto7/8), en PRUEBAS @137 = `pos-108`, `/bodega/pruebas/` v=34:**
    - **8 (ordfac-1812):** dentro de la factura (PC: recuadro "Cartones de esta factura"; celular: en la factura y en Imprimir etiquetas) salen sus órdenes en grande; tocar abre la orden con productos + Imprimir etiqueta, y en el celular "Volver a la factura". Acción `ordFactura` / `ordenesDeFactura(id)` (por el texto de facturas de BD_Ordenes). CEL_CAP 9. En el real había ORD0001/ORD0002 con 0 cartones: no encontraban dónde imprimir.
    - **7 (paquete-1812):** viene en paquete (set) y se vende suelto. Respuesta del cliente: una etiqueta por paquete; productos pequeños con código general. Se cuenta/reparte/etiqueta por paquete; al stock entra × unidades (recepCargarLineas_, recepLlegoDespues, recepCorregirCargada_). Columna 23 `Unidades_Paquete` en BD_Recepcion_Facturas (fija al entrar al stock) + hoja `BD_Paquetes` (proveedor + código del proveedor). Crear: costo por unidad y precio sugerido por unidad (costo/u × factor, a 5 centavos, sin dólar). Sugerencia por descripción (paqSug_). PC: recuadro en la tarjeta del producto (`rcPaqHtml`, `recepFijarPaquete`); celular: tarjeta al escanear, reparto, "faltan crear" y casilla en Crear. Acción `paquete`. CEL_CAP 10. En vivo: 6.88 → 1.72/u, precio 6.90.
    - **9 (quitar-1812), PRUEBAS @138 = `pos-109`, pantalla v=35:** botón "Quitar" (dos toques) en cada producto de una orden EN PREPARACIÓN (PC y celular): sucursal → la fila vuelve a "REC factura" y se confirma aparte como antes; Bodega → queda CONFIRMADO. Orden ya enviada: no se toca. `ordenQuitar`, acción `ordQuitar`, CEL_CAP 11. La lista de órdenes dice qué destinos no tienen orden en preparación (`sinOrden`): en el real no había orden de Bodega porque desde la v406 no repartieron a Bodega (último reparto a Bodega 17/12 12:25, antes de la v406).
    - **Repaso (pulir-1812), PRUEBAS @139 = `pos-110`, pantalla v=36:** "faltan crear" leía la revisión una vez por producto (factura 8896 con 141 por crear: 50 s → 17 s); crear ya no lee la revisión; si dijeron "1" ya no se sugiere; la sugerencia solo con "UNIDADES/UND/PCS" (no "JGO 4"); al confirmar en el celular se renuevan los cartones de la factura. Medido: abrir la factura de 318 líneas = 18 s, igual que el real.
    - **18/12 — SUBIDO AL REAL (cliente aprobó):** HEAD real = `out/pos-real-411` (comprobado igual tras el push; antes HEAD = v406 sin cambios). `/bodega/` real = v=29 (= out/bodega-real-1912; respaldo v28 en el VPS `~/respaldos-bodega/v28-1812`). **v407 = pos-real-411 VERIFICADA 18/12.**
    - Pruebas: test-ordfac-1812 (16), test-paquete-1812 (29), test-quitar-1812 (22) + todas. **Real preparado SIN SUBIR:** `out/pos-real-411` = v406/pos-real-410 + ordfac + paquete + quitar + pulir (CEL_CAP 11); `out/bodega-real-1912` (v=29).
 `out/pos-real-410` = 409 + requisitos/ordenes/auditoria/reparto-1712 + bodega-1812; `out/bodega-real-1812` (v=27) idéntico a pruebas salvo dirección. Todas las pruebas bien.
- **17/12 (cierre) — Cliente aprobó las 2 decisiones de órdenes (Tabiazo dentro de la orden; precio J.JJ en la etiqueta). Prueba en vivo en PRUEBAS: reparto real de 27779M (6 Tabiazo / 2 Cusubamba / 2 Maldonado) creó ORD0001 y ORD0002 con su producto y factura; escribir ORD0001 en la barra abre la orden. Bug hallado y corregido: en modo claro el recuadro "Ya salió" quedaba con letra oscura sobre verde → `color:#fff` (PRUEBAS @132). No se pudo seguir el resto en el navegador (las capturas de la página de Apps Script salen grises); cubierto por test-ordenes-1712.** Guía para el cliente: `out/cliente/Guia-pruebas-17-diciembre.pdf` (fuente `guia-pruebas-2026-12-17.html`) y mensaje con enlaces `out/cliente/mensaje-enlaces-pruebas-2026-12-17.txt` (lleva la llave del celular: no pegar en el chat). OJO: en PRUEBAS las etiquetas no se imprimen (el programa de etiquetas de los locales escucha el POS real); la guía lo dice.
- **17/12 (noche) — Puntos 4 (linterna) y 5 (auditoría al instante) EN PRUEBAS (POS @131 = `pos-103`, `/bodega/pruebas/` v=29); falta que pruebe el usuario.** Parche `auditoria-1712.js <carpeta POS>` (después de ordenes-1712) + `auditoria-1712/celular.js` (en `rearmar.sh`). Sin cambio de CEL_CAP (con un POS viejo la acción nueva falla callada y todo sigue como antes).
  - 5: acción `audFoto` = stock de TODO el local (Consolidado) + últimos conteos + en camino. Medido en vivo: 9.246 productos, ~40 KB, ~9 s, en segundo plano al abrir la auditoría y cada 3 min. Al escanear, la tarjeta con "Según el sistema hay N" sale al instante; `audBuscar` la confirma detrás y, si el sistema cambió, se corrige en pantalla respetando lo escrito. Guardar sigue validando `visto` en el servidor: una copia vieja nunca mueve stock. Bodega sigue como antes (no está en el Consolidado).
  - 4: la linterna ya existía como un "Luz" chiquito junto al zoom; ahora es un botón amarillo grande "Prender linterna" debajo de la cámara, se recuerda prendida; si el celular no deja (p. ej. algunos iPhone), sale una nota en vez de nada.
  - Pruebas: `test-auditoria-1712.js` (27) + todas.
- **17/12 (noche) — Punto 1 ÓRDENES (cartones) EN PRUEBAS (POS @130 = `pos-102`, pantalla `/bodega/pruebas/` v=28); falta que pruebe el usuario.** Respuestas del cliente: A) el stock pasa al repartir (como hoy); B) una orden junta varias facturas y puede ir en varios cartones con el mismo código; C) basta un mensaje abajo en el POS y al escanear la orden en la barra de búsqueda salen sus productos. Parche `ordenes-1712.js <carpeta POS>` (después de requisitos-1712) + `ordenes-1712/celular.js <carpeta> <versión>` (en `rearmar.sh`); CEL_CAP 7.
  - Hoja nueva `BD_Ordenes` (en la BD del Gestor): Codigo ORD0001…, Destino, Estado ABIERTA/ENVIADA, Cartones, Facturas. `trasRegistrarEnvio_` mete lo que sale de PROVEEDOR o TABIAZO hacia Cusubamba/Maldonado en la orden ABIERTA de ese local (se crea sola); entre sucursales sigue como antes. La columna Orden de "Traslados por confirmar" lleva el código.
  - La sucursal NO ve lo de una orden ABIERTA (trasResumen/trasPendientes la ocultan) hasta que Matriz la marca ENVIADA: barra de búsqueda del POS reconoce ORD#### → ventana con productos, etiqueta(s) de cartón (cola de impresión de ese local, plantilla de siempre: código ORD + "ORDEN n PARA X - CARTON k") y recuadro "Ya salió" + Confirmar envío. Lo que se reparta después va en otra orden.
  - En la sucursal: aviso abajo "Orden ORD0003 en camino"; escanear la etiqueta abre Confirmar llegadas solo con esa orden. Al confirmar todo, la orden sale RECIBIDA. Historial busca por ORD. Recepción tiene botón "📦 Órdenes (cartones)"; el celular tiene "Órdenes a las sucursales (cartones)" (ver productos e imprimir etiquetas).
  - Decisiones nuestras (avisar al cliente): los traslados desde Tabiazo también van en la orden; la etiqueta sale en la impresora del local desde donde se pide; el precio de la etiqueta sale en blanco codificado (J.JJ) porque se usa la misma plantilla del programa de etiquetas.
  - Pruebas: `test-ordenes-1712.js` (40) + todas (`correr-pruebas.sh`) + `test-traslados.js` (15). En vivo: cap 7 y la lista de órdenes responden (falta un reparto real en la copia).
- **17/12 (tarde) — Pedidos del 17/12, puntos 6 y 2+3 EN PRUEBAS (POS @129 = `pos-101`, pantalla `/bodega/pruebas/` v=27); falta que pruebe el usuario.** Análisis de los 6 puntos en la memoria `requisitos-2026-12-17` (3, 4 y 5 ya existían; 1 cartones es nuevo y espera respuestas del cliente). Parche `requisitos-1712.js <carpeta POS>` (después de proveedores-1612; pega modelos y marcas de `data/vehicles.json`) + `requisitos-1712/celular.js <carpeta> <versión>` (después de lector-1612; ya está en `rearmar.sh`).
  - **6 coincidencias:** `recepPorDescripcion_` nueva (la vieja queda como `recepPorDescripcionAntes_`): palabras cortadas de 4+ letras valen (AMORT, DELT; TOY = Toyota como marca), manda el tipo de pieza (1.ª palabra) y la 2.ª (FILTRO **ACEITE**), y el modelo del carro (si los dos dicen modelo distinto, no sale). Los de "código parecido" (10057 Loctite para 1005.74) se quitan si la descripción no tiene nada en común o es otro carro (`rq17Debil_`; `recepParecidos_` está DOS veces en el código, vale la 2.ª). Orden: lo seguro primero, luego "descripción y carro" por puntaje sin importar el proveedor. Revisado en vivo con facturas reales de la copia: 1005.74 trae las 4 bases de Yaris (incluida C6169); FILTRO DE ACEITE ya no trae filtros de aire ni de combustible.
  - **2+3 unir empresas:** ya no manda al Gestor. "IMPORCASTEL S.A" = "IMPORCASTEL" (sin S.A., CIA, LTDA); si hay varios parecidos con grupos distintos, el celular y la PC muestran "¿Cuál de estos es…?" (+ "Ninguno: proveedor nuevo"); si ya están en grupos distintos, explica y el celular ofrece "Abrir Proveedores y grupos" filtrado. El aviso del celular se cierra al tocarlo.
  - Pruebas: `test-requisitos-1712.js` (33) + todas las anteriores bien (`correr-pruebas.sh` ya la incluye; `test-requisitos-1612` ajustada al nuevo comportamiento). Candidato real: aplicar `requisitos-1712.js` sobre el respaldo v405 y `requisitos-1712/celular.js` sobre `bodega/` (solo con "publica").
- **17/12 — v405 VERIFICADA:** el cliente creó la v405 (activa @405); `pull --versionNumber 405` y el HEAD son iguales a `out/pos-real-409` (los 4 archivos); CEL_CAP = 6, así que el celular ya muestra "Proveedores y grupos". Siguiente base = v405.
- **17/12 — AL RETOMAR:** (1) ver si el cliente creó la v405: `clasp deployments` en el POS real; debe ser igual a `out/pos-real-409` y el celular debe responder cap 6 (sale "Proveedores y grupos"). Hasta entonces la página oculta lo nuevo, sin errores. (2) Preguntar cómo va el lector nuevo en bodega. (3) Pendiente del cliente: dónde falló 11048; poner a mano el OEM del 110426. (4) El usuario tiene commits por subir (`git push`).
- **15/12 14:16–14:40: corte de red del VPS (ffxf):** error 522/523, SSH sin respuesta; por dentro el servidor estaba sano (25 días encendido, sin carga). Volvió solo. Si se repite: ticket a ffxf y poner monitoreo externo.
- Pendiente (ya hecho en pruebas): que el usuario pruebe en su celular; devoluciones y anotar novedades de códigos ajenos siguen solo en la PC; velocidad de la búsqueda; preguntar por el icono del programa de etiquetas (punto 4).

**2026-12-15 — REVISIÓN del 14/12 (hecho con otra IA) + v401: HAY QUE CORREGIR ANTES DE PUBLICAR.**
- **v401 del cliente** (activa) = v400 + mejoras PROPIAS (devolución mixta efectivo+transferencia, fiados por mes/sin facturar, totales por forma de pago; ventas +1024 líneas, Código +308) y SIN los parches 14/12. El HEAD real = `pos-real-404` (subido después) NO tiene sus mejoras ⇒ si crean versión desde HEAD las pierden. Respaldo `out/respaldos-pos-real/v401`. Mensaje al cliente: no crear versión hasta que juntemos todo. Próximo candidato real = **v401 + parches 14/12 corregidos** (no sobre 404). Se quitó un `.clasp.json` olvidado en `out/pos-real-404`.
- Contra `out/cliente/requisitos 2026-12-14.txt` (+ 7 fotos): **6** bien (contador "Listos X · N en PC + M aquí"; detalle: en "Todos" lo confirmado en PC muestra "0 de N"). **1** a medias: solo refresco cada 10 s, falta "ENRIQUE está contando este producto" en PC y celular (presencia). **2** mal: solo "Terminar" (`celTerminar_`): confirma con destino Bodega, TRAGA el error de confirmar y `recepTerminar(id, true)` marca todo lo no contado NO LLEGO + crédito por faltante (falso), sin credencial y con conteo engañoso en el confirm ⇒ hacer "Confirmar lo contado" desde el celular (sin cerrar) y proteger Terminar. **3** a medias: stock por local y filtro "solo revisados" OK; **reparto y novedad del celular NO se guardan** (CEL_CAB sin columnas; `celContar_` los ignora; además reparto sin validar contra lo contado). **4** no era código: el aviso sale porque el programa de etiquetas no estaba abierto (se imprimió a mano); preguntar al cliente por el icono. **5** casi: barra libre/crear OK, pero etiqueta LIBRE sin alterno (maestro trae `alternos`, celImprimir_ usa `inv.alterno`), `celBarrasTodas_` no existe (no reconoce barras vinculadas) y la foto no se hizo. Ojo: stock visible para cualquiera con el enlace (sin credencial).
- **Siguiente (acordado con el usuario, retomar tras reiniciar):** corregir 1, 2, 3, 5 en pruebas (sobre pos-95), tests, y armar real sobre v401 (solo con "publica").

**2026-12-14 — Requisitos del 14/12 completados y verificados (POS pruebas @109 = `pos-95`, candidato real `out/pos-real-404`).**
- **Paso 0 verificado:** Despliegue real en producción está en `@400` (`AKfycbw0ASaGfq74QrSsw-kAsnZDkt5INAOfy0Qo80x82bnuPH-q6RW2YC73mrtL6EWcbySkuw`). Pull verificado en `out/respaldos-pos-real/v400`: `appsscript.json`, `index.html` y `Código.js` son 100% idénticos a `out/pos-real-403`. En `ventas.html` el cliente agregó 753 líneas de optimización responsive para teléfonos v2 (`inicializarModoMovilPOSVCH()`), sin tocar nada nuestro. Tests base ejecutados: 142 pruebas OK.
- **Parche 1 (Puntos 6 y 4):** en `bodega/app.js` contador unificado en `pintarFactura()` ("Listos X de Y · N en PC + M aquí"), `keepalive: true` en `fetch()` y vaciado de cola pendiente antes de recargar al pulsar Actualizar; en `out/pos-pruebas-scripts/etiquetas-celular-1212/cliente.html` autocierre de la tarjeta manual a los ~4 s tras quedar en "✔ Impresas". Verificado con `test-parche1-1412.js` (11 OK).
- **Parche 2 (Punto 1):** `celular-vivo-1412.js` + `bodega/app.js` (acción `pulso` con local `'Celular'`, cachés ligeras `cel_v_<id>` y `fac_v_<id>`, endpoint `recepPulso` para la PC y refresco automático en `rcPulso`/PC sin recargar). Verificado en `pos-93` con `test-celular-vivo-1412.js` (12 OK).
- **Parche 3 (Puntos 2 y 3):** `celular-completo-1412.js` + `bodega/` (stock por sucursal sin costos en tarjetas y editor, reparto por local +/- y novedades en el conteo, acción `terminar` para cerrar la factura y registrar faltantes en crédito, y filtro en etiquetas para imprimir solo lo revisado). Verificado en `pos-94` con `test-celular-completo-1412.js` (14 OK).
- **Parche 4 (Punto 5):** `celular-sueltas-1412.js` + `bodega/` (barra inicial libre en `#vLista` para buscar/escanear/foto cualquier producto suelto, mostrar stock por local y precio sugerido, imprimir etiquetas sueltas con `id: 'LIBRE'`, y modal para crear producto nuevo rápido sin factura). Verificado en `pos-95` con `test-celular-sueltas-1412.js` (12 OK).
- **Cierre y candidato real PUBLICADO al HEAD:** 11 suites de pruebas ejecutadas (191 pruebas OK sin ningún fallo). Candidato real **`out/pos-real-404`** (= `v400` + parches 14/12) SUBIDO al HEAD del script real con `clasp push -f` y verificado (pull = 404 en los 4 archivos). Falta que el cliente cree la versión (será la **v401**). Pantalla del celular en `bodega/` DESPLEGADA en vivo al VPS con `deploy.sh --files` (commit `f05b840`). Programa de impresión `EtiquetasDistricauchos.exe` instalado en los locales.


**2026-12-10 — Cupo de compras (pedido del cliente, confirmado 10/12) — POS pruebas @80 = `pos-66` (= pos-65 + `cupo-1012.js`),
Gestor pruebas @68 = `gestor-pruebas-62` (= 61 + `fix30-cupo.js`); candidatos `out/pos-real-391` y `out/gestor-real-55`.** Cálculo común en
`cupo-comun.js` (`cupoMovimientosExtra_(idBd)`, solo lee la BD del Gestor); tests `test-cupo-1012.js [POS] [Gestor]` (8).
- Antes: cupo = 45 % de ventas del mes anterior − BD_Facturas del mes (solo lo REGISTRADO en el Gestor); devoluciones no restaban en ningún lado.
- Ahora (mes de la factura = emisión): + BD_Facturas_XML tipo FACTURA sin ID_Registro, no OCULTA y no digitada a mano (secuencial + proveedor o total);
  − BD_Devoluciones_Proveedor en POR CONFIRMAR o DEVUELTA (Total con IVA; mes por ID_Factura → BD_Facturas, o por la recepción
  ID_Devolucion → ID_XML, o Fecha_Registro); − Credito_Faltante de BD_Recepcion_Facturas (se crea al ✅ Terminar; exacto con IVA).
  Notas de crédito del correo NO (van a BD_Ajustes como crédito). Decisiones del cliente: mes de la factura, por confirmar resta, igual en el Gestor.
- POS: `obtenerPresupuestoComprasPOS` devuelve `extra` {correo, devoluciones, faltantes, pendientes} y el modal muestra "El gasto del mes ya incluye…".
  Gestor: `construirMapaCuposUnificados45` recibe facturas + extras y `cupoUnificado45.extrasCupo`; `calcularEstadoCupo45PorMes` (pantalla) los suma
  y "🛒 Compras" dice "incluye 📬 … · 🔙 … · 📦 …". Pagos, deuda y cheques NO cambian.
- Publicar TODO junto (pedido del usuario): POS 391 (llegadas + etiquetas + cupo) y Gestor 55, cuando el cliente apruebe en pruebas.

**2026-12-10 noche — reclamo 2: "Ecuamangueras y otras no se reflejan en diciembre"** (datos reales leídos 17:53): FALSO para Ecuamangueras: $9,099.43 + $74.71 registradas DICIEMBRE y cuentan; diciembre = 13 registradas $14,478.30 + correo llegadas $1,107.03 (Jaroma 647996, Ecua 9114 y 9174) − devoluciones $111.80 − faltante $1.50 = $15,472.03 contra cupo $11,415.11. Pendiente: pedir captura de qué pantalla ven. BUG encontrado: Autoradiador se digita en el Gestor con el número de su papel (0010215079) y no el del SRI (008-101-000168560) → al revisarla la bodega se iba a contar 2 veces. Corregido en cupo-comun.js: si el número no coincide, misma = mismo proveedor (sin signos) + mismo total + fechas ≤ 20 días, uno a uno. Tests cupo 11. Pruebas: POS @88 `pos-74`, Gestor @72 `gestor-pruebas-66` (verificados). PUBLICADO: Gestor real **v55** = `out/gestor-real-57` (verificada; volver atrás -V 54). POS: `out/pos-real-397` (= v391 + 4 parches) SUBIDO al HEAD y verificado; falta la versión del cliente (será 395) y verificarla.

**2026-12-12 (5) — Celular SIN CREDENCIAL (pedido del cliente: "por ahora no, cualquier persona desocupada podrá hacerlo").** En vez de credencial: enlace con llave `?k=` (`CEL_LLAVE` del `.env`); con la llave se entra solo con el NOMBRE (se recuerda; si la sesión de 24 h vence entra solo); sin llave no se entra (o con credencial, que sigue como opción). La llave se guarda en el celular y se quita de la barra; los enlaces por factura que manda la PC (Recepción) la llevan. Parche `out/pos-pruebas-scripts/sin-credencial-1212.js <pos> <.env>` + `bodega/app.js` v8 + ambos index.html; test `test-sin-credencial-1212.js` (19 OK; celular, lector, etiquetas, agente siguen TODO BIEN). POS pruebas **@106** = `pos-92`. REAL: HEAD = **`out/pos-real-403`** (= 402 + sin-credencial), verificado; la versión del cliente (v398) debe ser igual a pos-real-403. Enlaces para mandar por WhatsApp en `out/enlace-bodega-celular.txt` (no versionado).

**2026-12-12 (4) — PUBLICADO (autorizado por el usuario: "publica"): celular + etiquetas + programa de impresión en el POS REAL.** HEAD real bajado = v397 (igual al respaldo). `out/pos-real-402` = v397 + `celular-1112.js` (CEL_URL `https://districauchosvch.com/bodega/`, sin la prueba de cámara) + `etiquetas-celular-1212.js` + `agente-etiquetas-1212.js`; sin choques de nombres; tests TODO BIEN (celular srv/aprender/pc/pantalla, fuera, barras, etiquetas-celular, agente, lector). SUBIDO a HEAD y verificado (pull = 402 en los 4 archivos). FALTA: que el cliente cree la versión (será **v398**) y verificarla contra pos-real-402; hasta entonces la pantalla real del celular no funciona (v397 no tiene doPost). Pantalla real del celular: `bodega/index.html` (= pruebas/index.html con la API real, sin la franja de pruebas; reemplaza la prueba de cámara 2) SUBIDA (deploy.sh --files). Programa de impresión: `out/agente-etiquetas/publicado/EtiquetasDistricauchos.exe`, al instalar poner la dirección real (`AKfycbw0ASa…/exec`). Ojo: pruebas y real comparten localStorage (mismo dominio): al pasar de uno a otro pide credencial de nuevo.

**2026-12-12 (3) — PROGRAMA DE IMPRESIÓN en la PC de cada local (pruebas).** Cliente: cada local tiene impresora de tickets Y otra de etiquetas (distintas), USB a la única PC; los 3 locales etiquetan (más Tabiazo). Hecho: `agente-etiquetas/` (C# .NET 8 WinForms + WebView2, exe único de 66 MB en `out/agente-etiquetas/publicado/`): icono junto al reloj, cada 15 s pregunta al POS (doPost `accion:'agente'` + clave `AGENTE_ETQ_CLAVE` del `.env`, puesta en Código.js por el parche) y imprime SIN ventana en la impresora elegida por nombre, 38×25 sin márgenes, con el MISMO código del POS (`plantilla.js` sacado de ventas.html con `sacar-plantilla.js`); marca IMPRESO ("Impresora <Local>"); no repite (hechos.txt); >24 h no imprime solo. Mientras está sano avisa "vivo" (caché 5 min) y la PC NO muestra el aviso; si se cierra / no hay impresora / 3 fallas, el aviso vuelve solo. Parche `out/pos-pruebas-scripts/agente-etiquetas-1212.js <pos> <.env>` + test `test-agente-etiquetas-1212.js` (18 OK; etiquetas-celular sigue TODO BIEN). POS pruebas **@105** = `pos-91`. Diseño verificado en PDF (4 páginas iguales al POS). Falta: prueba punta a punta (pedido real desde el celular) y prueba en la Avicar real (tamaño de papel del driver); instalar por AnyDesk en las 3 PC; versión real (parche sobre v397 + celular).

**2026-12-12 (2) — celular: LECTOR refinado.** El usuario probó imprimir desde el celular a Cusubamba: FUNCIONA; teme que el cliente no quiera avisos en la única PC de cada sucursal (propuesta: aviso discreto ya + programita de impresión en cada PC; se preguntó al cliente si solo Tabiazo imprime etiquetas). Lector (`bodega/app.js` v7, css v6, SUBIDO): visor compacto de 220 px con la cámara recortada y una línea roja (antes se veía la cámara entera); recuadro de lectura ancho y bajo (90 % × máx. 150 px); cuenta solo con 2 lecturas iguales seguidas; la MISMA etiqueta quieta ya no se recuenta (BUG anterior: se recontaba cada 1,5 s), para la siguiente igual se aparta la cámara (verde → blanco = listo); sin Codabar ni Code 93 (lecturas falsas); zoom 1x/1.5x/2x/3x (1.5x por defecto, se recuerda) y linterna si el celular los tiene; tocar el visor reenfoca. Sin mínimo de largo (hay 117 códigos de 1-2 caracteres en el real). Test `test-lector-1212.js` (12 OK). Falta probarlo en celulares reales.

**2026-12-12 — celular: IMPRIMIR ETIQUETAS (pruebas).** El celular no puede imprimir directo (Avicar PTL02NL, driver solo Windows) ⇒ COLA: en la factura del celular, botón "🏷️ Imprimir etiquetas" → lista de productos con inventario (cantidad = lo contado o lo de la factura, +/−, marcar), elegir local (Matriz Tabiazo / Cusubamba / Maldonado, se recuerda) → acción `imprimir` del doPost → `BD_Cola_Etiquetas` (en DEVPROV_ID_BD, se crea sola; código/descripción/precio/alterno los pone el servidor, el celular solo manda código y cantidad; máx. 600). La PC del local pregunta cada 20 s (`etqColaRevisar`: solo caché si nada cambió) y muestra un aviso arriba (dentro de Recepción/Llegadas si están abiertas) con Imprimir (rcImprimirLista, tamaño guardado en esa PC), Reimprimir, Descartar (pide confirmar) → `etqColaMarcar` IMPRESO/DESCARTADO. Parche `out/pos-pruebas-scripts/etiquetas-celular-1212.js` (+ carpeta), test `test-etiquetas-celular-1212.js` (35 OK). POS pruebas **@104** = `pos-90` (= pos-89 + etiquetas-celular). `bodega/app.js` v6 + `pruebas/index.html` + css SUBIDOS (deploy.sh --files). No probado en navegador: entrar al celular pide credencial (lo prueba el usuario). Imprimir sin clic (Chrome --kiosk-printing) queda como mejora opcional.

**2026-12-12 — POS REAL v397 ACTIVA, VERIFICADA.** El cliente creó v396 y v397 (activa @397) con cambios PROPIOS encima de nuestro pos-real-401: asistente de devoluciones/cambios con seguimiento TX (`procesarDevolucionOCambioUnificadoPOS`, Código +505 líneas al final) y un tema visual "Midnight" (ventas.html +3241 líneas, pegado dos veces: funciones repetidas, gana la última). Nada nuestro se quitó (diff solo agrega), sin choques de nombres (envuelven renderCart, renderizarTablaMovimientos, validarVentaAntesDeCobrar, ejecutarGuardadoFinal, abrirModalAutorizacion). HEAD = 397. Respaldo en `out/respaldos-pos-real/v397`. **Próximo candidato se arma sobre v397**, no sobre pos-real-401.

**2026-12-11 (noche, 11) — POS REAL: v395 VERIFICADA y pos-real-401 SUBIDO A HEAD (autorizado por el usuario).** La activa es @395 = `out/pos-real-399` (pull --versionNumber 395, 4 archivos iguales). HEAD bajado = 399 (sin cambios del cliente) → push de `out/pos-real-401` (= 399 + fuera-envio-1112 + barras-1112, con crear sin filas a medias) → pull = 401 en los 4 archivos. FALTA: que el cliente cree la **v396** desde la cuenta de Chris y verificarla contra pos-real-401. Los 2 traslados con B02934156A siguen pendientes (anular y rehacer con 32325).

**2026-12-11 (noche, 10) — refinamientos para que el cliente no devuelva.** (1) Caja "Registrar nuevo producto": su proveedor por defecto "POR ASIGNAR" NO está en la lista de la col. H (en el real no hay ni un producto con POR ASIGNAR; hay 9372 productos, 3197 sin proveedor y 550 sin proveedor ni categoría) ⇒ crear con el proveedor por defecto o "Usar nuevo proveedor" fallaba y dejaba la fila A-C a medias. `registrarEnHojaCodigosExistentes` (en `fuera-envio-1112.js`): ajusta el proveedor al nombre de la lista (`recepProveedorValido_` + mismo nombre salvo el final, ej. ECUAMANGUERA→ECUAMANGUERAS, solo si hay uno) o lo deja vacío, y si una celda falla borra lo escrito; la caja muestra el aviso 12 s. Probado en el navegador (ZZPRUEBA03 con POR ASIGNAR: creado + aviso). (2) "Es este" en Recepción y en el celular con el 3.er y 4.º alterno llenos ya no falla: va a `BD_Codigos_Barras` (`barrasGuardar_`). (3) Caja: al ESCRIBIR, el exacto (código, alterno, OEM o código de barras) va primero en las sugerencias (probado). (4) El panel de códigos sigue abierto si la tarjeta se redibuja (Recepción redibuja al llegar las unidades por local). (5) Mensaje: "En esta computadora ya se reconoce; en las demás, cuando actualicen el inventario." Tests: `test-crear-caja-1112.js` (4, sobre el Código.js parcheado), fuera (15), fuera-pc (12), barras (11), barras-pc (15). POS pruebas **@103** = `pos-89`. Candidatos reales rehechos: `pos-real-400` (A + arreglo de crear) y **`pos-real-401`** (A + B), SIN SUBIR. Filas de prueba en la COPIA: ZZPRUEBA01 (a medias), ZZPRUEBA02, ZZPRUEBA03.

**2026-12-11 (noche, 9) — PRUEBA EN EL NAVEGADOR (POS pruebas, Cusubamba) de partes A y B + 3 arreglos.** Probado con Chrome: fuera del envío por OEM/código (Matriz, 2, ubicación) → Historial de ajustes OK; código de barras vinculado en Llegadas y en Recepción, lo reconocen Llegadas (también tras Actualizar), Recepción (al reabrir la factura) y la CAJA con Enter/escáner (las sugerencias mientras se escribe NO lo muestran: igual que los alternos J/L/M); bloquea el código de otro producto; crear producto nuevo + llegada desde Proveedor OK. Arreglos: (1) la ventana de códigos quedaba DETRÁS porque Llegadas/Recepción son `<dialog>` modales → ahora es un panel dentro de la tarjeta; (2) la nota del historial dice "Sin envío, desde X"; (3) crear en Llegadas mandaba proveedor "POR ASIGNAR", que la validación de la col. H rechaza y `registrarEnHojaCodigosExistentes` (celda por celda) deja la fila A-C a medias → ahora lista de proveedores de la validación (`trasFueraProveedores`, `recepProveedorValido_`) u omitido (' '), y se rechaza si el código ya está en la hoja. Quedó una fila a medias de prueba en la COPIA (ZZPRUEBA01, "Codigos existentes" fila ~9355; borrar a mano). OJO real: el botón "Registrar nuevo producto" de la caja tiene el mismo riesgo con "Usar nuevo proveedor". Hallazgo: en la copia de pruebas (datos de ~05/12) B02934156A era el CÓDIGO del producto y 32325 su OEM; en el real hoy es al revés ⇒ probablemente alguien intercambió código/OEM DESPUÉS del traslado de Kennet (07/12), no fue un error de él. POS pruebas **@102** = `pos-88` (= pos-83 + fuera-envio + barras). Candidatos reales rehechos: `pos-real-400` (A) y **`pos-real-401`** (A+B).

**2026-12-11 (noche, 8) — POS REAL pedido PARTE B: códigos de barras del proveedor sin límite.** Parche `barras-1112.js` (+ `barras-1112/servidor.js` y `cliente.html`; va DESPUÉS de fuera-envio-1112). Hoja nueva **`BD_Codigos_Barras`** en la BD (DEVPROV_ID_BD; se crea sola al primer uso): Codigo_Producto, Codigo_Barras, Proveedor, Descripcion, Fecha, Por, Donde. Botón "🏷️ Códigos de barras del proveedor" en la tarjeta del producto de Llegadas y de Recepción: ventana para escanear uno tras otro, lista de vinculados (Quitar) y de alternos del inventario. Nunca un código para dos productos (revisa código, J/L/M y la hoja). Se reconocen en: la caja (`recepAgregarAlias_` → r[15]), Recepción (`recepLeerMaestroSinCombinar_` envuelto → índice; `recepAbrir` envuelto → `x.inv.barras`; `rcBuscar` envuelto reconoce código/alterno/barras del inventario además del de la factura), Llegadas (alternos de `trasPendientes` y búsqueda "fuera del envío"). Los de barras van DESPUÉS de J, L, M (índices 0-2 intactos). Tests `test-barras-1112.js` (11) y `-pc` (11). POS pruebas **@99** = `pos-85` (= pos-84 + barras). Candidato real **`out/pos-real-401`** = pos-real-400 + barras (SIN SUBIR).

**2026-12-11 (noche, 7) — POS REAL pedido: Llegadas, producto que NO estaba en el envío (PARTE A) + "SISTEMA undefined".** Pedido del cliente (`out/cliente/1112_punto2nuevo.jpeg`, Llegadas de Cusubamba). Respuestas: preguntar de dónde vino (Matriz, Bodega, Proveedor: remate/compra directa) para descontar; crear rápido si es nuevo; y (PARTE B, pendiente) poder vincular 3-4 códigos de barras del proveedor en Llegadas y en Recepción. Diagnóstico "undefined" (solo lectura con la cuenta de servicio, lector en el scratchpad): Kennet hizo 2 **traslados directos con el código OEM B02934156A** (TR-711255 a Maldonado y TR-493385 a Cusubamba, 2 c/u, PENDIENTES); no es el código de ningún producto (es el OEM de 32325 y de 331003) ⇒ el stock de esas 4 unidades probablemente NO se movió para 32325; el servidor da null y la pantalla solo miraba `=== null`. Parche `fuera-envio-1112.js` (+ `fuera-envio-1112/servidor.js` y `cliente.html`): `trasFueraBuscar` (código, alternos J/L/M, OEM, descripción; sistema del local), `trasFueraConfirmar` (trasMover_ origen→local, fila en "Traslados por confirmar" y `trasConfirmar` con físico = sistema: queda en Historial de ajustes y guarda la ubicación; Proveedor solo suma), `trasFueraCrear` (= registrarNuevoProductoGlobal con stock 0); `trasStockSistema_` nunca undefined y la pantalla usa `== null` (6 lugares). En `trBuscar`, si no está en la lista → `trFuera(q)`. Tests `test-fuera-envio-1112.js` (13) y `-pc` (11). POS pruebas **@98** = `pos-84` (= pos-83 + fuera-envio). Candidato real **`out/pos-real-400`** = pos-real-399 + fuera-envio (SIN SUBIR; el cliente aún no crea la v395). Pendiente: decidir qué hacer con los 2 traslados con código OEM (recomendado: anularlos y rehacerlos con 32325, o confirmarlos eligiendo el producto).

**2026-12-11 (noche, 6) — arreglos de uso:** "Otro" (Contando de a) ya no usa la ventanita del navegador: panel grande con botones rápidos (2…100) y número (`app.js` v5, SUBIDO y verificado). POS pruebas **@97** = `pos-83`: "🔄 Actualizar" de la franja queda en gris con "⏳ Actualizando…" y vuelve a activarse si falla (`rcCelActualizar`). Tests celular 43, PC 12.

**2026-12-11 (noche, 5) — celular: CREAR PRODUCTOS.** Respuestas del cliente: A) en el celular se ve el precio de venta sugerido y se acepta o se cambia; B) cualquier persona con credencial puede crear, y no pedir credencial otra vez al crear (la entrada al celular sigue pidiéndola: la página es pública). HECHO en pruebas: POS **@96** = `pos-82`: acciones `nuevos` (= `recepSinInventario` sin costo ni origen del precio; precio de venta sugerido redondeado; coincidencias con código, descripción, precio de venta, otroProv), `esEste` (= `recepGuardarAlterno`), `crear` (= `recepCrearProducto`, cajero = nombre de la sesión, local "Celular"). Celular (`app.js` v4): botón naranja "🆕 Productos nuevos (N)" → pantalla con cada producto sin inventario, coincidencias grandes con "Es este" (los de otro proveedor no se pueden enlazar) y "Crear producto nuevo" (descripción en mayúsculas editable, precio sugerido grande editable, código sugerido). Tests `test-celular-1112.js` 41 + prueba de que no se filtra costo/stock. SUBIDO al servidor 11/12 con la v3 de paquetes (deploy --files, sin reinicio; verificado v4). FALTA: que el usuario y el cliente lo prueben con datos de pruebas.

**2026-12-11 (noche, 4) — celular: PAQUETES.** Respuesta del cliente: el paquete trae otro código que la unidad; las unidades vienen sin código y ellos las etiquetan con el código de la factura. HECHO en pruebas: POS **@95** = `pos-81` (`aprender` recibe `unidades`, 1–1000; sin unidades conserva las que tenía). Celular (`app.js` v3): en "Es este", después de tocar el producto pregunta "¿una unidad o un paquete?" (botones 1, 6, 10, 12, 20, 24, 50 o escribir); el código del paquete suma sus unidades cada vez ("📦 Paquete de 12 · cambiar"; al cambiar se corrige la última lectura). Tests `test-celular-1112.js` 32, `-aprender` 8. Subido junto con la v4. Pedido 2 del cliente: CREAR PRODUCTOS desde el celular (con coincidencias, letras grandes): preguntado al cliente precio (recomendado: precio sugerido + "precio por revisar" en la PC; no mostrar costo) y quién puede crear. Siguiente después: imprimir etiquetas desde el celular (cola a la PC de la sucursal).

**2026-12-11 (noche, 3) — celular: "Es este" y "Contando de a".** Pedidos nuevos del cliente (mensaje enviado para confirmar): 1) leer números impresos con la cámara (Gemini, PENDIENTE); 2) facturas con código del proveedor (H4 1901) y producto con otro código de barras; 3) cajas/bolsas con una sola etiqueta (preguntado si el código de la caja es distinto al de la unidad). Decidido con el usuario: crear productos o editar códigos del inventario sigue en la PC. HECHO en pruebas: POS **@94** = `pos-80` (= pos-77 + celular-1112): acción `aprender` → hoja nueva **`BD_Celular_Codigos`** en la BD (Proveedor, Codigo_Escaneado, Codigo_Factura, Codigo_Inventario, Descripcion, Unidades, Fecha, Por; no toca el inventario ni "Codigos por proveedor"); `abrir` devuelve `aprendidos` del proveedor. Celular (`bodega/app.js` v2): si el código no está → "Es un producto de esta factura: elegirlo" (toca la línea, cuenta y lo recuerda para ese proveedor) o "No está en la factura: anotarlo"; selector **Contando de a 1 · 6 · 12 · Otro** (cuadro naranja cuando es más de 1; −N deshace). Columna Unidades lista para "caja de 12" recordada (falta la respuesta del cliente). Tests: `test-celular-1112.js` 24, `-aprender` 5, `-pc` 9, `-srv` 7. SUBIDO al servidor 11/12 (deploy --files, sin reinicio; verificado v2).

**2026-12-11 (noche, 2) — celular: lo contado en la TABLA + confirmar de una vez.** El usuario probó (factura 005-002-000009174, puso 10): SÍ se guardó, pero en la tabla no se veía (solo al abrir el producto). Decisión: NO marcarlo como revisado (eso significa stock cargado). POS pruebas **@93** = `pos-79` (= pos-77 + celular-1112 actualizado): en la tabla las filas contadas sin confirmar salen celestes/amarillas con "📱 N" en Llegó y "📱 Contado: completo / faltan X / de más / no llegó · falta confirmar"; si ya se confirmó en la PC con otro número avisa "📱 en el celular contaron N". Franja: "X sin confirmar" + botón **✅ Confirmar lo contado (X)** → panel con resumen (completos / incompletos / de más / no llegaron), local destino y etiqueta → `recepConfirmarContados` (filas como OK a toda la factura: llegó = contado, todo a un local, nota "Contado en el celular por…"; los de 0 = NO LLEGO; luego carga al stock lo que está en el inventario). Tests: `test-celular-1112-pc.js` (9) y `test-celular-1112-srv.js` (7), además de `test-celular-1112.js` (15).

**2026-12-11 (noche) — celular, PASO 2: contar facturas desde el celular (PRUEBAS).** Decisión: el celular CUENTA lo que llegó y NO toca el stock; la computadora confirma y reparte como siempre (así no se reparten unidades a ciegas desde el celular). POS pruebas **@92** = `pos-78` (= pos-77 + `celular-1112.js` con `celular-1112/servidor.js` y `cliente.html`): `doPost` JSON (acciones entrar / facturas / abrir / contar); entrada con la credencial del personal (`validarCredencialPOS`) → sesión firmada HMAC 24 h (secreto en Propiedades del script `CELULAR_SECRETO`); freno de 25 fallos/10 min; hoja nueva `BD_Recepcion_Conteo` en la BD (ID_XML, Linea, Codigo, Descripcion, Cant_Factura, Contado, Actualizado, Por; líneas `X-COD` = escaneado que no está en la factura). Al celular NO llegan costo, precio, stock ni ubicación. `recepAbrir` = `recepAbrirSinCelular_` + `celular` + `celularUrl`. PC: franja "📱 Celular: contados X de Y" con Mandar por WhatsApp / Copiar enlace / Actualizar; en cada producto "📱 Contado en el celular: N de M" y al elegir la opción "¿Cuántas llegaron?" sale con lo contado. Pantalla: `bodega/app.js` + `app.css` + `bodega/pruebas/index.html` (API = POS pruebas): entrar escaneando la credencial, lista de facturas sin revisar, factura con cámara en vivo, +1 por lectura (freno 1,5 s a la misma etiqueta), −1, escribir cantidad, completo/no llegó, pestañas Faltan/Todos/Completos, códigos que no están en la factura, cola en el celular si no hay red (se manda sola). Empareja por código del proveedor, auxiliar, código de inventario y alterno. Tests `out/pos-pruebas-scripts/test-celular-1112.js` (15, jsdom con servidor falso). API probada en vivo (sesión falsa y credencial falsa rechazadas; CORS ok). SUBIDO al servidor 11/12 (deploy --files, Caddy sin reinicio; verificado 200 + camera=(self)). FALTA: probar con una credencial real.

**2026-12-11 (tarde) — celular, PRUEBA 2: cámara fuera de Google, en NUESTRO servidor.** Resultado de la prueba 1 (`out/cliente/diagnosticoandroid.jpeg` y `diagnosticoiphone.jpeg`): A (cámara en vivo) NO abre en ninguno (Android: "Permiso del marco para cámara: NO"; iPhone: NotAllowedError por el contexto) ⇒ dentro de Apps Script no hay cámara en vivo; B (foto) no leyó nada (se pasaba la foto entera de ~4000 px); solo C (escribir) funciona. Decisión: la pantalla del celular va en **https://districauchosvch.com/bodega/** (VPS + Caddy; Apps Script quedará solo como API). Carpeta versionada `bodega/` (index.html = prueba 2 + `lib/html5-qrcode.min.js` local): cámara en vivo con 1920x1080 y enfoque continuo; foto achicada y 6 intentos (entera, centro, franja, girada), lector nativo primero en Android. Caddyfile: `handle_path /bodega/*` desde `/srv/bodega` (montado `./bodega` en docker-compose.prod.yml) con `Permissions-Policy camera=(self)` y noindex; el bloqueo de cámara del resto del sitio ahora va con matcher `@sinBodega`. `deploy.sh --files` sube también `bodega`. OJO: si solo cambia el Caddyfile, después del deploy hay que `docker compose restart caddy` (el archivo montado no se recarga solo). PUBLICADO y verificado (commits a098e25 + siguiente). Detalle menor: en la portada la cabecera Permissions-Policy sale 2 veces (igual valor, inofensivo). RESULTADO (11/12 tarde): la cámara en vivo FUNCIONA (cliente y usuario, varios equipos); la foto lee en casi todos, falla en el iPhone del usuario (sin diagnóstico aún). Siguiente: paso 2, pantalla del celular en /bodega/ conectada al POS.

**2026-12-11 — recibir facturas desde el celular (punto 2), PASO 1: prueba de cámara.** Impresora del cliente: Avicar USA PTL02NL (USB + LAN + WiFi, drivers solo Windows; las 2 imágenes son el mismo modelo) ⇒ imprimir directo desde el celular NO; propuesta: cola de impresión hacia la PC de la sucursal (Chrome con impresión silenciosa). Página de prueba aparte `?page=camara` (`prueba-camara-1112.js`, archivo nuevo `camara.html`): A) cámara en vivo html5-qrcode, B) foto de la etiqueta, C) escribir con letras grandes + diagnóstico. POS pruebas **@91** = `pos-77`. HALLAZGO: el marco que Google pone alrededor de la página NO trae `camera` en su lista `allow` (sí geolocation, clipboard, local-network-access…) ⇒ lo más probable es que A falle y B funcione. Si A falla: escáner en vivo en una página nuestra fuera de Google que devuelve el código a la pantalla del POS, o la app de celular entera en nuestro servidor usando Apps Script como API. Falta: que prueben el link en Android y en iPhone y manden captura del diagnóstico.

**2026-12-11 (mañana) — corregir llegadas ya confirmadas** (pedido `out/cliente/requisitos 2026-12-11.txt` + `1112_punto1nuevo.jpeg`: en "Historial de ajustes" pusieron "incompleto" o 0 en lo que había y luego vieron que sí había). Revisado 11:40: el cliente aún NO creó la v395 (activa @394; HEAD = pos-real-398 sin cambios). Parche `corregir-llegadas-1112.js` (va después de marcas-1112): botón ✏️ Corregir en cada fila del historial; se corrige "llegaron" y "había antes"; el stock se mueve solo por la diferencia con lo confirmado (movimiento AJC AJUSTE↔local); pide credencial (mismo diálogo de Últimos ingresos, validada en el servidor); motivos YA SE REVISÓ BIEN / ERROR AL ESCRIBIR / OTRO; la fila queda con físico/ajuste/motivo recalculados, nota "Corregido … por … (antes: …)" y etiqueta "corregido". Prueba simulada OK (llegaron 2→4 ⇒ +2, fila CONFIRMADO). POS pruebas **@90** = `pos-76`. SUBIDO 11:49 al HEAD del POS real: `out/pos-real-399` = pos-real-398 + corregir-llegadas (verificado igual, 4 archivos). Falta la versión del cliente (395) y verificarla contra pos-real-399.

**2026-12-11 — marca según el proveedor** (pedido del cliente con captura `out/cliente/1112_punto1.jpeg`: hoy escriben la marca a mano al inicio de cada descripción). Revisado 11/12: el cliente aún NO creó la v395 (HEAD = pos-real-397 sin cambios). Parche `marcas-1112.js` (va después de etiquetas-inicio-1012): etiqueta 🏭 MARCA al lado de "Clase X" en el buscador y búsqueda por marca ("banda dayco"); marcas desde la columna H PROVEEDOR de 'Codigos Existentes' (leída al momento) + 'Codigos por proveedor' (si se compró a 2 proveedores salen las 2); tabla en hoja nueva del POS "Marcas por proveedor" (parte del nombre → marca; se crea sola con DAVIL→DONGIL, REMICA→DAYCO, ECUAMANGUERA→INR; el cliente puede agregar filas). Con datos reales: 2.330 productos con marca (INR 1.580, DONGIL 483, DAYCO 240); 863 descripciones ya traen la marca escrita. POS pruebas **@89** = `pos-75` (verificado). SUBIDO al HEAD del POS real junto con la corrección del cupo: `out/pos-real-398` = pos-real-397 + marcas-1112 (verificado igual; implementación activa sigue @394). Falta: la versión del cliente (será 395, trae cupo + marca) y verificarla contra pos-real-398.

**2026-12-10 noche — etiquetas en el ORDEN DE LA FACTURA** (pedido del cliente): rcEtqOrdenFactura() en etiquetas-inicio-1012.js ordena las 3 listas (toda la factura, nuevos y Etiquetas Districauchos) como se ve la factura en pantalla (rcItemsEnOrden: XML o por código según el proveedor); lo que no está en la factura va al final. Tests 16. POS pruebas @87 = `pos-73`; `out/pos-real-396` (= 395 + orden; Código.js igual) cliente creó la **v394** = pos-real-396, VERIFICADA.

**2026-12-10 noche — etiquetas de los productos NUEVOS** (cliente: "plantilla con todos los nuevos, abajo las coincidencias, y imprimir las etiquetas de todos los nuevos"): la plantilla YA existía (📋 Productos sin inventario: coincidencias + Es este + crear marcados). Se agregó en etiquetas-inicio-1012.js: al crear ahí, arriba sale "🏷️ Imprimir sus etiquetas" solo con los recién creados (cantidad de la factura). Tests 13. POS pruebas @86 = `pos-72`; `out/pos-real-395` = 393 + etiquetas-inicio completo, SUBIDO al HEAD del POS real y verificado (reemplaza a 394). El cliente creó la **v393** = `out/pos-real-395`, VERIFICADA (10/12 noche). POS y Gestor (v54) ya cuentan el cupo igual (opción B).

**2026-12-10 noche — 2 pedidos de etiquetas** (`etiquetas-inicio-1012.js`, va después de ocultar-1012; tests `test-etiquetas-inicio-1012.js` 9):
1) botón "🏷️ Etiquetas de toda la factura (antes de revisar)" en la factura abierta sin terminar: todos los productos que ya están en el
inventario con la cantidad de la factura (junta líneas repetidas, omite "no es producto", avisa los que faltan en el inventario y los sin precio);
2) etiqueta 38x25 con descripción larga (C6093 = 8808988918933 BANDA 17370 DONGIL…): antes se cortaba la primera línea; ahora queda arriba y
termina en "…". POS pruebas @85 = `pos-71`, verificado. `out/pos-real-394` = pos-real-393 + este parche, SUBIDO al HEAD del POS real y verificado (reemplaza al 393, que el cliente nunca versionó). Falta que el cliente cree la versión (será la 393 en número) y verificarla contra pos-real-394.
OJO: al 10/12 el cliente todavía NO creó la versión 393 (activa sigue 392; HEAD tiene la 393).

**2026-12-10 noche — SUBIDO al HEAD del POS real `out/pos-real-393`** (HEAD antes = 392 sin cambios del cliente; verificado). Falta que el cliente cree la versión (será 393) y verificarla. Gestor real **v54** = `out/gestor-real-56` (opción B + campo "📦 Llegó la mercadería") PUBLICADO y verificado (volver atrás: deploy -V 53).

**2026-12-10 noche — "🙈 No es mercadería" también desde el POS** (pedido del usuario: cuando la persona del Gestor tiene días libres, el
del POS lo hace). `ocultar-1012.js` (va después de cupo-1012): en la lista de 📬 Recepción cada factura del correo/papel que la bodega no
empezó y no está registrada tiene 🙈 → "Ocultar solo esta" / "Ocultar esta y las siguientes de esta empresa"; botón "🙈 Ocultas" para volver
a mostrar (también la empresa). Escribe en las MISMAS hojas que el Gestor: BD_Facturas_XML estado "OCULTA (no es mercadería)" + nota con el
cajero; clave a BD_Correo_XML_Omitidos (sale de la bandeja del Gestor); RUC a BD_Correo_XML_Empresas_Omitidas (las nuevas no entran).
No deja si la bodega ya empezó o si ya está en el Gestor; pide nombre de cajero. Además: chip "¿servicio?" si todos los productos parecen
servicios, y "📭 Cuenta en el cupo desde que la empiecen a revisar" en las del correo (no en papel/foto). Tests `test-ocultar-1012.js` (7).
POS pruebas @84 = `pos-70` (= pos-63 + pedidos-1012 + cupo-1012 + ocultar-1012), verificado. Candidato real `out/pos-real-393` = v391 del
cliente + los 3 parches (el Gestor no cambia: `out/gestor-real-56`). `test-facturas-por-mes.js` fallaba por la PRUEBA, no por el código: desde la v389 del cliente recepItemsDeFila_ llama a recepItemsDeFilaSinLimpiar_ y la prueba no la cargaba; corregida, pasa en 392, 393 y pos-70.

**2026-12-10 noche — OPCIÓN B del cliente: cupo y plazo de crédito desde que LLEGA LA MERCADERÍA.** Respuesta del cliente: "cuenta en la
fecha que llega la mercadería… a veces la mandan por correo antes, pero se empieza a contar tanto el tiempo de crédito como en el cupo apenas
llegue". Llegada = primer día en que la bodega revisó la factura en el POS (BD_Recepcion_Facturas col I); papel/foto = día en que se ingresó
(BD_Facturas_XML N, con O = PAPEL/FOTO). Del correo sin revisar = **POR_LLEGAR**: se muestra aparte ("📭 por llegar") y NO cuenta.
Gestor: campo nuevo **"📦 Llegó la mercadería"** en el formulario; al pasar del correo/papel/foto se llena solo (`xmlLlegadaMercaderia`), el
vencimiento = llegada + plazo (proveedor o XML) y el mes/año guardados = los de la llegada; si la bodega no la revisó, avisa y queda vacío
(como antes: emisión). Pruebas: POS @83 = `pos-69`, Gestor @71 = `gestor-pruebas-65` (verificados); tests `test-cupo-1012.js` (10) y
`test-fix30-form.js` (6). Candidatos SIN subir: `out/pos-real-393` (v391 del cliente + pedidos-1012 + cupo-1012) y `out/gestor-real-56`.
Real de hoy con la regla B: gastado dic $15.472,03 (antes $16.444,69); Autoradiador $972,66 queda "por llegar". ACONTPLUS y PARRA CORREA
(servicios, POR REVISAR desde nov) también salen "por llegar": conviene ocultarlas en el Gestor (🙈). Riesgo avisado: si la bodega tarda en
revisar, el cupo y el plazo se atrasan con ella.

**2026-12-10 noche — Reclamo del cliente "la Ecuamanguera de 9000 es de diciembre".** Revisado en solo lectura (cuenta de servicio, scope readonly):
FAC-1796143345124 Ecuamanguera 005-002-000008896, $9.099,43, emitida 30/11, registrada en BD_Facturas como **DICIEMBRE**, así que SÍ cuenta en el
cupo de diciembre. Cupo dic = 45 % × nov $25.366,91 = $11.415,11; gastado $16.444,69 (registradas $14.478,30 + correo sin registrar $2.079,69
− devoluciones $111,80 − faltantes $1,50) → **excedido $5.029,58**. Regla aclarada por el cliente: "todas las facturas que ENTRAN en un mes" →
`cupo-comun.js` ahora usa el mes en que llegó el correo (Nota "Llegó por correo el …") o el día en que se ingresó (papel/foto), no la emisión.
En pruebas: POS @82 = `pos-68`, Gestor @70 = `gestor-pruebas-64`; candidatos `out/pos-real-393` (v391 + parches = 392 + esta regla) y
`out/gestor-real-56`, SIN subir (esperan "publica"). Con los datos de hoy no cambia ningún número.

**2026-12-10 noche — PUBLICADO (con "publica" del usuario).** Gestor real **v53** = `out/gestor-real-55` (54 + fix30), verificado con pull.
POS real: el cliente había creado una **v391 propia** (fiados/trazabilidad, solo ventas.html; respaldo `out/respaldos-pos-real/v391`), así que se
rearmó `out/pos-real-392` = v391 + pedidos-1012 + cupo-1012 y se subió a HEAD (verificado). El cliente creó la **v392** y se verificó igual
a `out/pos-real-392` (los 4 archivos). Al crearla, el cupo del POS y del Gestor ya calcula igual.

**2026-12-10 tarde — Refinado (pedido del usuario: pantallas lentas, valores que no se actualizan, correos que no son factura).**
Cambios dentro de los mismos parches (aún no publicados en real): POS @81, Gestor @69; candidatos rearmados `pos-real-391` y `gestor-real-55`.
- Llegadas: al ✔ la tarjeta se cierra al instante y se sigue escaneando; lo confirmado se guarda en cola (fila amarilla "⏳ guardando",
  varios en un solo envío; si el grupo falla, se reintenta de uno en uno y solo el que falla vuelve a quedar editable).
- Cupo POS: ventas del mes anterior en caché 30 min (antes cada carga cambiaba Totales!B2 y esperaba 2 recálculos); se refresca solo
  al abrir el detalle, al cerrar Recepción o Devoluciones, al volver a la pestaña (>5 min) y cada 10 min; aviso si falla lo del correo.
- Cupo común: fechas que la hoja convirtió en fecha se leen en la zona de la hoja (el día 1 podía caer en el mes anterior).
- Correo: retenciones, guías y NOTAS DE CRÉDITO no entran (se cuentan como "no es factura"; la NC se registra a mano con Subir XML).
  Facturas de servicios (luz, internet, Datafast) SÍ entran y cuentan en el cupo hasta marcarlas 🙈 en el Gestor; ocultar la empresa
  evita las siguientes. El modal del cupo lo explica.

**2026-12-10 — Pedidos del cliente (`out/cliente/requisitos 2026-12-10.txt`, `1012_punto1/2/2A/2B.jpeg`) + etiquetas — POS pruebas @78 = `pos-64`
(= pos-63 + `pedidos-1012.js`); candidato real `out/pos-real-391` (= v390 + pedidos-1012).** Tests `test-pedidos-1012.js <carpeta> <jsdom>`
(9 servidor + 11 pantalla con jsdom instalado en el scratchpad `domlib`).
- 1) Llegadas: se confirma SIN ubicación (antes la pedían la pantalla y `trasConfirmar`). Lo confirmado sin ubicación sale en
  "📍 Ubicaciones pendientes (N)" (`trasUbicPendientes`, 120 días, solo si el inventario del local sigue sin ubicación) →
  `trasGuardarUbicaciones` (col G del inventario + Consolidado + columna Ubicacion del historial).
- 2) Cada ✔ hacía `trasVerPendientes()` (leer todo y redibujar). Ahora solo esa fila se pone verde; la orden completa muestra
  "✅ Completa"; contador "Revisados N de M"; `posRefrescarInventario` una vez, 6 s después del último ✔; ↻ Actualizar a mano.
- 2A/2B) Barra de escanear como en la recepción (código, alternos J/L/M de "Codigos existentes" que ahora trae
  `trasPendientes`, sin signos, o descripción) → tarjeta con "¿Cuántas llegaron?" (Enter) "¿Cuántas había antes?" (Enter =
  confirmar) y ubicación opcional. **Opción A elegida por el cliente:** dos cantidades. Lo que llegó distinto de lo enviado
  ajusta solo con motivo LLEGÓ INCOMPLETO / LLEGÓ DE MÁS y nota "Envío: mandaron X, llegaron Y"; solo el descuadre de lo que
  ya había pide motivo. La pantalla vieja (solo `fisico`) sigue aceptada por el servidor.
- **@79 = `pos-65` (= pos-63 + pedidos-1012 nuevo):** etiqueta 38 × 25 con **logo completo arriba** (opción B, elegida 10/12; la del cliente, logo entre código y precio, dejaba solo el carrito y cortaba los códigos largos: `out/capturas/1012-etiquetas-38x25-opciones.png`). `RC_ETQ3825_LOGO` = 'ARRIBA' | 'MEDIO' | 'SIN'. El ajuste en la ventana mide el código (ancho) y la descripción (hasta 3 líneas, mín. 6 pt). Barras de 6,4 mm de alto. Vista previa: scratchpad `vista-etq.js` + Chrome headless (sin `zoom` de CSS: altera las medidas).
- 3) Etiquetas (pedido por WhatsApp, no en el txt): el rollo es **38 × 25 mm (P1604I)** y la "pequeña" era 50 × 40 → la
  impresora la achicaba. Nuevo tamaño 38 × 25 (por defecto, se recuerda en localStorage `dcEtqTam`): sin logo, código corto
  y precio en clave arriba (hasta 15 pt), descripción 2 líneas, barras con módulo exacto 0,375/0,25 mm (3/2 puntos a 203 ppp).
  Al imprimir: papel 38 × 25, márgenes Ninguno, escala 100 %. Falta: foto de una etiqueta impresa para ajustar.
- Pendiente propuesto (sin respuesta): "Subir XML" en Factura en papel + aviso cuando la clave tiene más de ~50 días.
- Armar el POS de pruebas desde el real ya NO funciona con `armar-pos-pruebas.js` (el cliente cambió fbRequest en la v389).

**2026-12-08 — Pedidos del cliente (`out/cliente/requisitos 2026-12-08.txt`, `812_punto1-7.jpeg`).** POS real **v384** creada por
Chris: bajada y comparada, igual a `out/pos-real-384`. Los 7 puntos y su causa:
1) etiqueta con el código largo en productos recién creados → `recepCrearProducto_` devolvía el producto sin su código corto
   (col J de "Codigos existentes", la llena la hoja: C9336…); 2) crear un producto tarda ~15 s (registrarNuevoProductoGlobal
   celda por celda + 2 libros + Consolidado + recarga de la factura; el masivo ya escribe en bloque); 3) WhatsApp de "poner en
   0" más corto, solo con el código corto (respuesta del cliente); 4) precio sugerido al dólar de arriba (17.05/17.58 → 18);
   5) el OEM no se pegaba: solo se copiaba del mismo producto de otro proveedor; el auxiliar de la factura es OEM de verdad en
   Cerón y Magiaty (medido: 16 de 18 y 16 de 21 iguales al OEM del inventario), no en Jaroma (número interno) ni bandas;
   6) "Terminar revisión" lento; 7) Tabiazo 1 en la barra con 2 repartidos: col W "Reposicion" de InventarioTabiazo = −1 en
   1180.03115'MGP (M = J + W + X + R) — sospecha: la unidad repartida a Bodega se descuenta de Tabiazo; y dos "Bodega": el
   cliente quiere solo "Bodega (X Mayor)" (unir con lista previa + respaldo, solo con su OK).
- **1.ª tanda en POS pruebas @52 = `pos-45` = pos-44 + `mejoras-0812.js`:** puntos 4 (también menos de $3: 2.10 → 3, dicho
  por el cliente; excepto cuando se copia el precio de otro producto: "el mismo precio" por OEM o "como X"), 3, 1 y 5 (el
  auxiliar se guarda como OEM de **todos** los proveedores, pedido del cliente 08/12, salvo si es igual al código).
  **Arreglo:** codigo-base.js (ya en v384) declaró otra `recepMismoProveedor_(p, ctx)` con el mismo nombre y pisó la del
  precio sugerido → en el real el precio "como el del mismo proveedor" y "margen del proveedor" no salen (cae a costo × 2.1);
  renombrada a `recepEsDelProveedorFac_`. `test-mejoras-0812.js` 13 bien + todas las anteriores (recepción 52 de nuevo).
- **Puntos 2 y 6 (velocidad) en POS pruebas @55 = `pos-46` = pos-45 + `rapido-0812.js`.** Medido con `tiempos-pruebas.js`
  (SOLO pruebas: botón ⏱; build `pos-46t`, @54). Causa: cada lectura de "Codigos existentes" DESPUÉS de escribir espera que
  la hoja recalcule (col K "códigos repetidos" = CONTAR.SI de ~9300 contra ~9300). Crear producto: **34 s (hasta 77 s) →
  12.9 s**: se lee todo antes, se escribe la fila completa de una vez en los 2 archivos (sin registrarNuevoProductoGlobal),
  enlace al proveedor antes de escribir, proveedor válido en caché 6 h, el código corto (C####) lo pide la pantalla aparte
  (`recepAlternoDe`), la factura solo se recarga si ya estaba RECIBIDA; si el código ya está a medias en algún archivo usa
  el camino anterior. Terminar: **11 s + 5.6 s de recarga → 10.5 s** y el resumen sale enseguida (la recarga va detrás);
  Maestro Bodega se lee antes de escribir el historial; marcas Q:R por bloques; Consolidado leído de una vez (queda
  ~4.5 s en sus escrituras celda por celda). `test-rapido-0812.js` 8 bien + todas las anteriores.
  **Fórmula K más rápida** probada en la copia de pruebas (luego devuelta a la original para medir solo el código):
  `=LET(q, QUERY(FILTER(TO_TEXT(A7:A13001), A7:A13001<>""), "select Col1, count(Col1) group by Col1 label count(Col1) ''", 0), FILTER(INDEX(q,,1), INDEX(q,,2)>1))`
  — **aplicada en el real el 08/12 por el usuario (con OK del cliente), versión que limpia espacios/mayúsculas:**
  `=LET(q, QUERY(FILTER(UPPER(TRIM(TO_TEXT(A7:A13002))), TRIM(TO_TEXT(A7:A13002))<>""), "select Col1, count(Col1) group by Col1 label count(Col1) ''", 0), FILTER(INDEX(q,,1), INDEX(q,,2)>1))`
  Verificada en solo lectura: 58 repetidos (antes 53, con falsos como "nulo" y 74130790858/074130790858, y sin ver los que
  difieren por espacios: AM3825 ×3, 24180M, 54560'8H300). Fórmula vieja: `=UNIQUE(FILTER(A7:A13002, COUNTIF(A7:A13002,A7:A13002)>1))`.
  K6068 tiene una celda suelta con espacios (ya estaba antes). Al publicar: pos-real-384 +
  mejoras-0812.js + rapido-0812.js.
- **Punto 7, diagnóstico (solo lectura, 08/12):** InventarioTabiazo M = J + W + X + R. **W "Reposicion"** (valores fijos, no
  los escribe el POS; 440 de 514 coinciden con −(enviado por Tabiazo en "Historico de reposiciones", archivo 1U7Q…)) y
  **R "TRANSFERENCIAS"** (Maestro Bodega "Neto Tabiazo", del "Historial de transferencias") cuentan **las mismas
  reposiciones REP-…** desde sept. → se restan 2 veces: 45 envíos, 58 unidades (lista en `out/cliente/punto7-dobles-reposicion.txt`).
  1180.03115'MGP: REP-AD91B473 (22/10, 1 a Cusubamba) en W y en R → Tabiazo 1 en vez de 2; además TR-291917 un minuto
  después (otra unidad a Cusubamba: ¿duplicado?). Falta saber quién llena W (preguntar a Chris/cliente).
  **Dos bodegas:** "BODEGA" = Bodega Central fija en el POS (stock en Maestro Bodega col C: 22 productos, 179 u; reparto de
  la recepción usa 'Bodega'); "BODEGA (X MAYOR)" = local de Firebase con su POS (4 movimientos). Plan: recepción y traslados
  a "Bodega (X Mayor)", pasar las 179 u con traslados registrados (lista + OK del cliente), quitar "Bodega Central".
  Cliente: "poner en 0" era para esto → no aplica: `trasRegistrarEnvio_` excluye PROVEEDOR→TABIAZO (la matriz no se pone
  en 0) y el −1 venía del doble conteo (en los otros 44 productos Tabiazo no está en negativo, solo con menos stock).
  Mensaje enviado 08/12 (quién llena W, ¿poner en 0 también en Tabiazo?, ¿cuántas hay en Cusubamba?). Esperando respuesta.
  **Respuesta del cliente:** W la llena "el sistema de reposición del POS" → es W1 = IMPORTRANGE(archivo de reposiciones
  1U7Q…, "Inventario Tabiazo!U:U"); U7 (igual en las 3 pestañas) = recibido − enviado del "Historico de reposiciones"
  (col G, sin mirar estado). Desde la fila **1032** (18/09/2026) toda reposición enviada está también en el Historial de
  transferencias (R) → doble conteo en los 3 locales: Tabiazo −60 u (46 productos), Maldonado +52 (39), Cusubamba +8 (7)
  (incluye la fila 1037, REP-365D61F4 "EN CAMINO" desde 21/09). Arreglo: U7 solo hasta la fila 1031 →
  `out/cliente/punto7-formulas-columna-W.txt`; lista por producto en `out/cliente/punto7-arreglo-columna-W.txt`. Lo cambia
  el usuario/cliente (hoja del cliente). Ojo: no ordenar ni borrar filas de "Historico de reposiciones".
  **Bodegas: OK del cliente** para dejar solo "Bodega (X Mayor)" (local de Firebase) y eliminar la Bodega Central.
  Nota: "BODEGA" en reposiciones = "Solicitar a Bodega Central / Proveedor" (línea `destinoUpperCase !== "BODEGA"`): no
  quitarla a ciegas. Otra función pública peligrosa: `ajustarStockProductoFirebase(local, código, delta)`.
  **Cliente 08/12:** OK al arreglo de W; REP-365D61F4 (fila 1037, 2 × 23502M a Maldonado) SÍ llegó → la fórmula cuenta
  filas 2-1031 + fila 1037 (`punto7-formulas-columna-W.txt`); cambio esperado: Tabiazo +58 (45), Maldonado −50 (38),
  Cusubamba −8 (7). Foto de antes: scratchpad `lector/ru_antes_*.json`. Bodega: lo de la Bodega Central NO está contado
  en X Mayor → hay que traspasarlo. **Corrección:** el stock real de la Bodega Central es Maestro Bodega col H = C (traslados)
  + G (stock inicial) = **6.385 u en 244 productos** (no 179/22) → `out/cliente/punto7-bodega-central-a-xmayor.txt`,
  pedir confirmación al cliente antes de mover. Plan del parche (pruebas): recepción/traslados/correcciones de "Bodega"
  → X Mayor (Historial + Firebase locales_data/{clave}/inventario), quitar "Bodega Central" de las listas, reposición
  "Solicitar a proveedor", migración solo desde el editor (Session.getActiveUser) y una sola vez.
  **Cliente confirmó** pasar las 6.385 u (244 productos, inicial + traslados) a X Mayor: no están contadas allá.
  **Hecho en pruebas @57 = `pos-48` = pos-46 + `bodega-xmayor.js` + `seguridad-0812.js`.** Recepción ("Bodega"), ajustes y
  correcciones (trasMover_) → historial "BODEGA (X MAYOR)" + stock en Firebase (una sola escritura PATCH por llamada);
  col O del Consolidado ya no se toca; "Últimos ingresos" muestra X Mayor en la columna BODEGA; el stock "Bodega" de la
  recepción es el de X Mayor; sin "Bodega Central" en Traslados ni en la tarjeta; Reposición "Solicitar a proveedor".
  Migración: `bodegaUnirVistaPrevia()` / `bodegaUnirAplicar()` solo desde el editor (getActiveUser = dueño), una vez
  (Script Properties BODEGA_UNIDA_*), Firebase primero y luego historial BXM-… (BODEGA → X MAYOR, anota lo que X Mayor
  tenía) y col O en 0. `test-bodega-xmayor.js` 12 bien (hojas y Firebase simulados).
  **Candidato real** (`out/pos-pruebas-scripts/.real-cand`) = pos-real-384 + mejoras-0812 + rapido-0812 + bodega-xmayor +
  seguridad-0812: aplica limpio; todas las pruebas bien. Al publicar: push a HEAD, Chris crea versión, y después alguien con
  el editor del POS real corre bodegaUnirVistaPrevia → revisar → bodegaUnirAplicar.
  **Fórmulas W aplicadas por el usuario (08/12) y verificadas en solo lectura:** las 3 U7 iguales a la guía (Sheets acorta
  G$1037:G$1037 a G$1037); cambios exactos: Tabiazo 46 filas +59 (45 productos +58; el código 50 está 2 veces en el
  inventario), Maldonado 39 filas −51 (38 productos −50, mismo motivo), Cusubamba 7 −8; nada más cambió, sin errores.
  1180.03115'MGP en Tabiazo: M = 2 (antes 1), W = 0. Punto 7 parte A cerrado.
  **Revisión completa (08/12) antes de publicar, corregido en los parches:** (1) el reparto leía TODO el inventario de X Mayor
  en Firebase en cada consulta → ahora pide solo sus productos (hasta 12) en paralelo (fetchAll); "poner en 0" no consulta
  Firebase; (2) ajustes/correcciones cambiaban Firebase ANTES del historial → ahora después (si el historial falla no se suma);
  (3) producto nuevo: proveedor en MAYÚSCULAS en Consolidado y Firebase, como antes. Comprobado sin cambios: columnas de "crear
  producto" iguales al código original; Maestro Bodega C solo cuenta origen "BODEGA" → la migración deja H = 0 sin doble
  conteo; "Solicitar a proveedor" (value BODEGA) sigue yendo a proveedores; las pantallas compilan. Pruebas: bodega 17,
  seguridad 7 y todas las anteriores bien. **POS pruebas @60 = `pos-50`** (pos-45 + rapido + bodega + seguridad).
  Pendiente menor: si Firebase falla, el stock de X Mayor no se suma y solo queda en el registro (no se avisa en pantalla).
- **Pedidos 08/12, 2.ª tanda (8-11)** (`out/cliente/requisitos 2026-12-08 dos.txt` + fotos 812_punto*): llegaron SIN haber
  probado aún las etiquetas nuevas (el cliente imprime con SU app de Etiquetas, en el diálogo con escala personalizada 62 %,
  que achica todo). **Hecho en POS pruebas @60 = `pos-50`** (pos-45 + rapido + bodega + `pedidos-0812b.js` + seguridad):
  8) etiqueta: código de barras Code 128 propio en SVG nítido (sin quickchart; pares de números en modo C; margen de 10
     módulos), barras 14 mm (antes 11) en la pequeña y 19 mm en la grande, código corto C#### en las barras, descripción
     9.5-6.5 pt según largo (antes 6.5 fijo) y se achica sola al imprimir si no cabe; 9) "Unidades de este producto en cada
     local": primero ESTE producto (si es nuevo, 0 en todos), los del mismo OEM aparte como "parecidos, no se suman", sin
     Total; en el reparto solo "tiene N"; y al crear/enlazar el producto se vuelve a pedir su stock (antes quedaba el de antes:
     por eso H3-404 no salía en la tabla); 10) producto nuevo: costo de la factura y precio sugerido en recuadros grandes,
     precio de venta 22 px; 11) "☑️ Ya revisado" (estado YA INGRESADO): recibido completo, sin stock, sin etiqueta, sin
     crédito; en la tarjeta, en la tabla de sin inventario y "Marcar varios como ya revisados" en la lista (todos/ninguno).
  Pruebas: `test-pedidos-0812b.js` 12 de pantalla (incl. decodificar el código de barras) + 7 del servidor + toda la cadena.
  Candidato real = pos-real-384 + mejoras + rapido + bodega + pedidos-0812b + pedidos-0812c + seguridad (aplica limpio, todo bien).
- **Orden del PDF y totales (08/12, factura AUTORADIADOR 008-101-000168560, 74 productos)**: la recepción ordenaba siempre por
  código (fix20, hecho para Dávila); el PDF de Autoradiador sigue el orden del XML. `pedidos-0812d.js` (después de 0812c, antes de
  seguridad): "Orden: como viene la factura | por código" guardado POR PROVEEDOR en Script Properties (RECEP_ORDEN_<prov>;
  Dávila empieza por código, el resto como la factura) y al final de la tabla el bloque del Gestor: subtotal sin impuestos,
  descuento, IVA (= total − subtotal, cuadra con el PDF) y TOTAL. 6 pruebas (`test-pedidos-0812d.js`). **POS pruebas @62 =
  `pos-52`**. Candidato real: ver círculos rojos (386 = 385 + 0812d + 0812e).
- **Propuestas enviadas al cliente (09/12):** (1) plan contra duplicados (control único al crear —
  `registrarNuevoProductoGlobal` solo revisa el código exacto—, códigos conocidos, cola de revisión, IA de ayudante,
  limpieza y tablero); (2) **migración a base de datos real** (PostgreSQL/Supabase, 5 etapas, 2-3 meses, $0-25/mes; PDF
  en `out/cliente/`); se pide aprobar etapas 0 y 1. Pendiente aparte: facturas que llegan solo en papel → probar
  la clave de acceso del SRI (49 dígitos) antes que IA con fotos.
- **POS real v388 ACTIVA (09/12)**: el cliente creó 386, 387 y 388 con la cuenta de Chris; `clasp pull --versionNumber 388` =
  `out/pos-real-387` (los 4 archivos iguales). Los números de Google ya no coinciden con nuestras carpetas: el candidato
  siguiente se renombró `out/pos-real-388` → `out/pos-real-389`. Sigue pendiente la unión de bodega (historial protegido).
- **FACTURAS EN PAPEL, parte 2: FOTO (09/12 noche) — POS pruebas @74 = `pos-62` (= pos-61 + `foto-0912.js`, va después de papel)**.
  📷 Ingresar con foto (desde 🧾 Factura en papel y desde el aviso "el SRI no la tiene"): hasta 6 fotos o PDF, achicadas en el
  navegador (2000 px, JPEG 0,85) → 🤖 Leer con IA (`recepFotoLeer`: Gemini REST generateContent, clave `GEMINI_API_KEY` en
  Propiedades y en cabecera x-goog-api-key, modelo `GEMINI_MODELO` o gemini-2.5-flash, temperatura 0, JSON con esquema fijo;
  proveedor por RUC o nombre del Gestor; si lee una clave de acceso válida ofrece ir al SRI) o ✍️ Escribir a mano → revisión
  (foto al lado, todo editable, dudosos en amarillo con 2.º clic, cant × precio, IVA 15 % opcional, cuadre con el total del papel o
  "Revisé y está bien así") → `recepFotoGuardar`: fotos a Drive `Facturas_Papel_Fotos` (cuenta del POS), fila en BD_Facturas_XML
  sin clave ni ID_Registro, POR REVISAR, Registrado_Por = FOTO, URL_XML = enlaces; sin número → SN-AAAAMMDD-xxxx; no duplica
  mismo proveedor + número. `fotoProbarIA()` desde el editor revisa la clave y lista modelos flash. Sin permisos nuevos.
  Tests `test-foto-0912.js` (13). **Falta:** clave de Gemini (la crea el usuario con districauchos7, el cliente pone la tarjeta;
  alerta $5; clave limitada a Generative Language API), probar con fotos reales, y el Gestor para estos documentos (no tienen
  XML: mostrarlos y registrarlos con guardarFactura ligando la fila).
  **09/12 18:20: clave de Gemini PUESTA** en POS pruebas (alerta de presupuesto $10, clave solo Gemini API). POS pruebas @77 =
  `pos-63` (= pos-62 + `foto-ia-prueba.js`: funciones de editor `fotoPrueba*` que leen la carpeta de Drive `Pruebas_IA_Facturas`
  y anotan lo leído + tokens; recepFotoLeer anota tokens en el registro). gemini-2.5-flash ya NO existe para cuentas nuevas.
  Comparación con las 5 fotos (resultados en out/cliente/prueba *.txt): 3.5-flash-lite rápido pero INVENTÓ un total ($236,42 en
  la GAMA 986 que no muestra totales) y no vio la clave → descartado. 3.8-flash normal: bien pero 8-45 s y ~2,6 ¢/doc. 3.8-flash
  con pensar bajo: igual de bien, 4-14 s, ~1 ¢/doc → ELEGIDO (FOTO_MODELO_DEFECTO = gemini-3.8-flash, thinkingLevel 'low';
  propiedades opcionales GEMINI_MODELO / GEMINI_PENSAR). Errores que quedan, todos visibles en la revisión: año a mano
  2026→2024 (Autovinchas), letra a mano de la proforma (marcada dudosa).
  **Gestor para los documentos con foto (09/12 noche): Gestor pruebas @65 = `out/gestor-pruebas-60` (= 59 + `fix28-foto.js`).**
  Salen en "📬 Facturas del correo" (📷, con enlaces a las fotos, armados como un XML). ➡️ Pasar al formulario → guardarFactura
  (FAC si es FACTURA, DOC si nota de venta/orden/proforma; sin N° → S/N) por `registrarFacturaFoto` → completa la MISMA fila
  (ID_Registro) + xmlLigarRecepcion_ (faltantes/devoluciones de bodega). 🔗 `vincularFotoAFactura` si ya estaba digitada.
  🙈 `xmlOmitirFoto` → OCULTA (solo si la bodega no la trabajó). Tests `test-fix28-foto.js` (10).
  Candidatos reales listos: `out/pos-real-390` (= 389 + foto-0912, SIN las funciones fotoPrueba*) y `out/gestor-real-53`
  (= 52 + fix28). Al publicar el POS real: la GEMINI_API_KEY hay que ponerla también en Propiedades del script del POS REAL.
  **Leer con IA también en el Gestor (pedido del cliente, 09/12 noche): Gestor pruebas @67 = `out/gestor-pruebas-61` (= 60 +
  `fix29-gestor-ia.js`).** Botón "📷 Leer factura en papel con IA" en INGRESAR NUEVA FACTURA → fotos → Gemini (mismas instrucciones
  y esquema que el POS, copiados de foto-0912.js al armar) → revisión (foto al lado, editable, cuadre) → ➡️ formulario de siempre →
  💾 `registrarFacturaFotoNueva`: factura con las fotos como evidencia + fila `XML-…-G` en BD_Facturas_XML YA registrada, POR
  REVISAR, con productos → la bodega la ve en la recepción. Bloquea duplicados (en el POS/correo, registrada o digitada a mano).
  Tests `test-fix29-gestor-ia.js` (8). Necesita GEMINI_API_KEY en Propiedades del script DEL GESTOR (pruebas y, al publicar, real).
  Candidato real: `out/gestor-real-54` (= 53 + fix29).
  **PUBLICADO 09/12 ~20:20 (el usuario dijo "vamos subiendo"):** Gestor real **v52** = `out/gestor-real-54` (51 + fix27 + fix28
  + fix29; HEAD era = v51, respaldo `out/respaldos-gestor-real/head-2026-12-09`). POS real: la activa era **v389 HECHA POR EL
  CLIENTE/CHRIS** (cambios propios: créditos/fiados, fbGet públicos, idTransaccion; respaldo `out/respaldos-pos-real/v389` y
  `head-2026-12-09`). `out/pos-real-390` se rehízo = v389 + pedidos-0912a + papel-0912 + foto-0912 (mismos cambios que antes,
  sobre la base de ellos) y se subió a HEAD (verificado). FALTA: que el cliente cree la versión (será la 390) y verificarla;
  GEMINI_API_KEY: YA PUESTA por el usuario en POS y Gestor (pruebas y reales), 09/12 noche.
- **FACTURAS EN PAPEL, parte 1: clave de acceso (09/12 tarde)**. Pedido del cliente antes de la migración a BD. Decisión del
  cliente: todo documento que llega con la mercadería cuenta como factura; lo del SRI lo ve otro departamento (sin alerta roja).
  5 fotos de ejemplo (`out/cliente/912_ejfactura1-5.jpeg`): 3 RIDE con clave (Gama 994 sí está en el SRI; Gama 986 del 01/10 y
  P&V 3565 del 17/08: el SRI responde 0 comprobantes) + 2 a mano (orden de trabajo Autovinchas, proforma). La clave de
  ECUAMANGUERAS que se probó antes era una NOTA DE CRÉDITO (tipo 04).
  - POS `papel-0912.js` (va después de 0912a; independiente de bodega-completar/seguridad): botón 🧾 Factura en papel en
    Facturas del correo → escanear el código de barras o escribir la clave (49 números, dígito verificador) → si ya está, abrirla;
    si no, servicio público del SRI `AutorizacionComprobantesOffline` (UrlFetchApp, sin permisos nuevos) → resumen → ✅ Ingresar:
    fila en BD_Facturas_XML igual a una del correo (sin ID_Registro, POR REVISAR, Registrado_Por = PAPEL, nota con quién/local) +
    XML del SRI en hoja nueva `BD_Facturas_Papel` (trozos desde la col E) → abre la revisión de siempre. Lista: "🧾 Llegó en papel".
    Si el SRI no la tiene: aviso gris con RUC/N°/fecha de la clave. Notas de crédito/retenciones: rechazadas con su motivo.
  - Gestor `fix27-papel.js` (después de fix26): `xmlBandejaCorreo` = la del correo (renombrada `xmlBandejaCorreoSoloCorreo_`) +
    las de papel sin registrar (`xmlPapelPendientes_`, XML desde BD_Facturas_Papel, sin volver al SRI); una sola vez si también
    llegó por correo; registrar/vincular/ocultar como siempre (completa la misma fila).
  - Pruebas: `test-papel-0912.js` (12, con respuestas reales del SRI en `papel-fx/`) y `test-fix27-papel.js` (5, incluye el lector
    de la pantalla del Gestor). Falta: probar en vivo (POS @73 / Gestor @64) que Apps Script llega al SRI; parte 2 = foto con IA
    (Gemini, clave de API del cliente en Propiedades del script) para las de a mano y las que el SRI no tiene.
- **bodegaUnirCompletar con la cuenta de Chris (09/12 12:27)**: falló en `bxmSoloEditor_` ("solo desde el editor") aunque
  la corrió desde el editor: con esa cuenta `getActiveUser()` sale vacío o distinto del efectivo. Salida propuesta: Chris da
  permiso a districauchos7 en la protección de "Historial de transferencias" y la corremos con districauchos7 (ahí la guarda
  ya pasó el 08/12). Ojo: la captura del cliente muestra FIREBASE_SECRET en la línea 5 del código. Pendiente: pasarlo a
  Propiedades del script y, con calma, cambiar el secreto (afecta a POS y Gestor).
- **Emparejamiento más inteligente (09/12) — POS pruebas @71 = `pos-60`; candidato `out/pos-real-389`** (= 387 +
  `pedidos-0912a.js`, que va después de 0812j y antes de bodega-completar/seguridad). Medido con 596 líneas de facturas
  reales (solo lectura, `lector/fx/analizar.js`): se emparejan solos 268 → 321 (45 % → 54 %); Dávila 2 → 31; dudosos
  26 → 6. Los 53 nuevos revisados uno a uno, sin errores. Reglas (siempre producto del MISMO proveedor o su grupo):
  código de la factura dentro de nuestra descripción/OEM y uno solo; ceros adelante; mismo código exacto con descripción
  abreviada (ECUAMANGUERA = ECUAMANGUERAS); mismo código salvo signos con las mismas medidas; auxiliar sin "(1)".
  Pantalla: "Crear producto nuevo" pide un 2.º clic si hay un candidato fuerte ("parece que ya existe: X").
  **Velocidad (09/12, POS pruebas @72):** "Productos sin inventario" se iba 90-95 % en recepParecidos_ (cada línea vs
  ~9.300 productos recalculando signos/base/distancia por par). Ahora claves precalculadas por consulta + distancia 1 lineal:
  ~5x más rápido (Ecuamanguera 8,2 s → 1,7 s en PC), resultados IDÉNTICOS en las 21 facturas reales (`fx/comparar.js`).
  Tests: test-pedidos-0912a.js (5), test-pedidos-0912a.cadena.js (pruebas viejas de recepción con 0912a: 52 + 14 + resto
  bien). test-seguridad-0812 da 6/1 también sin 0912a (compara con base vieja). Lo que queda sin emparejar: Jaroma (69,
  casi todo producto nuevo), Ecuamanguera 103, Dávila 23 de otro proveedor (a propósito). **No subir hasta que el
  cliente active la 387 y lo pruebe el usuario.**
- **387 SUBIDA AL REAL (08/12 noche, push a HEAD verificado)**: `out/pos-real-387` (todo: orden PDF, totales, círculos, stock al
  confirmar, reparto con teclado, Subir al stock ahora, WhatsApp misma pestaña, link de confirmación, ✏️ Corregir, Duplicados,
  bodegaUnirCompletar). HEAD previo = 386b (respaldo `out/respaldos-pos-real/head-2026-12-08-antes-387`). **Falta**: el
  cliente crea la versión (cuenta de Chris, editar la implementación existente > Nueva versión) → verificar @387; abrir la
  factura Ecuamanguera y pulsar Subir al stock ahora; permiso en la pestaña protegida y correr bodegaUnirCompletar;
  configurar lectores de código de barras en español latinoamericano (causa probable del apóstrofo en vez de guion).
  Siguiente propuesto: emparejamiento más inteligente (signos/apóstrofo/ceros/sufijos de marca, código en descripción/OEM,
  aviso antes de crear producto, guardar OEM).
- **Pedidos 12, 14 y 15 HECHOS en pruebas (08/12 noche) — POS pruebas @70 = `pos-59`; candidato `out/pos-real-387`**
  (= 384 + mejoras + rapido + bodega-xmayor + 0812b…h + **0812i** + **0812j** + bodega-completar + seguridad; el usuario
  pidió subir TODO junto, todavía sin publicar).
  `pedidos-0812i.js`: 12a WhatsApp siempre en la misma pestaña de WhatsApp Web (window.open/enlaces wa.me → web.whatsapp.com
  /send en ventana 'districauchos_whatsapp'; WhatsApp Web igual recarga unos segundos, no se puede evitar desde una web).
  12b link: Poner en 0 y el nuevo botón 📲 (locales sin negativo) crean un pendiente CONTEO (0 u.) en Traslados por
  confirmar y el WhatsApp lleva `URL_app?page=ventas&local=X&confirmar=COD`: abre el POS de esa sucursal en Confirmar
  llegadas con el producto marcado (trasConfirmar de siempre: sistema, en camino, físico, ajuste al instante). Avisos de
  negativos de envíos también llevan link. 14: ✏️ Corregir en "En el inventario" (descripción, precio, código alterno; en
  Principal, Maldonado, Consolidado y Firebase; anota BD_Cambios_Producto; pide Cajero).
  `pedidos-0812j.js` (15 duplicados): menú "Duplicados"; grupos = mismo código salvo signos (desc ≥50 % parecida) o mismo
  OEM del MISMO proveedor (desc ≥80 %). Combinar: stock de cada local con movimientos CMB- (negativos incluidos, X Mayor
  también), precio más alto, ubicación del que se queda (o la del duplicado si no tiene), códigos del duplicado → alternos
  (col L/M; el resto por registro), duplicado OCULTO del buscador y de la recepción (BD_Combinados, no se borra la fila),
  conteo pendiente + botones WhatsApp por local. "No son el mismo" los descarta. En datos reales (solo lectura): 126
  pares por código (14 de otro proveedor) + 150 por OEM mismo proveedor.
  Tests: test-pedidos-0812i.js (6), test-pedidos-0812j.js (4) + todas las anteriores bien.
- **UNIÓN DE BODEGA A MEDIAS (08/12 22:00)**: el usuario corrió bodegaUnirAplicar con districauchos7 desde el editor.
  Firebase X Mayor SÍ sumó las 6.400 u (marca BODEGA_UNIDA_FIREBASE puesta) y la marca BODEGA_UNIDA_HISTORIAL quedó puesta,
  pero "Historial de transferencias" está PROTEGIDA para districauchos7: 0 filas BXM-, Maestro Bodega sigue en 6.400.
  Repetir Aplicar dice "ya se hizo". Rescate: `bodega-completar.js` (bodegaUnirCompletar escribe solo el historial, sin
  tocar Firebase; Aplicar ahora guarda antes de marcar). Test `test-bodega-completar.js` (4). Listo para HEAD:
  `out/pos-real-386b` = 386 + rescate (pantalla igual). Falta: OK del usuario para subirlo a HEAD + permiso de edición
  de districauchos7 en la hoja protegida (o que el dueño corra bodegaUnirCompletar). En el POS no se ve doble (la
  Central ya no sale), solo la hoja de bodega está desfasada. Cadena final: … 0812h → bodega-completar → seguridad.
- **Pedidos 08/12 "tres" (out/cliente/requisitos 2026-12-08 tres.txt, 812_punto14/15.jpeg) — por planificar:**
  12) WhatsApp de confirmar se abre en pestaña nueva cada vez + link en el mensaje para que la sucursal confirme físico
  (0 o N), se actualice al instante y vea lo que va en camino; también para productos no negativos. 14) desde la tarjeta
  de la recepción editar descripción/precio del producto del inventario y agregarle el código que llegó en la factura.
  15) combinar productos duplicados (cantidades sumadas, ubicación la primera, precio el más alto) + WhatsApp para
  confirmar. Conteo real (solo lectura): 9.322 productos; 164 grupos con el mismo código normalizado (360 filas, 90 por
  apóstrofo tipo RE'0028/RE0028, 58 con código idéntico repetido) PERO muchos son productos distintos con el mismo
  código corto (19, 20, 21…); 510 OEM compartidos por códigos distintos. => combinar siempre con confirmación humana.
  **Unión de bodega revisada otra vez (08/12 noche): NO se hizo** (0 filas BXM-, Maestro H 246 productos / 6.400 u,
  Firebase X Mayor sin cambios).
- **Recuadro "Subir al stock ahora" corregido (08/12 noche)**: en `pedidos-0812h.js` el recuadro amarillo cuenta solo lo
  que está en el inventario (o ya enlazado); lo confirmado que no está sale aparte en gris, sin botón ("sube cuando lo
  enlaces con Es este o lo crees"). Solo pantalla; servidor igual a 386. Test `test-pedidos-0812h.js` (4).
  **Pruebas @67 = `pos-57`**; candidato `out/pos-real-387` (falta "publica"; si el cliente aún no creó la versión 386,
  conviene subir 387 a HEAD antes y que cree una sola versión).
- **386 SUBIDA AL REAL (08/12 noche, push a HEAD verificado)**: `out/pos-real-386` = 385 + 0812d (orden PDF + totales) +
  0812e (círculos rojos) + 0812f (stock al confirmar) + 0812g (reparto con teclado) + 0812h (Subir al stock ahora).
  HEAD previo = 385 sin cambios (respaldo `out/respaldos-pos-real/head-2026-12-08-antes-386`). **Falta**: que el cliente cree
  la versión (cuenta de Chris: Implementar > Gestionar implementaciones > editar > Nueva versión), verificar @386 y que abra
  la factura Ecuamanguera y pulse Subir al stock ahora (8 productos). Sigue pendiente la unión de bodega.
- **Reparto con teclado + subir lo ya confirmado (08/12 tarde)**: `pedidos-0812g.js` (solo pantalla: cada sede tiene una
  casilla para escribir; lo que va a una sucursal sale de / vuelve a la Matriz, nunca pasa del total; Enter pasa a la
  siguiente y en la última confirma) y `pedidos-0812h.js` (aviso en la factura "N productos ya confirmados no están en el
  stock" + botón 📦 Subir al stock ahora = `recepCargarConfirmadas`: carga esas líneas SIN terminar ni marcar lo demás como
  no llegó). Orden: …0812f → 0812g → 0812h → seguridad. Tests: test-pedidos-0812g.js (7) y 2 más en 0812f.nuevas (10).
  **Pruebas @66 = `pos-56`**; candidato `out/pos-real-386` = 385 + 0812d…h.
  Revisado en el real (solo lectura, BD_Recepcion_Facturas + Historial): la factura Ecuamanguera 005-002-000008896 tiene 8
  productos confirmados con su reparto (BPU9632-NAR→BPU9632 16/16/88, BPU9644-NAR, BPU9719-NAR, BPU9804-NAR, AM4421,
  RE-0028, RE-0130, H3-404) y NINGUNO subió (no hay filas PROVEEDOR→; Stock_Aplicado vacío) porque en 385 solo sube al
  Terminar y la factura tiene ~225 líneas sin revisar (terminar ahora las marcaría NO LLEGO + crédito). También
  1240.09101-ISZ (otra factura, 2 u). La coincidencia BPU9632-NAR = BPU9632 sí la encontró (los negativos -5/-7 de BPU9632
  se pusieron en 0 al repartir). Con 386: abrir la factura → Subir al stock ahora.
- **Stock al confirmar cada producto (08/12, pedido tras lo del BPU9632)**: `pedidos-0812f.js` (después de 0812e, antes de
  seguridad). Al confirmar un producto que ya está en el inventario, la pantalla llama `recepCargarLinea` en segundo plano
  (Historial PROVEEDOR → local, Consolidado, X Mayor, por confirmar en sucursales, negativos a 0) y el buscador se actualiza
  solo (posRefrescarInventario con cola + espera de 2,5 s). "Es este"/crear durante la revisión y OK a toda también cargan.
  ✏️ Editar algo ya cargado mueve solo la diferencia por local (baja = local → PROVEEDOR "corrección", prefijo RCC; ajusta o
  ANULA el traslado por confirmar de esa sucursal); la línea se vuelve a marcar cargada ANTES de mover (nunca se carga 2 veces).
  ↩ Deshacer de algo cargado: no (usar Editar). 🏁 Terminar: carga lo que falte y el resumen/etiquetas cuentan toda la factura.
  Pruebas: `test-pedidos-0812f.js` (8, POS entero, real y pruebas) + `test-pedidos-0812f.cadena.js` (toda la recepción, 52+…).
  **POS pruebas @64 = `pos-54`**; candidato real `out/pos-real-386` = 385 + 0812d + 0812e + 0812f (falta "publica").
- **Círculos rojos (08/12)**: en vez del recuadro grande de abajo a la izquierda (trasAviso "📦 Llegó mercadería"), círculo rojo
  como el de Reposición en "Facturas del correo" (facturas POR REVISAR, recepContarNuevas) y "Confirmar llegadas" (productos por
  confirmar), y la suma en la pestaña MENÚ. `pedidos-0812e.js` (después de 0812d, antes de seguridad), 5 pruebas; visto en
  pruebas @63 = `pos-53`. Candidato real `out/pos-real-386` = 385 + 0812d + 0812e (falta "publica").
- **BPU9632 (08/12)**: el cliente lo recibió (factura ECUAMANGUERA 005-002-000008896, línea 219 BPU9632-NAR, 120 u, reparto
  Tabiazo 16 / Cusubamba 16 / Bodega 88) pero el stock NO se cargó: (1) la factura sigue EN REVISIÓN (el stock se carga al
  🏁 Terminar; solo 6 de 318 revisados) y (2) BPU9632-NAR no está enlazado a nuestro BPU9632 (mismo proveedor, otra
  descripción) → al terminar quedaría en espera. Los negativos sí se pusieron en 0 al repartir (AJUSTE 16:02: Tabiazo -5,
  Cusubamba -7). Igual: H3-404, BPU9719-NAR, BPU9644-NAR, BPU9804-NAR (no existe), AM4421 y Cerón 161550 (1240.09101-ISZ,
  en revisión desde el 07/12). Las facturas TERMINADAS (Sanauto, Magiaty) sí cargaron todo.
- **SUBIDO AL REAL (08/12)**: HEAD bajado (respaldo `out/respaldos-pos-real/head-2026-12-08`, igual a pos-real-384);
  `out/pos-real-385` = pos-real-384 + mejoras + rapido + bodega + 0812b + 0812c + seguridad subido con -u districauchos7 y
  verificado (pull = igual). **v385 ACTIVA (08/12, la creó el cliente con la cuenta de Chris; `pull --versionNumber 385` =
  pos-real-385).** Unión de bodega aún NO hecha: el cliente dice que la corrió, pero al verificar 2 veces hay 0 filas BXM- en el
  Historial, Maestro Bodega H sigue con 246 productos / 6.400 u y Firebase X Mayor sin sumar (varios en negativo, p. ej. "50" = -125).
  Pedida captura de "Ejecuciones" del editor; falta que el cliente corra, una sola vez desde el editor, bodegaUnirVistaPrevia
  y bodegaUnirAplicar (pasa la bodega central a X Mayor). Volver atrás: Chris elige la 384.
- **Punto 12 (08/12, foto 812_punto12)**: un producto con devolución no se podía editar (pusieron 6, ahora son 4; ni volver a
  repartir tras una devolución parcial). `pedidos-0812c.js` (después de 0812b, antes de seguridad): botón ✏️ Editar en la
  tarjeta ya revisada (factura sin terminar y stock sin cargar); corrige la MISMA fila de BD_Devoluciones_Proveedor si está
  POR CONFIRMAR (cantidad, subtotal, IVA, total, motivo, nota "6 → 4"); con 0 queda SE QUEDA; si ya está DEVUELTA avisa y
  se cambia en Devoluciones. ↩ Deshacer también anula la devolución por confirmar. 8 pruebas (`test-pedidos-0812c.js`, en
  cadena con todas las anteriores). **POS pruebas @61 = `pos-51`** (pos-45 + rapido + bodega + 0812b + 0812c + seguridad).
- **Análisis del emparejamiento factura → inventario (08/12, datos reales, solo lectura)**: `out/analisis/emparejamiento-analizar.js`
  corre el código del candidato real sobre las 15 facturas de mercadería (596 líneas, 6 proveedores) con hojas descargadas.
  Hoy enlaza solo 268 (45 %): Ecuamanguera 194/318, Magiaty 26/39, Sanauto 7/11, Cerón 38/79, Dávila 2/77, Jaroma 1/72.
  Fallas medidas: (1) 48 líneas cuyo producto del MISMO proveedor tiene el código del proveedor en nuestra descripción (bandas de
  Dávila guardadas con su código de barras 8808…, 7PK1790GATES, 96535146SAIKO) → solo se sugieren; (2) "H2-19" se parte en
  "H2"+"19" al buscar en descripciones; (3) 25 auxiliares (OEM) con "(1)" al final: 0 se encuentran, 8 sin el "(1)";
  (4) bug: el auxiliar exacto gana al código principal igual salvo signos (1910.02112-ONN cayó en otro proveedor);
  (5) 13 "dudosos" con el mismo código del mismo proveedor y otra redacción (1 sí es otro: AM4588) + ~12 TC-3005/TC3005 sin
  proveedor; (6) Jaroma: código = OEM + una letra (019334820J); (7) parecidos por descripción ignoran números y lado
  (MAZDA 3 vs 6, DEL/TRAS); (8) OEM escrito en la descripción ("OEM UP20-34-156", "T21-1001510") no se usa para enlazar
  ni se guarda en la col F al crear. De 13 productos creados desde la recepción, 2 son DUPLICADOS del mismo proveedor
  (01023 = T211001510; 7PK1790 = 7PK1790GATES). Inventario: 9.324 productos, 3.178 sin proveedor, 4.680 sin OEM,
  194 códigos repetidos salvo signos. Propuesta en orden: reglas automáticas seguras (mismo proveedor y único), confirmación
  de un clic, freno antes de "Crear producto nuevo", mejor puntaje de parecidos, guardar OEM al crear, limpieza con el cliente.

**2026-12-08 — Revisión de calidad (mientras el cliente responde).**
- **Seguridad (crítico) → POS pruebas @56 = `pos-47` = pos-46 + `seguridad-0812.js`:** el POS es app web ANYONE_ANONYMOUS y
  fbRequest/fbGet/fbPut/fbPatch/fbPost/fbDelete eran públicas (sin "_") → con el enlace del POS cualquiera podía leer o
  borrar TODO Firebase desde la consola (google.script.run.fbDelete("")). La pantalla no las usa: renombradas a fb…_ (200
  llamadas). `test-seguridad-0812.js` 7 bien sobre pos-46 y sobre pos-real-384 (carga el POS entero en vm). Va AL FINAL de
  la cadena. **El Gestor tiene lo mismo** (fbAdminGet/Put/Patch públicas, ANYONE_ANONYMOUS): pendiente parche igual.
- Pendientes propuestos: clave de Firebase y CLAVE_MAESTRA_BORRADO escritas en el código → Script Properties (lo configura
  Chris); 3 funciones repetidas muertas en el POS (enviarCorreoFacturaElectronicaRIDE, guardarRespaldoFacturaEnDrive,
  obtenerMapaTalleresFiadosPOS: gana la 2.ª, la 1.ª es código muerto); recepción: guardar en caché el índice del
  inventario (recepContexto_ 2-3 s en cada abrir/buscar).

**2026-12-07 — Pedidos del cliente tras el 1.er día de uso (`out/cliente/requisitos 2026-12-07.txt`, `712_imagenpunto4-6.jpeg`).**
7 puntos: 1) precio sugerido por OEM (si el OEM ya existe con otro proveedor, cerca de su precio, máx. $2 de diferencia;
sin OEM: costo < $3 → × 4.0) y ventana con los productos del mismo OEM y sus costos; 2) por producto: reparto viendo el
stock por local según el OEM (de cualquier proveedor), botón "poner en 0" a negativos + aviso por WhatsApp, imprimir la
etiqueta de ese producto ya; 3) varias personas en la misma factura en tiempo real; 4) "TARIFA DE SERVICIO" no es
producto; 5) llenar categoría/subcategoría (D/E; VCH = "Producto Importado"); 6) etiqueta con el código alterno J
(C9xxx), por producto y también todas al final; 7) mismo código pero de otro proveedor → producto aparte.
Orden acordado: 7 → 4 → 1 → 6+2 → 5 → 3. Preguntas enviadas al cliente (referencia con varios precios por OEM, ±$2 también
hacia arriba, × 4 siempre o solo por defecto, WhatsApp del "poner en 0", código de barras con el alterno, subcategoría VCH,
recordar "no es producto").
- **Puntos 7 y 4 HECHOS en pruebas (POS @41 = `out/pos-pruebas-scripts/pos-38` = pos-37 + `otro-proveedor.js`, que usa
  `otro-proveedor/servidor.js` y `otro-proveedor/cliente.html`; va después de modo-claro-pos.js y antes de pos-real-final.js).**
  `test-otro-proveedor.js`: corre las 52 de test-recepcion con el parche (bien) + 14 nuevas (bien); facturas-por-mes,
  ingresos-costo, ingresos y traslados bien sobre pos-38. Se aplica limpio sobre `pos-real-381` (ensayo en el scratchpad).
  - 7: `recepEncontrar_` → `{ otroProv }` cuando la col H dice otro proveedor (`recepDeOtroProveedor_`; H vacía o "POR ASIGNAR"
    = no se sabe → como antes; enlazado a mano en L/M o en "Codigos por proveedor" se respeta). Nombres: palabra igual o una
    dentro de la otra con 5+ letras (SANAUTO = SANAUTOPARTES SA, DAVILA = IMPORTADORADAVILA S.A.S.). **Ojo:** el precio sugerido
    (`recepMismoProveedor_`) no reconocía a Dávila real ("IMPORTADORADAVILA") → ahora sí. "Es este" y "guardar los iguales"
    no enlazan a otro proveedor; las coincidencias muestran su proveedor. Producto nuevo: código propio (96535146SAN),
    proveedor de la factura y el **OEM del otro** en col F (uno y en bloque, también Firebase). Visto en Chrome con la
    Sanautopartes 3878 de pruebas: el 96535146 sale "⚠ otro proveedor" (VCH, OEM 96535146), sugerido 96535146SAN.
  - 4: botón 🚫 No es producto (tarjeta y tabla de sin inventario). Fila Estado "NO ES PRODUCTO" con Cant_Llego =
    Cant_Factura y sin reparto (el Gestor no lo ve como faltante; el POS fuerza ingresa = 0): sin stock, etiqueta ni crédito,
    no cuenta como problema. "Recordar" → fila en "Codigos por proveedor" con Código inventario = NO ES PRODUCTO; la próxima
    vez sale sugerido y "OK a toda"/"Terminar" lo marcan solos. Sugerencia por texto (TARIFA, SERVICIO, SEGURO, FLETE…):
    en Jaroma 647996 de pruebas salió "SERVICIOS ECOVALOR ACEITE" (168 × $0.01). Probado en vivo y deshecho.
  - **En el REAL (lectura 07/12):** la única mezcla fue el 96535146 de Sanautopartes 3878 (2 u a Tabiazo en el de VCH, C8937;
    el cliente ya creó a mano 96535146SAIKO). Y el SERV SEG quedó NO LLEGÓ → **crédito por faltante de $1.50 en el Gestor
    (AJU-FALT-1796656471064)** que no corresponde: avisar al cliente para anularlo y pasar esas 2 u del C8937 al
    96535146SAIKO (traslado/ajuste). No se tocó nada del real.
- **Punto 1 HECHO en pruebas (POS @42 = `pos-39` = pos-38 + `precio-oem.js` con `precio-oem/servidor.js` y
  `precio-oem/cliente.html`; va después de otro-proveedor.js).** Respuesta del cliente (07/12): tomar el producto con el
  mismo OEM de precio MÁS ALTO y el costo más alto; costo nuevo ≤ → cerca de ese precio (ej. venta 10.10 / costo 5, llega a
  2.50 → $8, no 5.10); costo nuevo mayor → costo × 2.1. 2.ª respuesta (07/12): × 4 solo cuando no hay con qué comparar
  (así estaba); mismo proveedor + producto parecido + costo parecido → el MISMO precio; lo más importante, respetar los
  precios que ya están. → **@43**: mismo OEM con costo hasta 10 % menor que el más alto → el mismo precio. Regla hecha: máx(costo × 2.1, precio − $2) sin pasar del precio,
  redondeado a $0.50; si cuesta más: máx(costo × 2.1 redondeado, precio). Con OEM siempre × 2.1 (con × 4 el ejemplo daba 10).
  Sin OEM igual: la regla anterior y por defecto **× 4 si el costo < $3** (`recepFactorDefecto_`). Costos raros de la col I
  (mayores que su venta: AM8431 "494", AM4588 "223") no cuentan. OEM buscado en código/auxiliar del proveedor (contra col F y
  código), palabras de la descripción (contra col F) y el OEM del producto encontrado/de otro proveedor. Cuadro "🔗 Mismo OEM
  en el inventario" (código, proveedor, costo s/IVA, venta; el más alto en negrita) en la tarjeta de cada producto, en la
  de "no está" y en la tabla de sin inventario. `test-precio-oem.js`: 52 + 14 + 11 bien; facturas-por-mes, ingresos-costo,
  ingresos y traslados bien; se aplica limpio sobre pos-real-381. Simulación con facturas e inventario reales: 71 productos
  sin inventario salen por OEM (ej. ECUAMANGUERA 40186 costo 3.86 → $8 porque el suyo está a $9). Visto en Chrome: el
  96535146 de Sanautopartes sugiere $16.50 (el más alto es GAMA96535146 a $18.50, aunque los demás están a $15) → comentarlo.
- **Respuestas completas del cliente (07/12 noche):** (2) costo real = factura + IVA − descuentos; (3) poner en 0 → WhatsApp
  del local donde se hizo; (4) etiqueta con el código alterno (J); (5) subcategoría de marca según la descripción; (6) recordar
  "no es producto" (ya se marca solo); (7) Gestor: "No es para registrar" que recuerde la empresa (PayPhone, Datafast).
- **Costo con IVA HECHO en pruebas (POS @44 = `pos-40` = pos-39 + `costo-iva.js`).** La col I del inventario está CON IVA
  (ECUAMANGUERAS hoja ÷ factura sin IVA = 1.15 en 163 productos), pero el precio sugerido y el costo guardado al crear
  productos usaban el sin IVA. Ahora todo usa costoUnitIva del XML (precioTotalSinImpuesto ya trae el descuento + IVA);
  margen de Ingresos sobre costo con IVA; cuadro mismo OEM dice "Costo". `test-costo-iva.js`: 52+14+12+3 bien. 12 productos
  del real tienen la col I igual al costo SIN IVA (ej. Sanautopartes 254112S100, 9033616, 9040408, 90799322, 90872178,
  96153879; Ecuamanguera 32339, 39076, 39464, 32444; Jaroma BPR6EY-SPT; Cerón 1880.07107'GMS) → avisar al cliente.
- **Punto 7 HECHO en pruebas (Gestor @63 = `out/gestor-pruebas-58` = 57 + `fix26-empresas-ocultas.js`).** Casilla
  "Recordar EMPRESA" (marcada) al confirmar "No es para registrar": guarda el RUC (dígitos 11-23 de la clave) en
  BD_Correo_XML_Empresas_Omitidas; sus facturas no salen en la bandeja ni pasan al POS; las que ya pasaron sin empezar se
  ocultan. Botón "🙈 Empresas ocultas" para ver y volver a mostrar. `test-fix26.js` 6 bien (sin el fix 4 mal); fix21/23/24/25
  bien. Se aplica limpio sobre gestor-real-50.
- **Puntos 6+2 HECHOS en pruebas (POS @45 = `pos-41` + `por-producto.js`).** Etiqueta con el código alterno J (texto y
  barras; J entra a los alias para que la caja lo escanee); al confirmar un producto con etiqueta Districauchos queda abierta
  su tarjeta con "🖨️ Imprimir etiquetas" (también en "Ya revisado"). Al repartir: cuadro "📦 Unidades en cada local" del
  producto y los del mismo OEM (cualquier proveedor) y "· tiene N" en cada local; si un local está en negativo, "Poner en 0"
  (traslado AJUSTE, prefijo AJN0) y abre WhatsApp con el mensaje al número del local (en RECEP_WA_LOCALES desde POS
  pruebas @47; Tabiazo 0986151793, Cusubamba 0985595439, Maldonado 0999541922; una propiedad WA_TABIAZO etc. los reemplaza). `test-por-producto.js` 8 bien.
  Visto en Chrome: Cerón 1240.03105'ONN Tabiazo −1 con su botón (no se pulsó).
- **Punto 5 HECHO en pruebas (`pos-42` + `categorias.js`).** Al crear producto(s) se llenan D y E aprendiendo de las
  descripciones del inventario (vecinos por palabras); VCH → "Producto Importado" + subcategoría; en la tarjeta se ve y se
  puede cambiar (listas); al crear varios solo si está bastante segura. Con el inventario real: D acierta 76 % (83 % cuando
  está segura), D+E 49 % (el inventario mismo es dispar: 695 BANDA sin categoría). Nunca pisa lo ya escrito. 7 bien.
- **Punto 3 HECHO en pruebas (POS @46 = `pos-43` = pos-42 + `en-vivo.js`).** Cada computadora con la factura abierta avisa
  cada 8 s qué producto tiene abierto (CacheService, 90 s) y recibe lo que guardaron las demás: la tabla se actualiza sola
  (si no hay tarjeta abierta), cada fila dice "👤 MILI revisando", arriba "También tienen esta factura abierta: …", y al abrir
  ese producto sale aviso amarillo. Si otra ya lo guardó, no se pisa (error claro; volver a revisar a propósito sí). 4 bien;
  todas las anteriores bien. Visto en Chrome con 2 pestañas (Tabiazo HENRY / Maldonado).
- **PUBLICADO (07/12 noche, "publica" del usuario):** Gestor real **v51** = `out/gestor-real-51` (v50 + fix26; antes se bajó
  el real y era igual a v50, respaldo `out/respaldos-gestor-real/v50-2026-12-07`); abre bien con datos reales. POS real:
  HEAD era igual a 381 (respaldo `out/respaldos-pos-real/head-2026-12-07`); `out/pos-real-382` subido a HEAD y verificado;
  Chris creó la **v383** (bajada y comparada: igual a pos-real-382; el POS real abre bien). Volver atrás: Gestor deploy -V 50; POS Chris elige la 381.
- **Correcciones del cliente tras probar (07/12 2.ª parte, `requisitos 2026-12-07 pt2.txt` + 3 imágenes 712_correcion*), POS
  pruebas @48 = `pos-44` = pos-43 + `codigo-base.js`:** (a) las unidades de cada local salen en la tarjeta del producto ANTES de
  repartir (se buscan al abrirlo); (b) 1270.01135-MGT (Magiaty) salía "no está" pero está como 1270.01135'MAS (Cerón): ahora
  código sin el final de letras igual + descripción parecida (≥2 palabras y ≥50 %; SUZ=SUZUKI) = mismo producto → de otro
  proveedor sale "ya está, pero de otro proveedor"; del mismo, primero en coincidencias. "Buscar coincidencias" ya no propone
  códigos cortos metidos en el largo (12700, 7001) y ordena por descripción. Facturas reales: 4 casos nuevos, los 4 correctos.
  **Cerón = Magiaty (mismo grupo, dicho por el cliente 07/12)**: RECEP_GRUPOS_PROV; sus productos no se separan como "otro
  proveedor" y misma base + descripción del mismo proveedor/grupo = ese producto (1270.01135-MGT → 1270.01135'MAS directo).
  En el real había 4 productos Magiaty con código exacto registrado como Cerón (1270.03294'MGT…) que salían "otro proveedor".
  Los grupos se leen de la columna Grupo de BD_Proveedores del Gestor (el cliente la edita; caché 10 min; si falla, fijos:
  Cerón+Magiaty y Recalfreno+Prohinsa+Proverepuestos, confirmado por el cliente). `test-codigo-base.js` 10 bien + todas las
  anteriores. Visto en Chrome. POS pruebas @50. Para el real: pos-real-382 + codigo-base.js (copia r384
  en el scratchpad); push a HEAD y Chris crea la versión.
- **Correcciones 2.ª parte PUBLICADAS ("publica" 07/12 noche):** HEAD del POS real era igual a v383 (respaldo
  `out/respaldos-pos-real/head-2026-12-07b`); `out/pos-real-384` = pos-real-382 + codigo-base.js subido a HEAD y verificado;
  Chris creó la **v384** (verificada 08/12: igual a pos-real-384). Volver atrás: Chris elige la 383.
- **Medición del reconocimiento con datos reales (solo lectura, 21 facturas del correo, 294 productos; Ecuamanguera 318 no se
  pudo leer en la simulación):** 69 reconocidos solos (ninguno equivocado), 28 otro proveedor, 8 mismo código/otro producto
  (bien rechazados), 189 no encontrados: 38 con el código del proveedor en nuestra descripción (35 con descripción parecida →
  mejora propuesta: reconocerlos solos, subiría de 23 % a ~35 %), 3 por OEM exacto, ~148 a decidir a mano o nuevos.
  - Para el real (solo con "publica", todo junto): POS = pos-real-381 → otro-proveedor → precio-oem → costo-iva →
    por-producto → categorias → en-vivo (copia verificada en el scratchpad r382; push a HEAD, Chris crea la versión);
    Gestor = gestor-real-50 → fix26 (districauchos7, push → pull y comparar → deploy).
    Publicar al real solo con "publica" (Chris): orden pos-real-381 → otro-proveedor.js → precio-oem.js → (pos-real-final ya va en 381).

**2026-12-06 — Últimos pedidos antes de producción (`out/cliente/requisitos 2026-12-06.txt`, `612_req2a/b.jpeg`).**
El cliente aprobó todo y quiere usarlo el **lunes 8-dic**. Pide: 1) **todo el sistema en modo claro con letras grandes**
(el Gestor ya lo tiene; falta el POS); 2) "Últimos ingresos": **costo de la factura** (el POS ya muestra costo informativo,
no choca con la regla de la web) y **más filas** (orden de ~1000 productos; hoy tope 300); 3) "Facturas del correo":
faltan facturas de noviembre, en especial una de **ECUAMANGUERA de ~$9000** (empiezan con ella) → todas las de noviembre
o **filtro por mes**. Orden acordado: 3 → 2 → 1 → publicar (con "publica").
- **Punto 3 HECHO en pruebas (Gestor @59 = `out/gestor-pruebas-55` = 54 + `fix23-correo-completo.js`; POS @34 =
  `pos-34` = pos-33 + `facturas-por-mes.js`).** Causa: la bandeja del Gestor y `xmlCorreoAlPos` leían solo los **80 hilos
  más nuevos** (`XML_MAX_HILOS`); con el correo de diciembre las de noviembre se caían (y al instalar, `xmlCorreoAlPos(30)`
  tampoco las alcanzó). fix23: busca de 100 en 100 hasta 600 (`xmlBuscarHilos_`), recuerda 6 h en CacheService qué claves
  trae cada correo (`xmlm_<id>`) para no reabrir adjuntos ya resueltos, corte por tiempo a los 200 s ("vuelve a correrlo") y
  `traerFacturasDesdeNoviembre()` para correr UNA vez desde el editor con districauchos7. POS: selector de mes (Todos = 120
  días hasta 200; un mes = todas las de ese mes por fecha de emisión). Pruebas: `test-fix23.js` 5, `test-fix21.js` 12,
  `test-facturas-por-mes.js` 4. **Falta:** que el usuario corra `traerFacturasDesdeNoviembre` en el Gestor de pruebas y
  confirmar que sale la de ECUAMANGUERA. Orden para rearmar el POS: … → dev-otros.js → facturas-por-mes.js.
  - Corrido `traerFacturasDesdeNoviembre` (129 correos, 1 nueva = ECUAPAYPHONE $2.02, 22 ya estaban). La de ECUAMANGUERA
    es **FV 005-002-000008896, $9,099.43**, llegó al Hotmail el **30/11 17:15**, antes del reenvío a districauchos7
    (desde 2-dic): nunca estuvo en ese Gmail. En el Gestor REAL está registrada a mano el 1-dic (FAC-1796143345124).
    Con permiso del usuario se reenvió SOLO ese correo (XML + PDF) desde el Hotmail a districauchos7. Al lanzar: en el
    Gestor real usar **🔗 Vincular** (el Gestor no deja registrarla de nuevo: "Ya existe la factura N°… digitada a mano").
  - **No entraba aunque tenía la etiqueta:** la factura trae **318 productos** (XML de 223 KB) → Items_JSON de ~71.600
    caracteres > 49.000 de una celda → `xmlItemsJson_` la rechazaba y el disparador lo tragaba ("sin facturas nuevas") y
    la marcaba como vista. Igual habría fallado al registrarla en el Gestor y con la orden de ~1000 productos del lunes.
    **fix24 (Gestor @60 = `out/gestor-pruebas-56` = 55 + `fix24-productos-largos.js`)**: Items_JSON en trozos de 45.000
    (col M + desde la col S; ningún trozo empieza con = + - @ '), lectores unen con `xmlItemsDeFila_`; mismo ancho en el
    lote; errores visibles en BD_Correo_XML_Estado ("⚠️ …"); un correo que falla NO queda visto (se reintenta).
    **POS @36 (`pos-36` = 35 + `productos-largos-pos.js`)**: lee filas completas y une con `recepItemsDeFila_`.
    `test-fix24.js` 6 bien (factura de ~385 productos), fix21 12, fix23 5, facturas-por-mes 5, ingresos-costo 2.
    Falta: correr otra vez `traerFacturasDesdeNoviembre` (el correo quedó como visto antes del arreglo).
- **Punto 2 HECHO en pruebas (POS @35 = `pos-35` = pos-34 + `ingresos-costo.js`):** columna "Costo factura" (costo unitario
  sin IVA de BD_Recepcion_Facturas col P, hasta 4 decimales, + con IVA), margen precio÷costo bajo el precio (rojo < 1.3 o
  > 6), costo también en la ventana de corregir; une por N° factura + código del inventario (o sin signos). Tope 300 → 2000
  productos, historial leído 8.000 → 40.000 filas. `test-ingresos-costo.js` 2 bien, `test-ingresos.js` 10 bien. Revisado en
  la hoja de pruebas: las 5 facturas recibidas tienen costo en todas sus líneas. Visto en pantalla (POS @39) ✅.
- **Punto 1 HECHO en pruebas (POS @39 = `pos-37` = pos-36 + `modo-claro-pos.js`, que inserta `modo-claro-pos/claro.html`
  antes de </body> en ventas.html e index.html):** en vez de cientos de reglas, un ajustador que recorre lo que se dibuja
  (MutationObserver): fondos oscuros (gris/azul noche) → claros, botones de color se respetan, texto ilegible → mismo tono
  más oscuro (contraste ≥ 4.5), bordes oscuros → gris, letras chicas más grandes (9→12.5 … 15→17, solo las que tienen
  tamaño propio). Guarda el style original para volver al oscuro sin recargar. Botón ☀️/🌙 abajo a la derecha,
  localStorage "posModo", claro por defecto. No toca #vistaPublicidadTV / #vistaDatosCliente (pantalla del cliente).
  Detalles: `.local-branding` (texto con degradado) con degradado oscuro; mientras mide, html.pos-midiendo quita las
  transiciones (si no, medía colores a medio camino y los botones del menú quedaban sin letra). Revisado en Chrome: caja,
  menú, movimientos, carrito, Facturas del correo (noviembre: ECUAMANGUERA 318 productos ✅), Llegadas y ajustes, inicio.
  Falta: que el cliente lo pruebe; luego publicar todo en real (solo con "publica").
- **Subida del Gestor real (domingo 2026-12-06):** paso 1 ✅ respaldo de la v47 en `out/respaldos-gestor-real/v47-2026-12-06`
  (bajado con districauchos7; idéntico a la versión 47 publicada). Paso 2 ✅ `out/gestor-real-48` = gestor-final + fix21 +
  fix22 + fix23 + fix24; fix21 12, fix23 5, fix24 6, fix15 16, fix16 21 bien (test-fix18/19 ya no corren ni sobre la copia
  de pruebas: su arnés no conoce las funciones del fix21). Diferencia con gestor-pruebas-56 = solo hojas reales, correo,
  calendario y Firebase reales y sin franja roja.
  Paso 3 ✅ **PUBLICADO v49** (districauchos7, ~22:00). Ojo: el primer push falló ("Premature close") y el deploy creó igual
  una **v48 idéntica a la v47** (sin daño). Desde ahora: push → bajar HEAD y comparar → recién ahí deploy. v49 verificada
  (bajada = gestor-real-48) y la página abre con datos reales. Volver atrás: `deploy -i AKfycbwWw… -V 47`.
  Falta (usuario, en el editor con districauchos7): correr `instalarCorreoAlPos` y `traerFacturasDesdeNoviembre`; luego
  🔗 Vincular la 8896 de ECUAMANGUERA (FAC-1796143345124). `out/gestor-final` sigue sin fix21–24: la fuente ahora es `out/gestor-real-48`.
  ✅ instalarCorreoAlPos corrido por el usuario (22:24): disparador cada 10 min, **20 facturas nuevas**, 2 ya estaban. Salieron
  como error 2 **retenciones** (`retenciones/001-014-…xml`): tienen clave, el lector las rechaza y con el fix24 se reintentaban
  cada 10 min con ⚠️. **fix25** (`fix25-no-factura-sin-error.js`, `test-fix25.js` 3 bien; sin el arreglo 2 mal): las cuenta
  como noFactura, sin error ni reintento. En pruebas @61 (`gestor-pruebas-57`); `out/gestor-real-50` = real-48 + fix25,
  **PUBLICADO v50** (verificado: push = HEAD antes del deploy; la v50 bajada trae fix25). Fuente del real ahora: `out/gestor-real-50`.
  ✅ traerFacturasDesdeNoviembre (22:35): 1 nueva (ECUAPAYPHONE $2,02), sin errores. BD_Facturas_XML real: 21 filas.
  ✅ 8896 vinculada por mí en el Gestor real (con el usuario mirando). Quedan para el cliente: vincular SANAUTOPARTES 3878
  (FAC-1796322664110) y DÁVILA 46903 (FAC-1796159831699); registrar JAROMA x2, CERON x4, MAGIATY x2 y la NC ECUAMANGUERA 1107;
  marcar "No es para registrar" lo que no es mercadería y las 2 retenciones; revisar plazo ECUAMANGUERA (Gestor 150 / XML 180).
  Lado Gestor TERMINADO. Sigue: POS real (Chris).
- **Plan POS real (2026-12-06 noche):** POS real ahora @380 (Chris cambió fiados/PDF desde la @377; HEAD = @380). Las dos
  cuentas lo pueden leer. executeAs USER_DEPLOYING → la versión la debe crear Chris (corre con su cuenta: hojas, Firebase, SRI).
  Ensayo en scratchpad (`ensayo-pos-real`): los 12 parches (devolucion-proveedor-pos v1-v3, fix17, recepcion, traslados,
  ingresos, dev-otros, facturas-por-mes, ingresos-costo, productos-largos-pos, modo-claro-pos) entran limpios sobre la @380 y
  ya apuntan a hojas reales; solo hay que quitar el texto "Copia de pruebas" de recepcion/cliente.html. Plan: armar
  out/pos-real-381 → push a HEAD (no cambia lo publicado) → Chris crea la versión en la implementación AKfycbw0ASa… →
  pruebas en vivo (venta con SRI, fiados, facturas del correo) → volver = versión 380. Dudas para Chris: locales en Firebase
  (en pruebas Firebase estaba apagado), límite fila 9894, que no edite mientras tanto.
  Paso 1 ✅ `out/pos-real-381` = @380 (respaldo `out/respaldos-pos-real/v380-2026-12-06`) + los 12 parches +
  `pos-real-final.js` (quita "Copia de pruebas"). recepcion 52, traslados 15, ingresos 10, ingresos-costo 2, facturas-por-mes
  ok, fix17 14 (sobre la @380 a medio armar: test-fix17 no conoce devProvPendientesOtros). Sintaxis ok. Sin devoluciones+fix17,
  las líneas agregadas son idénticas a pruebas (Código 1879, ventas 1332, index 210). Falta: respuesta de Chris → paso 3.
  ✅ 23:51 push a HEAD (-u districauchos7; HEAD seguía = @380) y comprobado. Chris creó la **versión 381** enseguida
  (verificado: v381 = pos-real-381, corre con la cuenta de Chris). POS real Maldonado abre con modo claro y datos reales;
  Facturas del correo lista las del Gestor real. Volver atrás: Chris elige la versión 380 en la implementación.
  Falta (lo hace el cliente/usuario, no yo): venta con factura SRI, fiados + PDF, cierre, Tabiazo y Cusubamba, Firebase.
  Después (otro día): pasar el POS a districauchos7 (12 hojas + carpetas Drive por nombre + activadores de Chris).
  Revisado tras aviso de que Kike entró al editor: HEAD = pos-real-381, v381 = nuestro código, sin versiones extra; el
  historial dice v381 creada por **Chris Vélez** 23:51 (sigue corriendo con su cuenta). Ejecuciones de la v381 completadas.
  Mensaje a Kike enviado: pruebas del lunes (venta SRI, fiados PDF, 3 locales, recepción chica primero) + bandeja del Gestor;
  no usar Implementar desde la cuenta de Chris (Kike a veces la usa).
  **Cierre 2026-12-06/07:** Gestor real v50 y POS real v381 publicados. Mañana: atender lo que reporte el cliente en su
  primer día; después, migrar el POS a districauchos7.

**2026-12-05 (tarde) — Pedidos del cliente del 05/12 (`out/cliente/requisitos 2026-12-05.txt`, `512_*.jpeg`):**
1) facturas del correo visibles en el POS sin esperar al Gestor y, al terminar, el Gestor las muestra "revisadas" con sus
novedades antes de pagar (idea: revisado automático del correo en el Gestor cada 10–15 min → lista que lee el POS; al
registrar en el Gestor se une por clave de acceso); 2) etiquetas con SU formato (logo blanco y negro, la de la derecha de
`512_etiquetas.jpeg`; la nuestra usa el logo a color 15CVH… y sale borrosa en láser) → sacarlo de su app de Etiquetas, sin
preguntar; 3) apóstrofos; 4) precio sugerido: +130 % solo si no hay un producto parecido del mismo proveedor con costo
parecido (si lo hay, su precio de venta); 5) pestaña "Últimos ingresos" (300) en "Llegadas y ajustes" con precio y reparto,
corregible. Preguntas enviadas al cliente: rango de "costo parecido" (¿y descripción parecida?) y quién puede corregir en (5).
Orden acordado: 3 → 4 → 2 → 5 → 1.
- **Punto 3 HECHO, POS de pruebas @26** (`out/pos-pruebas-scripts/pos-26` = base-pos-8 + recepcion.js + traslados.js): la
  búsqueda automática comparaba el código tal cual (1270.05163-MGT ≠ 1270.05163'MGT) → "no está" y hasta se creó el repetido
  127005163MGT (C9324, $21.53) en las copias. Ahora el índice tiene también la clave sin signos (`idx._norm`,
  `recepPorNorm_`, `recepIdxTiene_`): igual salvo signos y UN solo producto → encontrado (igual pasa por "¿mismo producto?");
  si chocan dos, a mano. No deja crear un código que ya existe salvo signos (uno y en bloque); el código sugerido lo evita.
  Botón nuevo "📦 Cargar al stock los N en espera que ya están en el inventario" para facturas ya terminadas
  (`recepCargarEncontrados`). `test-recepcion.js` 46 bien (fixture 6PK-2045 → 6PK-2045A; "guardar de una vez los iguales"
  ya casi no tendrá trabajo), traslados 15 bien. Falta: probarlo en vivo con la factura de MGT. El repetido C9324 YA se borró (05/12, `borrarRepetidoC9324`
  corrido por el usuario: 1 fila en Codigos existentes Principal y Maldonado, Consolidado y Pendientes; archivo quitado).
- Respuestas del cliente (05/12): (4) basta mismo proveedor + categoría; aprobó la propuesta de 3 reglas y pidió que el
  "por defecto" sea **costo × 2.1** (no +130 % = × 2.3). (5) cualquier vendedor corrige precios y cantidades, pero
  **escaneando su credencial** como en las devoluciones del POS. Logo de etiquetas: `out/cliente/logo-districauchos-hd.pdf`.
  Datos reales (lectura, 05/12): 9.300 productos, 3.531 con costo (col I), 6.122 con proveedor; precios muy dispersos dentro
  de proveedor+categoría pero el margen es parejo (ECUAMANGUERAS mangueras × 2.14, Dávila bandas × 2.05, Autoband × 3.10,
  VCH mangueras × 4.04).
- **Punto 4 HECHO, POS de pruebas @27** (`pos-27`): `recepPrecioSugerido_(ctx, it)` → { precio, origen }: 1) mismo proveedor
  + categoría con costo ±10 % → su precio; 2) mediana precio÷costo del proveedor en la categoría (≥5, sin raros fuera de
  1.05–8); 2b) si la categoría no se reconoce o no alcanza, margen general del proveedor; 3) costo × 2.1
  (`RECEP_FACTOR_DEFECTO`). Categorías = copia de `data/categories.json` 2026-11-18.3 (`RECEP_CATEGORIAS`, misma lógica que
  `CategoryClassifier`; si cambia el JSON, volver a copiar). Proveedor: palabras importantes (sin genéricas como MANGUERAS,
  AUTOPARTES). El maestro ahora lee el costo (col I). Tabla y tarjeta muestran el precio ya puesto y "de dónde salió".
  Con la factura real de Dávila: 8 por parecido, 69 por × 2.05 (sus descripciones no dicen "BANDA"). Pruebas 52 bien.
  Falta probarlo en vivo.
- **Punto 2 HECHO, POS de pruebas @29** (`pos-29`): las etiquetas toman el logo de `recepcion/logo-etiqueta.js` (lo genera
  `node logo-etiqueta-a-js.js <imagen>`; el servidor lo da con `recepLogoEtiqueta()` solo al imprimir, para no cargar
  ventas.html), raya bajo el logo y el código vertical se achica solo si es largo (antes se cortaba). Logo = el del cliente
  con la U (`out/cliente/districauchos-logo.pdf`, JPEG 1728×608 adentro, recortado a 900×140). El primero que mandaron
  (`logo-districauchos-hd.pdf`) decía "DISTRICACHOS": no usar. Vista previa revisada en Chrome (50×40 y 98×48).
- **Punto 5 HECHO, POS de pruebas @28** (`ingresos.js` + `ingresos/servidor.js` + `ingresos/cliente.html`, va después de
  traslados.js; pruebas `test-ingresos.js` 10 bien): pestaña "🧾 Últimos ingresos" en "Llegadas y ajustes". Lee las filas
  PROVEEDOR → local de "Historial de transferencias" (últimas 8.000 filas), agrupa por factura (nota de la recepción) y
  producto, 300 más recientes, con precio de caja (Consolidado D), cantidad por local (Tabiazo/Cusubamba/Maldonado/Bodega),
  "producto nuevo" (Pendientes de completar) y buscador. ✏️ Corregir → precio y/o cantidades + motivo (ERROR AL INGRESAR /
  REPARTO EQUIVOCADO / CONTEO / PRECIO EQUIVOCADO / OTRO + nota) → credencial con lector (< 200 ms, como el POS) y
  `validarCredencialPOS` OTRA VEZ en el servidor (`ingCorregir`). Cantidades: movimientos AJUSTE ↔ local "AJI-…" con
  `trasMover_` (nunca se edita el historial). Precio: Codigos existentes C (Principal y Maldonado), Consolidado D y Firebase
  catalogo_maestro precio1 (el POS en `guardarConfigProductoSistema` no toca la copia de Maldonado: posible error de ellos).
  Registro: hoja nueva `BD_Correcciones_Ingresos` (hoja del Gestor) con quién autorizó. Falta probarlo en vivo (credencial
  de pruebas: PRUEBA-01 en la copia de RRHH).
- **Punto 1 HECHO en pruebas: Gestor de pruebas @55 (`out/gestor-pruebas-54` = gestor-pruebas-53 + `fix21-correo-al-pos.js`)
  y POS de pruebas @30 (`pos-30`).** Ojo: ya había un fix20 (orden como el PDF); este es **fix21** (`fix21/servidor.js`,
  `fix21/cliente.html`, pruebas `test-fix21.js` 7 bien, con el XML real de Dávila y el Código.js completo del Gestor).
  - Disparador cada 10 min `xmlCorreoAlPos` (cuenta districauchos7, correos de la última semana con la etiqueta "Facturas
    XML"): cada FACTURA nueva entra a BD_Facturas_XML **sin ID_Registro** (Registrado_Por = CORREO, proveedor por RUC o la
    razón social), con sus productos y POR REVISAR → ya sale en el POS. Las notas de crédito no entran solas. El XML se
    lee en el servidor con `xmlLeerServidor_` (copia del lector de la página; la prueba compara que lean igual).
  - Esas filas NO cuentan como registradas: siguen en "📬 Facturas del correo" (con aviso "📦 Ya está en la recepción del
    POS (estado)"). Al registrar o vincular, se completa **la misma fila** (el POS usa su ID_XML) y `xmlLigarRecepcion_`
    aplica a la factura el crédito por faltantes que la bodega dejó "a favor" (BD_Creditos_Aplicados, Origen Faltante) y
    liga las devoluciones (ID_Factura/N_Factura); si el proveedor elegido tiene otro nombre, lo corrige en ambos.
  - "PAGAR A": recuadro **📦 Revisión en bodega** por factura (`recepResumenParaPago`): ✅ llegó todo bien / ⚠️ con
    novedades (faltó ×n con su crédito, devoluciones, de más, novedades) / ⏳ revisando (n de m) / ❗ sin revisar.
  - POS: la lista marca "📬 Llegó por correo · todavía no está registrada en el Gestor"; el crédito por faltante dice que se
    aplica cuando la registren.
  - **Instalado (05/12 noche, el usuario corrió `instalarCorreoAlPos` con districauchos7):** entraron solas 11 facturas
    (Jaroma, Cerón ×4, Magiaty, Sanautopartes, Datafast ×2, Parra Correa). Datafast (datáfono) y Parra no son mercadería →
    **Gestor @56 / POS @31**: "🙈 No es para registrar" también la saca del POS (estado "OCULTA (no es mercadería)", solo si
    la bodega no la empezó; `xmlQuitarDelPos_`). `test-fix21.js` 8 bien. Falta probar en vivo.
  - **Mejoras (Gestor @57 / POS @32):** 1) recuerda los correos ya revisados (propiedad XML_CORREO_VISTOS, id → fecha,
    se olvidan a los 9 días) y solo abre adjuntos de los nuevos: de ~25–50 min/día a ~3–5 (districauchos7 es @gmail.com
    → 90 min/día de disparadores; el plan Google One "Plus" no cambia eso). `xmlCorreoAlPos(30)` desde el editor revisa todo.
    2) lee el correo sin candado; el candado solo al escribir; si está ocupado no marca como vistos y reintenta.
    3) hoja `BD_Correo_XML_Estado` (hora + resultado) → el POS muestra "📬 Correo revisado hace X min" (`recepEstadoCorreo`),
    en rojo si pasa de 60 min. `test-fix21.js` 12 bien.
    Para el Gestor real: aplicar fix21 a `gestor-final` y repetir el paso con su script (solo con "publica").
- **Dudas del cliente probando (05/12 noche, `512_duda*.jpeg`):**
  - "El Gestor dice 1 devolución por confirmar y el POS no la muestra": era una banda 7PK1790 de Sanautopartes ($17.09)
    registrada por Henry en **Tabiazo**; miraba el POS de **Maldonado** (cada POS lista solo las de su local, a propósito).
    Arreglos: Gestor @58 (`fix22-devoluciones-local.js`, va después de fix21) dice "por confirmar en Tabiazo"; POS @33
    (`dev-otros.js` + `dev-otros/servidor.js`, va después de ingresos.js) avisa al final de la ventana cuántas hay en otros
    locales (`devProvPendientesOtros`), sin dejar confirmarlas desde ahí.
  - "Guardé la factura y en la barra no se actualizan las cantidades": el servidor sí cargó (Magiaty 001-002-000156022
    RECIBIDA OK, 1110.03112'MGT con reparto 2/1/1/1, Stock_Aplicado 20:56), pero la barra usa `INVENTARIO_LOCAL`, que el POS
    lee del Consolidado solo al abrir la página. POS @33: `posRefrescarInventario()` (en recepcion/cliente.html) lo vuelve a
    leer en silencio después de terminar factura, crear productos, llegó después, cargar en espera, corregir ingresos y
    confirmar llegadas. No pude leer el Consolidado de la copia (la cuenta de servicio no tiene acceso a las copias del POS):
    si después de F5 sigue mal, revisar si algo reescribe el Consolidado.
- Para rearmar el POS de pruebas: copiar `base-pos-8` → `node recepcion.js` → `node traslados.js` → `node ingresos.js` → `node dev-otros.js` → `facturas-por-mes.js` → `ingresos-costo.js` → `productos-largos-pos.js` → `modo-claro-pos.js` →
  `npx @google/clasp push -f` y `deploy -i AKfycbyD87Nmjb9W…` (cuenta por defecto).

**2026-12-04 (noche) — Pedidos del cliente del 04/12 (`out/cliente/requisitos 2026-12-04.txt`, `412_punto1-3.jpeg`), listos
para el POS de pruebas @19 (carpeta `out/pos-pruebas-scripts/pos-19` = base-pos-8 + `recepcion.js` + `traslados.js` nuevo;
pruebas: `test-recepcion.js` 41 bien, `test-traslados.js` 14 bien). **Publicado en el POS de pruebas @20** (2026-12-04; @20 = botón renombrado a "Confirmar llegadas" porque ya existía "Traslados";
push/deploy hechos por el usuario: el permiso automático no me deja publicar).
- Punto 1 (traslados): hoja nueva **"Traslados por confirmar"** en el archivo de bodega. Los 4 envíos que llevan mercadería a
  un local (reparto de la recepción, registrarEnvioTransferencia, registrarLoteSolicitudes, despacho de logística) anotan
  cada producto PENDIENTE; si el local tenía stock negativo, fila AJUSTE → LOCAL (se pone en 0) y queda marcado. En la
  sucursal: aviso flotante (cada 3 min) + botón "📦 Traslados" → por orden: ubicación (col G del inventario del local +
  Consolidado) y cantidad física vs. sistema (col M); si no cuadra: motivo (AJUSTE / REVISIÓN FÍSICA / DAÑO / OTRO + nota)
  → fila AJUSTE ↔ LOCAL "AJF-…" en Historial de transferencias. Pestañas "Enviados" (Matriz ve qué falta confirmar y manda
  por WhatsApp el reporte de negativos) e "Historial de ajustes".
  **Probado en vivo 2026-12-05** (Tabiazo → Maldonado 2 u del 15300, confirmado por MILI, ubicación PERCHA 3 ✅). Salió un
  error y se arregló en **@21**: "lo que dice el sistema" se leía de la hoja del inventario del local (col M), que tarda en
  contar el traslado (decía 1, la caja ya decía 3) → quien contara bien habría tenido que "ajustar" +2 y se duplicaba. Ahora
  sale del Consolidado (`trasStockSistema_`); prueba nueva en `test-traslados.js` (15 bien). Falta probar: ajuste con
  motivo, negativo + reporte por WhatsApp, etiquetas desde una factura, códigos.
  @22–@24 (2026-12-05): 2.º envío probado (4 u, sistema 7 = caja ✅; con otro número sale el motivo ✅). Ventana: encabezado
  "Sistema" corto, el aviso flotante se esconde con la ventana abierta, "⬇ Faltan N: se restan / ⬆ Sobran N: se suman",
  y `table-layout:auto !important` (el POS pone `table { table-layout: fixed }` a todas las tablas → textos encimados;
  la recepción ya lo tenía). Quedó PENDIENTE en Maldonado el envío de 4 u del 15300 (para que el usuario pruebe el ajuste).
  ✅ Ajuste con motivo probado (sistema 7, físico 5 → −2, AJUSTE + nota; caja Maldonado 7 → 5; historial ok).
  Visto: el POS deja a Matriz enviar sin stock (Tabiazo quedó en −4 con el 15300); así es hoy, comentarlo al cliente.
  ✅ Negativo probado (Maldonado → Tabiazo 1 u del 15300, Tabiazo estaba en −4: fila en rojo, sistema 1, aviso con
  "estaba en negativo", Enviados con el negativo y botón WhatsApp con el reporte). @25: el reporte decía "📦 Traslados →
  Por confirmar" (el emoji llegaba roto a WhatsApp) → ahora 'menú "Confirmar llegadas"'; "1 estaba/estaban"; textos de la
  tabla ya no se cortan (el POS tiene `td { white-space:nowrap; overflow:hidden; text-overflow:ellipsis }`). Ojo: tras
  publicar, la página /exec tarda ~1 min en servir la versión nueva. Queda PENDIENTE en Tabiazo esa llegada (1 u).
  ✅ REVISIÓN FÍSICA probada (Tabiazo: sistema 1, físico 3 → +2, HENRY; caja Tabiazo 3, Maldonado 4).
  ✅ Etiquetas y código nuevo sin símbolos probados por el usuario (2026-12-05). ✅ Buscador: 8'94258'285'0 encuentra el
  16000 (OEM 8-94258-285-0). **Los 3 puntos del 04/12 quedan listos en pruebas** → que el cliente los pruebe; para el
  sistema real hace falta Chris (quien mueve el POS real) y avisarle del límite de la fila 9894. El stock sigue llegando al instante (RECIBIDO).
  Envíos sueltos se agrupan por origen y día; los de una factura por "REC <número>".
- Punto 2 (etiquetas): la prueba del cliente falló porque creó 15410-DAV en la COPIA de pruebas y buscó en la app de
  Etiquetas, que lee el inventario REAL. Además su app busca solo código y alterno J: no ve nuestros 3.º/4.º códigos ni
  "Codigos por proveedor" (con 15410 de Dávila sacaría NUESTRA manguera 15410). Ahora la recepción imprime las etiquetas
  ella misma (mismo formato: logo, código vertical, descripción, código de barras quickchart, precio en clave 1=A…0=J;
  pequeña 50×40 o grande 98×48; cantidad por producto). Ojo real: InventarioTabiazo/Cusubamba = ARRAYFORMULA hasta la fila
  **9894** de Codigos Existentes (último código en la 9318): pasados ~576 productos nuevos, dejan de verse → avisar a Chris.
- Punto 3 (códigos): productos nuevos solo con letras y números (`recepCodigoLimpio_`; sugerido 15350DAV) en la recepción y
  en el formulario "nuevo producto" del POS; el buscador de caja encuentra 15410-65D00 aunque el escáner lea 15410'65D00
  (si coinciden 2 productos no elige). Reporte de lo existente: `out/reportes/codigos-con-simbolos-2026-12-04.csv` (2.317
  con símbolos, 1.687 con apóstrofo, 107 de prioridad alta: espacios, saltos de línea, letras griegas/rusas, 2.81E+205;
  168 chocan al quitar símbolos = posibles repetidos).

**2026-12-04 (tarde) — Inicio/Totales en $0 para Tabiazo y Cusubamba (2.ª vez):** causa: `Base de datos de ventas
districauchos`!A1 es un IMPORTRANGE del archivo principal (muy pesado); cuando falla, las SUMIFS dan $0 (todo el año)
y el cupo de compras del POS/Gestor (lee Totales) sale mal. Se recuperó solo (a las ~15:00 ya marcaba bien). Arreglo
listo en `out/reparacion-ventas/CopiarVentas.js` (copia valores cada 5 min, no pisa con lecturas incompletas,
respaldo para C11:C13, `desinstalar` para volver atrás). **Pendiente:** que lo instale la cuenta dueña del archivo
Inicio (nosotros solo leemos sus hojas).

**Cierre de sesión 2026-12-04 — Recepción de facturas del correo (POS de pruebas @18):** etapa A + B + pedidos del cliente
del 2026-12-04 hechos y Terminar probado en vivo con Dávila (detalle en §7, "Recepción de mercadería"). Código fuente:
`out/pos-pruebas-scripts/recepcion.js` + `recepcion/servidor.js` + `recepcion/cliente.html`, pruebas `test-recepcion.js` (40 bien).
Para volver a publicar: copiar `out/pos-pruebas-scripts/base-pos-8` (POS de pruebas @8, con su `.clasp.json`) a una carpeta
nueva, `node recepcion.js <carpeta>`, `npx @google/clasp push -f` y `deploy -i AKfycbyD87Nmjb9W…` (cuenta por defecto).
Lo publicado hoy (@18) queda en `out/pos-pruebas-scripts/pos-publicado-18`; el Gestor de pruebas @53 en `out/gestor-pruebas-53`
(se publica con `-u districauchos7`). Siguiente: probar en vivo resolver en espera / ubicaciones / llegó después, respuesta del
cliente sobre el +130 % (¿sin o con IVA?), etapa C (etiquetas), y cancelar WordPress antes del 9-dic.

**Sesión 2026-11-27 — Gestor de pagos (copia de pruebas, ✅ lista para entregar al cliente, deploy @27):** trabajo en
`out/gestor-pruebas` (no versionado; el Gestor real NO se tocó; la copia está abierta a cualquiera por pedido del cliente,
ese `appsscript.json` no se copia al real). Hecho: suma automática al marcar facturas en el cheque, panel "Últimos pagos",
grupos de empresas más claros, **lista única de deudas** (vencidas primero, plazo y tipo), **📄 Cuenta** por proveedor
(FAC/DOC, ajustes arrastrados, estado de cuenta con archivo y comparación), **💸 Preparar pago** (corte hasta el mes
pasado, créditos que no gastan cupo, total a pagar) y **🧮 asistente de cheques 10/20/30** (máx. cupo/3 por fecha y
cupo del mes). Hojas nuevas en la BD de pruebas: BD_Ajustes_Proveedor, BD_Estados_Cuenta, BD_Creditos_Aplicados y
columna P Tipo_Doc en BD_Facturas. Detalle de pedidos y respuestas: `out/cliente/`.

**Sesión 2026-11-25 — Botón grande de la IA de Google (✅ publicado 2026-11-25):** pedido del cliente (captura
`out/capturas/requisito.jpeg`): en los locales no encontraban el botón chico de los resultados. Ahora es una píldora
negra grande con destellos y halo de colores que gira (`.ai-glow` en globals.css; quieto con "reducir movimiento") y
debajo el aviso grande: toca **"Sí, continuar"** (algunos vendedores tocaban "No, gracias"). Esa ventana es de
Google y no se puede quitar desde la página. Revisado en compu; falta verlo en un celular.

**Sesión 2026-11-24 (e) — Margen en celular (✅ publicado 2026-11-24):** la tarjeta de la placa y el
carrusel iban de borde a borde con esquinas redondeadas (se veía "pegado"); ahora llevan el margen de 16 px de la página.

**Sesión 2026-11-24 (d) — Ajustes de resultados y pie (✅ publicado 2026-11-24):** pedido del usuario.
- Recuadro de la IA de Google siempre **arriba** de los resultados (antes, si había coincidencia, iba al final y no se veía).
- Tarjetas: vuelve el visto **"✓ Compatible con tu …"** cuando el inventario registra la marca y modelo del vehículo
  activo (antes solo salía con datos por año: "✓ Sirve para tu Aveo 2011").
- Pie: Instagram y TikTok uno al lado del otro, ícono arriba y nombre abajo (en compu "INSTAGRAM" se salía), sin el usuario.

**Sesión 2026-11-24 (c) — Ficha de la placa en ventana emergente (✅ publicado 2026-11-24):** pedido del
usuario: la ficha hacía crecer la tarjeta del inicio y descuadraba el carrusel. Ahora sale en un `<dialog>` (hoja desde
abajo en celular, centrada en compu; ✕, Esc o tocar afuera la cierran) y queda "Ver de nuevo" sin gastar otra consulta.

**Sesión 2026-11-24 (b) — Rediseño "como Mansuera" (✅ publicado 2026-11-24):** pedido del cliente.
- Menú ☰ a la izquierda (`MenuDrawer`, `<dialog>` nativo): secciones, categorías, "Buscar por placa" y redes. La fila
  de secciones solo se ve en pantallas grandes.
- Logo más grande + fila de marcas en blanco debajo, como el letrero de los locales (`BrandStrip`, usa public/marcas).
- Inicio: pantalla de promociones (`PromoCarousel`, contenido en `src/content/promos.ts`: texto, banner o video) a la
  izquierda y "Encuentra el repuesto" con la placa en grande (estilo placa de Ecuador) a la derecha (`FinderCard`).
  Botón "Buscar por placa" de la barra de Mi garaje ahora amarillo y con ícono.
- Pie: WhatsApp, Instagram y TikTok grandes y con sus colores (`SocialLinks`), logo y marcas.
- Limpieza (pedido 2026-11-24): se quitó lo repetido. Placa solo en grande en el inicio (el botón chico de Mi garaje
  se fue; el menú lleva a `/#buscar`); sin pestaña "por nombre" (ya está el buscador del encabezado); sin la fila de
  secciones del encabezado (están en el menú); sin la promoción "busca por placa"; WhatsApp como **globo fijo abajo a
  la derecha** (`WhatsAppFloat`) en vez de botones en pie y menú; marcas solo bajo el logo de arriba. En celular la
  placa va antes que las promociones.
- Material del cliente en el carrusel (6 promociones): video de importación (del "video estándares de calidad",
  seg. 24–56, sin barras negras, 3 MB), banners Hilux buje 48655-0K010, mangueras de radiador y Aveo/Sail guardapolvo
  96391553 (capturas de Instagram recortadas para quitar el ícono de silencio), video de horarios y locales, y estabilizadoras (reemplazó a la de envíos, pedido 2026-11-24).
  Cada una con botón a su producto o página. Detrás de los banners/videos verticales va la misma imagen difuminada; los
  controles y el botón van en una franja debajo (no tapan nada). Originales en `out/videos/` (no se versiona; se
  ignoró el video largo y el de bujes, que es una entrevista larga). Si el cliente manda los banners originales (sin
  Instagram), reemplazar en `web/public/promos/`.

**Sesión 2026-11-24 — OEM con la IA de Google desde la ficha de la placa (✅ publicado 2026-11-24):**
- Prueba a ciegas de 15 piezas del inventario (`out/ia-oem/`): Gemini 5/15 aciertos y 8 errores (4 "seguridad alta"),
  ChatGPT 0 (11 "no sé"), Claude 0 (13 "no sé"). Conclusión: **no mostrar un OEM de IA como dato de la página**.
- El cliente ya usa el **Modo IA de Google** (gratis) y pidió: placa → carro exacto → OEM con fotos y despiece.
- Hecho: en la ficha de la placa, campo "¿Qué repuesto buscas?" + botón "Buscar en nuestro inventario" (búsqueda con
  el carro exacto) + enlace "Buscar el OEM con la IA de Google" (`google.com/search?udm=50&q=…` con marca, modelo,
  año, motor y chasis). Sin costo de IA.
- Al pagar, si el vehículo del garaje es el de la placa consultada, la placa se llena sola y el **chasis va en el
  pedido** (`web/src/lib/last-plate.ts`, se borra al cerrar sesión).
- (2026-11-24, tarde) Pedido del cliente: la pregunta a Google pide **medidas y foto** (no despiece) para comparar
  con otro repuesto de iguales medidas; y en **los resultados de búsqueda** con vehículo hay un recuadro "Buscar OEM y
  medidas con la IA de Google" (amarillo arriba si no hay coincidencia exacta, discreto abajo si la hay), con los datos
  de la última placa si es el mismo carro (`GoogleOemBox`, `lib/google-ai.ts`). Google ahora pide confirmar toda
  pregunta que llega por enlace ("Sí, continuar"); por eso la pregunta es corta (con la larga había que desplazarse).
- Vendedores: `PLATE_STAFF_EMAILS` (correos de sus cuentas) → 150 placas/día por cuenta en vez de 12/hora por IP.
- Pendiente: que el cliente cree las cuentas de los vendedores y nos pase los correos → ponerlos en el `.env` del
  servidor; probar en vivo que el chasis llega en el correo del pedido.

**Sesión 2026-11-23 (b) — Buscar por placa (✅ publicado 2026-11-23, probado en vivo con PBS-8958):** pedido del cliente, como Mansuera
(captura `out/capturas/mansuera placas.png`). Cambia la decisión de §7 fila 6: el cliente contrata un proveedor.
- **Proveedores comparados:** consultas.ec (elegido: marca, modelo, año, clase y chasis; **1 crédito por placa**,
  prepago desde $1/20 hasta $80/8.000; $10/500 = $0,02; probado con PBS-8958 = Aveo Emotion 1.6 2011 igual que
  Mansuera, PDP3622, POR0039; **no devuelve datos del dueño**). Placa API.ec/RegCheck: $0,02 pero compra mínima real
  **$20/1.000** (la web dice "bloques de 100": texto genérico), 0 créditos de prueba, soporte fuera hasta el 28-nov.
  DataCil: sin año ni chasis, $0,10–0,26. Verifik: sin precios públicos. Cuenta de consultas.ec: correo del usuario,
  compra de $1 (20 créditos, sin recarga automática ni tarjeta guardada); quedan ~16. Recargar en consultas.ec/cuenta.
- **API:** `Api/Plates/PlateEndpoints.cs` → `GET /api/plate/{placa}` (y `/api/plate/status`). Tabla `plate_lookups`
  (encontradas **para siempre**, decisión del cliente; no encontradas 1 día: repetir una placa no gasta) y `plate_lookup_usage` (tope diario de
  consultas pagadas `PLATE_DAILY_LIMIT`, 150 por defecto). 12 búsquedas/hora por IP. Aviso en el log con ≤ 20 créditos.
  El proveedor responde 503 "la ANT no responde" sin cobrar (también con placas que no existen) → no se guarda.
  `Core/Vehicles/Plate.cs` (normaliza: "POR-039" → POR0039, motos AB123C; año por el 10.º carácter del VIN de respaldo)
  y `VehicleExtractor.MatchSingle` (marca + modelo de la ANT → catálogo por el alias más largo: "LUV D-MAX" → D-Max).
  La API ahora monta `./data` (vehicles.json). Clave `CONSULTASEC_KEY` en `.env` (sin clave el botón no aparece).
- **Web:** botón "Buscar por placa" en la barra Mi garaje → `PlateSearch.tsx` (ficha: placa, marca, modelo, año,
  cilindraje, tipo, chasis) → "Buscar repuestos para mi vehículo" lo guarda en el garaje y abre /buscar. Ruta
  `/api/placa` (revisa Origin). Si el modelo no está en el catálogo: todos los de la marca; si la marca no está: aviso.
  Política de privacidad: se agregó la placa y Consultas.ec (**avisar al cliente del cambio**).
- `CONSULTASEC_KEY` y `PLATE_DAILY_LIMIT=150` ya están en el `.env` del servidor (respaldo `.env.bak-*`). **Falta:** recargar créditos (quedan ~15) y avisar al cliente del cambio en la política de privacidad.

**Sesión 2026-11-23 (✅ publicado 2026-11-23): cuentas de clientes** (pedido del cliente: registro e ingreso
con **usuario y contraseña**, opcional; sin cuenta todo sigue igual). Usuario = correo (sin correo no hay cómo recuperar).
- API: `Core/Accounts/Passwords.cs` (PBKDF2-SHA512 210 000 vueltas, sal propia; reglas: ≥ 8, no obvias, sin el correo),
  `Data/AccountRepository.cs` (tablas `customers`, `customer_sessions`, `customer_password_resets` y `orders.customer_id`;
  tokens solo como SHA-256), `Api/Accounts/AccountEndpoints.cs` (`/api/account/*`: register, login, logout, me, profile,
  garage, orders, password, password/forgot, password/reset, delete) y `AccountMailer` (Brevo, enlace con el token después de
  `#`, vale 30 min, una vez). Bloqueo: 5 intentos fallidos → 15 min. Límite por IP (X-Client-IP): 10/min ingresar/registro,
  5/h correos. Sesión 30 días; cambiar/restablecer la contraseña cierra todas. Al pagar con sesión el pedido se liga a la
  cuenta y, si no tenía datos, se guardan.
- Web: cookie httpOnly `dc_session` + `dc_name` (solo el primer nombre, para "Hola, Juan" sin volver dinámicas las
  páginas). `src/lib/session.ts`, `app/api/cuenta/[accion]` (revisa Origin), páginas `/cuenta`, `/cuenta/ingresar`,
  `/registro`, `/olvide`, `/restablecer` y `/privacidad` (LOPDP; **pedir al cliente que la revise**), "Ingresar" en el
  encabezado, `GarageSync` (junta el garaje del navegador con el de la cuenta), el pago se llena solo. Cerrar sesión
  borra el garaje del navegador (equipos compartidos).
- Probado en local: registro, ingreso, perfil con errores, garaje entre "equipos", contraseña mala, bloqueo, cambio de
  contraseña, enlace de recuperación (y que no sirve dos veces), eliminar cuenta. **Sin probar en local** (el pago está
  apagado aquí): datos que se llenan solos al pagar y "Mis pedidos" → probar con la compra real de $1.
- En vivo: páginas 200, /cuenta sin sesión → /cuenta/ingresar, tablas creadas. **Falta**: que el usuario cree su
  propia cuenta en vivo y pruebe "¿Olvidaste tu contraseña?" (correo real por Brevo). La compra de $1 con sesión ✅.
- "Repite la contraseña" en registro, recuperar y cambiar (pedido del cliente). El cliente **aprobó la política de privacidad** (2026-11-23).
- Para después: "repetir pedido", verificar el correo al registrarse, ver la lista de clientes en el panel de pedidos.

**Sesión 2026-11-22 (✅ publicado, sync 386):**
- **Inicio con imágenes, como Mansuera** (pedido del cliente, capturas `out/capturas/categorias.jpeg` y `marcas mansuera.jpeg`).
  - *Marcas:* cuadritos con logo, nombre y cantidad (18 marcas). Logos en `web/public/marcas/` y lista en
    `web/src/content/marcas.ts`: Simple Icons (CC0, pintados con el color de la marca) + Chery y GWM de Wikimedia
    (dominio público). Daewoo y Datsun los mandó el cliente (`daewoo.webp`, `datsun.webp`); las demás marcas sin logo salen con su nombre. El
    cliente pidió **sin** la leyenda de "marcas de sus dueños".
  - *Categorías:* tarjeta 4:3 con foto, nombre, ejemplos escritos a mano (`categoryExamples` en `marcas.ts`) y
    "Ver N productos". La foto sale sola de un repuesto con foto de esa categoría (disponible, VCH, clase A y más
    stock primero, en `GetCategoriesAsync`). El cliente puede elegirla subiendo a la carpeta de Drive
    `CAT-{categoría}.jpg` (ej. `CAT-Filtros.jpg`; tildes y mayúsculas no importan) → tabla `category_images`.
    Sin ninguna foto todavía: Filtros (sale en el inicio), Lubricantes, Eléctricos, Perfiles, Cables, Válvulas y
    Rodamientos → pedir al cliente `CAT-Filtros.jpg` primero.
  - `ProductImages.Key` ahora quita tildes (para `CAT-Válvulas`). 201 pruebas.
- **Reseñas de Google** (pedido del cliente: poner las buenas en la página). Revisados los 3 perfiles de Maps:
  Tabiazo 4,0★ (4), Cusubamba 5,0★ (2, sin texto), Maldonado 4,0★ (4). Solo 3 buenas con texto, muy cortas, y una
  **de 1★ de hace 3 semanas** (buje equivocado, devolución pendiente) que sale primera en Tabiazo y Maldonado →
  **no se armó la sección todavía**; se le recomendó al cliente responderla. En su lugar, para juntar reseñas:
  - `googlePlaceId` por local en `negocio.ts` (sacado del enlace de Maps) y `reviewLink()`; enlace
    "★ Déjanos tu reseña" en cada `StoreCard` (inicio y /locales). Los 3 enlaces se probaron: abren el local correcto.
  - `out/resenas/` (no va a git): `ENLACES-RESENAS.txt` para WhatsApp, `qr-*.png` y `tarjeta-resena-*.png`
    (1200×1650, para imprimir en el mostrador).
  - Cuando haya 8–10 reseñas buenas con texto: sección "Lo que dicen nuestros clientes" (elegidas a mano, texto
    sin cambiar, nombre + inicial, calificación real de Google y "Ver todas"). **Sin** datos estructurados de
    reseñas (Google no acepta reseñas puestas por el mismo negocio).

## Antes (2026-11-21)

**Sesión 2026-11-21 (todo publicado y en GitHub hasta 66640ca):**
- **Fotos de productos:** 380 fichas con foto. Tandas 1 y 2 subidas a mano (`media/productos`, `./deploy.sh --fotos`).
  La carpeta de Drive del cliente ya publica sola cada 5 min (detalle en §7, "Fotos de productos"); el cliente
  ya subió 14. Las fotos de Drive salen **sin revisión**: revisarlas de vez en cuando
  (`docker exec districauchos-worker-1 ls /app/drive/fotos`). Fichas sin OEM usan su código o código alterno.
- **Barra "Mi garaje"** con marca, modelo, año, cilindraje y categoría (pedido del cliente, como Mansuera). Ver §7.
- Listas para el cliente en `out/fotos-productos/`: `FOTOS-VCH-TANDA-02.csv` (OEM, nombre, descripción) y
  `FOTOS-VCH-SIN-STOCK.csv` (los 10 VCH sin stock).
- **Siguiente:** pedir al cliente el permiso escrito de los dueños de las fotos; revisar la barra en un celular;
  compatibilidades siguen esperando la revisión de las 189 filas.

### Antes (2026-11-19)

**PayPhone: conexión OK**
- Causa del 401: la aplicación vieja era de **tipo API**, que no puede usar el Botón de Pagos. No se tocó.
- Con la cuenta de desarrollador que prestó el cliente se creó una **aplicación nueva tipo Web**:
  - plataforma .NET;
  - dominio `https://districauchosvch.com`;
  - respuesta `/pago/respuesta`.
  Su Token está en `.env` y **funciona**: la API crea el pedido y PayPhone devuelve el `payUrl`.
- **Store ID:** se deja **vacío** (`PAYPHONE_STORE_ID=`): los pagos van a la tienda principal. Probado OK el 2026-11-19 con la configuración real de `.env`. No es ningún campo de la aplicación de desarrollador (Identificador, Clave secreta, etc.); está en PayPhone Business, en Tiendas, y solo hace falta si el cliente quiere los pagos en una sucursal concreta.
- Abrir el `payUrl` fuera del dominio real (con curl desde local) muestra "No autorizado". Es lo esperado: PayPhone exige que el pago venga de `districauchosvch.com`. **La página de pago y el cobro de $1 se prueban en el servidor** (Semana 4).

**Cómo repetir la prueba de conexión** (no cobra nada):
1. `SITE_URL=https://districauchosvch.com PAYMENTS_MODE=payphone docker compose up -d api`
2. `POST /api/orders` con un producto de $1 → la respuesta debe traer `payUrl`.
3. Abrir el `payUrl`: debe decir "Pagar a Districauchos $1.00". **No pagar.**
4. Volver a la normalidad: `docker compose up -d api`. Borrar el pedido de prueba de la tabla `orders`.

**Servidor (creado 2026-11-19)**
- ffxf, **cuenta propia del cliente** (pagada por él). `districauchos-1`: Nano, Montreal, Ubuntu 24.04, IPv4 `23.159.52.27`. Renueva el 19 de cada mes.
- Acceso: `ssh -i ~/.ssh/districauchos_ed25519 ubuntu@23.159.52.27` (usuario `ubuntu` con sudo; root no entra). La clave `districauchos_ed25519` es solo para este cliente y está solo en la computadora del desarrollador.
- Se creó con "solo clave": **no hay contraseña de consola VNC**. Hay que crearla si hace falta una entrada de emergencia.
- **Preparado (2026-11-19):**
  - sistema actualizado, zona horaria America/Guayaquil y actualizaciones de seguridad automáticas;
  - SSH solo con clave, sin root (`/etc/ssh/sshd_config.d/00-districauchos.conf`);
  - firewall ufw con 22, 80 y 443; fail2ban para sshd;
  - swap de 2 GB (swappiness 10);
  - Docker 29 + Compose, con registros limitados a 3×10 MB.
- **Ojo:** Docker publica sus puertos saltándose ufw. En producción, todo puerto de contenedor va en `127.0.0.1:` salvo el proxy web (80/443).
- **Página instalada (2026-11-19):**
  - responde en `http://23.159.52.27`, todavía sin dominio;
  - primera sincronización: 3.902 fichas (2.899 disponibles);
  - 65 precios por mayor del Excel cargados por túnel SSH;
  - pagos `off`;
  - los puertos internos (8080, 3000, 5433 y 7700) están cerrados desde internet.
- **Publicar cambios:** `./deploy.sh` (construye aquí, sube solo las imágenes que cambiaron y reinicia). Solo configuración: `./deploy.sh --files`. Exige que todo esté en commit.
- **`.env` del servidor:** copia del local con contraseñas **nuevas** (Postgres, Meilisearch y ADMIN_TOKEN, generadas en el servidor) más `COMPOSE_FILE`, `COMPOSE_PROFILES=web` y `SITE_ADDRESS=:80`. Para cambiar a HTTPS: `SITE_ADDRESS=districauchosvch.com, www.districauchosvch.com` y `docker compose up -d caddy`.
- Chrome fuerza HTTPS, así que por IP no se ve en el navegador (curl sí). Se verá al cambiar el dominio.
- Plan acordado: publicar **directo en districauchosvch.com** (sin subdominio de borrador). El cliente revisa en vivo y la página de WordPress.com queda un mes de respaldo.

**Cloudflare (2026-11-19)**
- Cuenta **del cliente**, plan Free, zona `districauchosvch.com`. Nameservers: `janet.ns.cloudflare.com` y `justin.ns.cloudflare.com`, ya guardados en WordPress.com. DNSSEC estaba apagado.
- Registros importados apuntan **todavía a WordPress.com** (`A` 192.0.78.184 y .236, `www` CNAME), en **DNS only**. La página vieja sigue en línea.
- **Lanzamiento:**
  1. en Cloudflare cambiar los `A` a `23.159.52.27` y `www` a CNAME del dominio, con el **proxy activado**;
  2. SSL/TLS en **Full (strict)**;
  3. en el servidor, `SITE_ADDRESS=districauchosvch.com, www.districauchosvch.com` y `docker compose up -d caddy`.

**Correo de avisos de pedidos (2026-11-19)**
- **Brevo**, cuenta del cliente, plan Free (300 correos al día). Dominio `districauchosvch.com` **autenticado**, con los registros brevo-code, DKIM `brevo1`/`brevo2` y DMARC con `rua` de Brevo en Cloudflare.
- Remitente `Districauchos VCH - Pedidos web <pedidos@districauchosvch.com>`, una dirección que solo envía (no tiene buzón). Las respuestas van al comprador por Reply-To.
- Destino: `ORDERS_EMAIL_TO=districauchosich@hotmail.com`.
- `SMTP_*` cargados en el `.env` del servidor (`smtp-relay.brevo.com:587`). La clave la generó el usuario y pasó al servidor sin mostrarse.
- Correo de prueba enviado OK el 2026-11-19. **El cliente confirmó que llegó a su Hotmail.**
- No se usó la conexión automática Brevo↔Cloudflare, para no dar permisos sobre el DNS.

**LANZAMIENTO (2026-11-19)**
- Cloudflare: `A @ → 23.159.52.27` **proxied**; se borró el `A` viejo de WordPress (192.0.78.184); `www` CNAME **proxied**. SSL/TLS en **Full (strict)**.
- Caddy con certificados Let's Encrypt para `districauchosvch.com` y `www` (vencen en feb-2027; se renuevan solos por HTTP-01 a través de Cloudflare). `www` → raíz (301), http → https.
- `PAYMENTS_MODE=payphone` en el servidor.
- **Volver a la página vieja** (emergencia): en Cloudflare, `A @ → 192.0.78.184` (y .236), DNS only. El plan WordPress.com sigue pagado hasta el 9-dic-2026.
- Producto de $1.00 para la prueba real: `/repuesto/4881722010-caucho-perno-estabilizador-toyota-celica-82`.

**Arreglos post-lanzamiento (2026-11-19)**
- Celular: el inicio se ensanchaba (efecto "zoom" + franja blanca) por códigos OEM y títulos largos sin espacios. Tarjetas con `min-w-0` + corte de palabras largas, categorías con el número debajo en celular, y `overflow-x: clip` en html/body. Verificado a 320, 360 y 390 px.
- Ícono de pestaña: era el de Next. Ahora `favicon.ico`, `icon.svg` y `apple-icon.png` con el auto "VCH" del logo.

**Observaciones del cliente tras el lanzamiento (2026-11-19)**
- "alza cabina dmax" salía vacío y en su POS no. Dos causas, **arregladas**: (1) "Mi garaje" tenía un Aveo y filtraba todo → ahora, si con el vehículo no hay nada, se muestran los de todos los vehículos con aviso; (2) el reintento quitaba palabras desde el final y se quedaba con "alza" → ahora prueba quitando una palabra cada vez (`ProductIndex.DropOneWord`). Resultado: las 3 "Base cabina DMAX" igual que el POS.
- **Productos sin OEM: publicados (aprobado por el cliente 2026-11-19).** Cada código es su propia ficha con clave `COD:{codigo}` (`CatalogKey`), URL `/repuesto/cod-{codigo}-…`, y la web muestra "Código" en vez de "OEM". El catálogo pasó de **3.902 a 8.429 fichas** (5.540 disponibles); las URLs de las fichas con OEM no cambiaron. Si el cliente llena el OEM de un producto, pasa solo a la ficha agrupada (su URL `cod-…` deja de existir).
- Buscador: tolera 1 letra de diferencia desde 4 letras (`alza` → `ALZAS`); los códigos con apóstrofo (`DH'40`) se buscan exacto.
- "Como Amazon" (guardar el carro): ya existe sin cuenta (localStorage, hasta 5). No se hará login. Posible mejora: hacer más visible que quedó guardado.
- Cantidades: se mantiene la regla de no mostrarlas (competencia; la hoja no es en tiempo real y hasta tiene existencias negativas). Opción a consultar: etiqueta "Últimas unidades" sin número.

**Nuevos pedidos del cliente (2026-11-19, "como Amazon"; la compra de prueba de $1 queda para el final)**
1. ✅ **Cantidades publicadas (2026-11-19).** Suma de los locales con stock positivo (se probó la suma bruta, pero dejaba 512 productos con unidades como "Bajo pedido" por negativos sin cuadrar, que promedian -62). Reporte para cuadrar: `out/reportes/negativos_para_cuadrar_<fecha>.csv`. "12 disponibles", "¡Solo quedan 2!" (≤ 3, `LOW_STOCK` en `Availability.tsx`). Si piden más de lo que hay: "3 disponibles + 2 bajo pedido" en carrito, pago, WhatsApp y correo. Sincronización cada **10 min** (`SYNC_INTERVAL_MINUTES=10` en el `.env` del servidor). **Revisión de stock al pagar ✅ (2026-11-19):** al pulsar "Pagar", la API deja el pedido en `stock_checks` y avisa por `NOTIFY districauchos_stock`; el Worker (`StockCheckService`) lee solo las 4 pestañas de stock en paralelo (~3–4 s), actualiza esos códigos en Postgres y en el buscador, y reutiliza una lectura de < 20 s (cuida la cuota de Google). Si el stock bajó o aparece "bajo pedido" sin aceptar → la API responde 409 y la web refresca el resumen. Si Google no responde en 8 s, se sigue con la última sync. La API sigue **sin** la llave de Google.

**Foto del vehículo en "Mi garaje" ✅ (2026-11-19):** pedido del cliente "como Amazon". 116 de 118 modelos con foto real de **Wikimedia Commons** (solo licencias libres CC BY / CC BY-SA / CC0 / dominio público; se descartó Google Imágenes por derechos de autor). Archivos en `web/public/vehiculos/*.webp` (640×400, ~4,4 MB en total) y créditos en `web/src/content/vehicle-photos.json`; el crédito sale bajo la foto en /buscar y completo en `/creditos` (enlace en el pie). Faltan Fiat Premio y Fiat Siena (Wikimedia respondió 429; reintentar). Las fotos que puso el usuario en `out/foto-vehiculos/` NO se usaron: eran de internet (un modelo a escala y una foto publicitaria de Fiat). Si el cliente manda fotos propias: `out/fotos-vehiculos/marca-modelo.jpg` (sin crédito). Fotos revisadas a mano: Corsa = Chevrolet Classic, QQ = 1.ª generación, Wingle = Wingle 7.

**Tiempos de entrega como Amazon ✅ (2026-11-19):** reglas del cliente: despacho el mismo día L–V hasta las 17:00 (hora de Ecuador); domingos y feriados no se despacha (el sábado sí); Quito llega el día del despacho (gratis); provincia por cooperativa o Servientrega en 24–48 h (+$5); **Galápagos** por avión ~3 días (+$80, `ENVIO_GALAPAGOS`); exterior solo por WhatsApp. Bajo pedido suma `BACKORDER_DAYS` días laborables. Lógica en `web/src/lib/eta.ts`; se ve en la ficha ("recíbelo hoy si pides en las próximas 2 h"), en cada opción del carrito y en el resumen del pago. **Feriados en `web/src/content/feriados.ts`: actualizar cada año con el decreto oficial** (2027 calculado por la regla de traslado, falta confirmarlo). Códigos genéricos (3, 3A, 7A…): el cliente decidió dejarlos (2026-11-19).

**Página "Mi garaje" ✅ (2026-11-20):** versión propia del "Tu garaje" de Amazon (revisado con el usuario): `/mi-garaje` con el vehículo activo en grande (foto + crédito), tarjetas de los demás (hasta 5), agregar con **año opcional**, quitar, y "Repuestos para tu Aveo" por categoría con cantidades (`/api/garaje`). La barra de arriba enlaza a la página. El año viaja en la cotización y en el pedido ("Chevrolet Aveo 2012"); hoy no filtra. Campo opcional **"Placa o VIN"** al pagar: va en el texto del vehículo del pedido para que el vendedor confirme (no se consulta ninguna base). **Descartado:** búsqueda por placa (datos de la ANT ligados al dueño, LOPDP) y decodificar VIN (no sirve para carros de Ecuador).

### Mejora "Buscar por año" — fases (definidas 2026-11-20)

Objetivo: el cliente pone su carro y año (ej. Aveo 2007) y ve los repuestos que le sirven; solo se ocultan los que sabemos que son de otros años.

| Fase | Qué | Estado |
|---|---|---|
| 1 | Mi garaje con año (hasta 5 carros) | ✅ publicado |
| 2 | Piloto de 50 OEM investigados (aprendizaje: fuentes de Ecuador, tablas, el vendedor debe verificar) | ✅ hecho · ⏳ falta que el vendedor revise `out/compatibilidades/tandas/tanda-01-piloto/compatibilidades-piloto-50-FINAL.csv` |
| 3 | Años que ya están en las descripciones del inventario + filtro por año en el buscador | ✅ **publicado 2026-11-20**: 955 fichas con años (1.419 rangos), diccionario v2026-11-20 (+22 modelos y errores de tipeo). Probado en producción: "base" para Hilux = 19 sin año, 14 con 2008, 10 con 2020; Corolla 15 → 10 (2008) → 5 (2020) |
| 4 | Investigar los más vendidos sin año (tanda 2: 110 productos, otra IA) → reviso años → el vendedor revisa solo lo dudoso | 🔶 **esperando al vendedor**: años corregidos con las 31 tablas de Mansuera; piloto + tanda 2 = 158 productos, **92 con años**. Regla: se acepta solo si fuente de Ecuador/Colombia, confianza alta, el inventario menciona ese carro y sin contradicciones; se revisa solo lo dudoso **con años** (lo único que puede ocultar repuestos). Hoja para el vendedor: `out/compatibilidades/obsoleto/REVISION-VENDEDOR-1.csv` (69 filas, 33 productos). Todo junto: `out/compatibilidades/tandas/compatibilidades-TODO.csv` (scripts en el scratchpad: `oem/tanda2.py`, `oem/revision.py`) |
| 4b | **Tandas 3–5** (2026-11-20). Ya no quedan A/B sin años, así que son productos de clase C con más stock. **Tanda 3** revisada: `out/compatibilidades/tandas/tanda-03/tanda-03-FINAL.csv` (182 filas; tablas de Mansuera leídas por mí; 4 OEM con la misma tabla genérica de Aveo y la bobina con "Creta 2008" van a revisión). Filas para agregar: `out/compatibilidades/pestana/AGREGAR-AL-FINAL-tanda-03.csv` (172: 78 con Usar=Sí, 63 a revisar, 31 opcionales; nueva columna L "Tanda"). Simulación con las hojas reales: 215 filas aplicadas y 1.040 fichas con años. **Tandas 4 y 5** listas para la otra IA (`out/compatibilidades/tandas/tanda-04/tanda-04…`, `out/compatibilidades/tandas/tanda-05/tanda-05…`; quedan ~1.181 C). Hay 6 filas Sí que no se aplican porque el modelo no está en el diccionario (F-350, Verna, Optima, Opel, i30, Koleos): agregar modelos en la fase 6. El cliente revisa todas las tandas juntas cuando termine la importación **Tanda 3 en producción** (sync 124: 188 rangos de la hoja en 90 OEM; 1.040 fichas con años). **Tanda 4** revisada: `out/compatibilidades/tandas/tanda-04/tanda-04-FINAL.csv` (151 filas; 19 tablas de Mansuera; el termostato Renault con 23 versiones y el H1 en texto van a revisión) → `out/compatibilidades/pestana/AGREGAR-AL-FINAL-tanda-04.csv` (139: 75 Sí, 34 a revisar, 30 opcionales). Simulación: 289 filas aplicadas y 1.075 fichas con años. Filas Sí sin modelo en el diccionario: 15 (N200, Mazda 5, F-350, Verna, Optima, i30, Koleos, Focus, B1600, Sonic, S-Cross, Matiz, Opel) **Tanda 4 en producción** (243 rangos de la hoja en 125 OEM; 1.075 fichas con años). **Tanda 5** revisada: `out/compatibilidades/tandas/tanda-05/tanda-05-FINAL.csv` (139 filas; 23 tablas de Mansuera; la tapa disco Kia con Rio R, Soul y Picanto va a revisión) → `out/compatibilidades/pestana/AGREGAR-AL-FINAL-tanda-05.csv` (118: 70 Sí, 23 a revisar, 25 opcionales). Simulación: 356 filas aplicadas y **1.099** fichas con años. Filas Sí sin modelo en el diccionario: 23 → siguiente paso, agregar modelos (fase 6) **Tanda 5 en producción** (el usuario la subió). **Diccionario 2026-11-20b:** se agregaron 31 modelos (N200, Sonic, Matiz, FTR, NQR, NLR, Spin, Cobalt, Prisma, Joy, Super Carry y S-Cross de Suzuki, Verna, i30, Creta, Veloster, Optima, Soul, Seltos, Cadenza, Dyna/"dina", Echo, Mazda 5, B1600, F-350, Focus, Symbol, Koleos, Stepway, Saveiro, Damas). ISUZU pasa a ser alias de Chevrolet, y la marca de la hoja se resuelve con el diccionario. Equivalentes: Matiz (Chevrolet/Daewoo) y Super Carry (Chevrolet/Suzuki). Revisé ejemplos y no hay falsos positivos. Simulación: con carro 7.037 → 7.080; con años 1.099 → **1.127**; filas de la hoja aplicadas 356 → 378; solo queda sin reconocer "Opel Opel" | ✅ diccionario publicado (sync 127: 7.080 con carro, 1.127 con años) |
| 5 | Pestaña "Compatibilidades" en la hoja **principal** del cliente (la de "Codigos Existentes"), leída por el Worker (solo lectura) | ✅ **en producción** (2026-11-20). El usuario importó la pestaña en la hoja "Inventario" con permiso del cliente. Sync 111 ok: 136 rangos de la hoja en 66 OEM; las fichas con años pasan de 955 a **1.016**. Verificado en la ficha `/repuesto/96352644-distribuidor-agua-chevrolet-aveo`: Aveo, Chevy Taxi, Aveo Emotion y Aveo Family con motor y años. Queda pendiente que el vendedor llene "Usar" en las 69 filas con "¿Revisar?" = Sí. Columnas: OEM · Producto (solo referencia) · Marca · Modelo · Motor · Año desde · Año hasta · **Usar** (solo "Sí" cuenta) · ¿Revisar? · Por qué · Fuente. Pestaña opcional: si no existe, aviso `compat_tab_missing` y la sync sigue. La hoja agrega el carro si la descripción no lo decía y sus años (source `hoja`, con versión y motor para mostrar: "Aveo Family · 1.5"). El modelo de la hoja se lleva al del diccionario con el extractor; OEM sin ceros a la izquierda también empata (Sheets los quita). Archivo para pegar: `out/compatibilidades/pestana/PARA-PEGAR-pestana-Compatibilidades.csv` (258 filas: 143 Usar=Sí automáticas, 69 ¿Revisar?=Sí para el vendedor, 46 opcionales sin años). Simulación con las hojas reales (`vehicles-report --compat-file`): 143 filas aplicadas, fichas con años 955 → 1.016. Se quitó la prueba local `COMPAT_FILE` / `web/src/lib/compat.ts`. **Falta:** publicar; el cliente crea la pestaña y pega el archivo; el vendedor llena "Usar" en las filas "¿Revisar? = Sí" (reemplaza a `REVISION-VENDEDOR-1.csv`) |
| 5b | **Mapa de locales** (pedido del cliente 2026-11-20, inspirado en "Agencias" de Mansuera; sin la franja de tutorial, que no la quiso). Leaflet + OpenStreetMap (sin clave ni cookies de Google) con un pin rojo por local; al tocarlo se ve dirección, teléfono y "Cómo llegar". Coordenadas sacadas de sus enlaces de Maps. La tarjeta muestra la foto de la fachada si `photo` está en `negocio.ts` | ✅ publicado (2026-11-20, 9673fc4). Las fotos son propias del cliente (dice que las tomó al abrir los locales; 408 px, se ven algo suaves). Están en `web/public/locales/`. Si manda fotos más grandes, se reemplazan con el mismo nombre |
| 6 | Mantenimiento: tandas de clase C si hay tiempo, catálogos de proveedores, pedir que las descripciones nuevas lleven años ("07/12") | ⏳ opcional · **Pedido del cliente (2026-11-20): verificar por placa como otra tienda.** Sigue descartado hacer la consulta nosotros (ANT/SRI con CAPTCHA, datos del dueño, LOPDP). Opciones: (a) proveedor de datos con contrato y licencia, solo si el cliente lo contrata y presenta su base legal; (b) reforzar lo actual: la placa o el VIN al pagar más la confirmación del vendedor antes de despachar, y un aviso "¿Seguro que le sirve?" cuando el carro del garaje no coincide. Es Mansuera (revisado 2026-11-20): tiene una pestaña "Por placa" en la portada, pero no dice de dónde salen los datos (su política de datos no menciona placas). El pie dice "Powered by Pardux", que puede ser su proveedor de software; no hay información pública. Ellos venden repuestos originales con catálogos de fábrica, así que la placa probablemente les da marca, modelo y año y eso lo cruzan con su catálogo; nosotros ya tenemos ese cruce (garaje + años). Decisión pendiente del cliente: contratar un proveedor de datos, o quedarse con garaje + placa/VIN al pagar |

**Siguiente: compatibilidades por OEM (aprobado por el cliente 2026-11-20).** Piloto de ~50 productos con OEM (el cliente no tiene lista de más vendidos → tomar Luv, Vitara, D-Max, Aveo, Corsa): investigar años/motor en catálogos con fuente, entregar hoja borrador (OEM, marca, modelo, año desde/hasta, motor, fuente, verificado); el cliente la sube a una hoja nueva de Google y su vendedor marca "Verificado"; la web la lee (solo lectura) y filtra por año solo lo verificado; lo no verificado se sigue mostrando con "confirma el año". 3.902 productos tienen OEM (2.901 con stock).

**Piloto OEM hecho (2026-11-20):** 50 productos clase A/B con stock (Aveo, Corsa, D-Max, Luv, Vitara; elegidos por `abc_class` porque el cliente no tiene lista de más vendidos). Resultado de la investigación en internet: **5 confianza alta, 15 media, 4 baja, 26 sin datos**. Los "sin datos" son sobre todo códigos de GM Brasil/región (Corsa 933…, Grand Vitara 938…) y códigos de proveedor que no son OEM. Los catálogos públicos son de EE.UU./Europa: los años no siempre coinciden con las versiones de Ecuador (Aveo Family/Activo, Corsa Evolution/Wind, Luv). Hoja para el vendedor: `out/compatibilidades/tandas/tanda-01-piloto/compatibilidades-piloto-50.csv` (no se versiona). También salieron errores del inventario: OEM 9338368 (falta un dígito, el título dice 93383568), códigos con apóstrofes (8'97947'087'1, 09319'12047) y sufijos de proveedor (CHM, D, B, prefijo C). **Pendiente:** que el vendedor verifique; pedir a los proveedores (INR, A&G, MGT…) sus catálogos de aplicaciones, que cubren el mercado de la región mejor que internet; luego conectar la hoja verificada a la web (filtro por año solo para lo verificado). **Actualización 2026-11-20:** el usuario pidió una investigación más profunda a otra IA (`out/compatibilidades/tandas/tanda-01-piloto/compatibilidades-piloto-50-investigado.csv`): encontró datos para los 50, casi todos de tiendas de Ecuador (Mansuera, Maxcar, catálogo Ecuamangueras). Sus enlaces eran reales, pero tomaba los años de la descripción automática y no de la tabla de compatibilidad; se corrigieron con las tablas de las 17 fichas de Mansuera. **Hoja final para el vendedor: `out/compatibilidades/tandas/tanda-01-piloto/compatibilidades-piloto-50-FINAL.csv`**: una fila por vehículo (95 filas, 50 productos, 28 con años), con columna "Origen del dato". Ojo: Mansuera repite la misma tabla en varias mangueras del Aveo (posible tabla genérica), y la del 45202-65J00 es contradictoria. Es la data de otra tienda: sirve como referencia para verificar, no copiar sus textos ni fotos a la web. **Prueba en la web (2026-11-20, solo local):** `web/src/lib/compat.ts` lee el CSV de `COMPAT_FILE` (sin esa variable no hace nada: producción igual que antes); `compat-match.ts` cruza con el vehículo activo del garaje ("Aveo Family" cuenta como "Aveo", "Grand Vitara" NO como "Vitara"). La ficha muestra "✓ Le sirve a tu Corsa 2005" o "Es para otros años de tu D-Max" y una tabla "Compatibilidad por año" (* = por confirmar); las tarjetas del buscador muestran "✓ Sirve para tu Corsa 2005". Filas con Verificado = "No" se ignoran. Probar: `COMPAT_FILE=C:/dev/districauchos/out/compatibilidades/tandas/tanda-01-piloto/compatibilidades-piloto-50-FINAL.csv API_URL=http://127.0.0.1:18080 npx next dev -p 3311` con el túnel SSH. **Falta para producción:** que el Worker lea la hoja de Google del cliente (pestaña Compatibilidades) a Postgres y la API la entregue en la ficha y el buscador (filtro por año en Meilisearch solo para lo verificado).

**Años desde las descripciones + filtro por año (2026-11-20, sin publicar todavía):** plan acordado con el usuario: no investigar todo (2.900 productos con OEM = ~60 revisiones), sino (1) leer los años que el cliente ya escribe en sus descripciones, (2) filtrar por año sin esconder lo que no tiene años, (3) investigar solo los más vendidos sin año (`out/compatibilidades/tandas/tanda-02/tanda-02-mas-vendidos-PARA-INVESTIGAR.csv`, 110 productos, la otra IA). **Lectura:** `VehicleExtractor.ExtractYears` toma rangos "07/12", "03 - 11", "2004-2008", "(05/12)" y los asigna al modelo escrito antes ("Aveo/Rio 11/17" → ambos; "Hilux Fortuner 12-14 SR5 05-12" → los dos rangos); no toma años sueltos ni medidas (40X16X41, 40/16/41, 1.4-1.6). Resultado con el inventario real: **882 fichas con años** (reporte `vehicles-report` → `anios_detectados_*.csv`); los ~220 que se escapan son modelos que faltan en `data/vehicles.json` (4Runner, Hiace, Tercel, Twingo, Stylus…): agregarlos sube la cobertura. **Guardado:** tabla `product_vehicle_years` (source `descripcion`; la hoja de compatibilidades usará `hoja`). **Buscador:** campo `fit` en Meilisearch ("Chevrolet|Aveo|2007" por año conocido, "Chevrolet|Aveo|*" si no hay años); con `?anio=` el filtro es `fit IN [..|2007, ..|*]`: solo se ocultan los de otros años. **Web:** el año del garaje viaja en `anio` (buscador, barra Mi garaje, enlaces del garaje); la ficha y las tarjetas usan esos años (sin asterisco: los escribió el cliente).
2. **Tiempo de entrega** estilo Amazon. **Respuesta del cliente:** mismo día en Quito si se pide **hasta las 17:00, lunes a viernes**; fuera de Quito por **Servientrega** 24–48 h; **Galápagos 3 días por avión, igual que al exterior, con recargo de $80** por envío. **Domingos y feriados no se despacha**: lo pedido esos días sale el siguiente día laborable.
3. **Cuentas de usuario.** Propuesta: sin contraseñas (código al correo), compra como invitado se mantiene.
4. **Imagen del vehículo** elegido en "Mi garaje". Propuesta: siluetas propias por tipo de carrocería (las fotos de internet tienen derechos de autor).

**Repositorio**
- GitHub **privado**: `https://github.com/Pyaguari-cloud/districauchos-web`, rama `main`.
- Subido el 2026-11-19. El `git push` lo hace el usuario con `! git push`.

## 7. Pendientes

- [ ] **Ingreso sin factura para remates (30/12):** EN EL REAL: Gestor v56; POS v420 (remates) y v421 = pos-real-429 (pulido del origen) VERIFICADAS 30/12; celular real v=38. Vigilar los primeros ingresos SF con precio/costo y el cupo.
- [ ] **Unir / cambiar código por fila (30/12):** EN EL REAL desde v418. Grupo A HECHO (8/8) y grupo B HECHO (6/6), revisados 30/12. Faltan: el usuario pone `ENVIO` a LOGISTICA (código 59, fila 4434) y lo reviso; reetiquetar en locales los 6 del grupo B y contar los 8 destinos del A; 53→118382010A y 61→54570-69Y10 por confirmar; grupo C (23, 35, 37, 52, 54, 58, 59) esperando referencias del cliente (mensaje enviado con las 7 piezas).
- [ ] **Compras ABC (31/12):** todo en PRUEBAS @176; candidato real `out/pos-real-431` (1.1-1.3 + genéricos + por consumo + negativo como 0, sobre la v421) EN EL HEAD REAL 31/12; falta que el cliente cree la v422 y verificarla (= pos-real-431). Vigilar: columna "Por mayor", BD_ABC y el primer envío "Por consumo". Confirmar 27 y 32 (¿genéricos?).
- [ ] **Productos "por consumo" (31/12):** 36 Sí / 26 No (`out/cliente/por-consumo-respuesta.json`), 2 meses; pestaña HECHA en PRUEBAS. Faltan del cliente: "codigo por mayor" en 1 y 7 y si quieren el botón "Se acabó una funda". Los 26 "No" y los demás negativos se cuentan con la auditoría del celular, empezando por los de clase A.
- [ ] **Ingreso sin factura (VCH, 29/12):** EN EL REAL v417 = pos-real-425 VERIFICADA 29/12 + /bodega/ v=36. Vigilar el primer SF-0001 en BD_Facturas_XML y que el Gestor no lo muestre.
- [ ] **URGENTE (23/12): las facturas electrónicas NO llegan al correo del cliente desde el 13/11** (Firebase sri_comprobantes: nov 109 enviados/324 PDF en Drive hasta el 13/11; diciembre 0 de 995). Causa en el POS real (no es nuestro, viene de antes del 06/12): `globalThis.DIFERIR_DRIVE_Y_CORREO_SRI = true` (Código.js ~8083) hace que la venta deje el PDF/correo "para después" y la pantalla lo pide solo si `resReal.claveAcceso`, pero la venta devuelve `facturaSRI.claveAcceso` → nunca se pide. El botón "Enviar al correo" manual también pasa por lo diferido: dice "enviada" y no manda nada (y usa el correo guardado, no el escrito). Tampoco se guardan los PDF/XML en Drive. Arreglo propuesto: en el servidor, agregar claveAcceso arriba en la respuesta de la venta + envío manual inmediato al correo escrito; luego ponerse al día (Drive de todo; correos atrasados solo si el cliente quiere; Gmail ~100 al día). Esperando "publica".
  - Comprobado con el servicio público del SRI (23/12, solo consulta), desde el 13/11: el POS tiene 1457 AUTORIZADO (1452 confirmadas en el SRI; 5 que el SRI no encuentra: 003-100-000023266, 22461, 22950, 23045, 23647 → volver a consultar) y 131 PENDIENTE_SRI: 15 SÍ están autorizadas en el SRI (el POS no se enteró) y **116 NO existen en el SRI ($1.036,53; 16/12 al 23/12, sobre todo Maldonado y Cusubamba; mensaje "Error de conexión SRI: timeout 10000ms / ECONNRESET")**. Ojo: el botón de sincronizar de "Auditoría SRI" (`sincronizarFacturasPendientesConSRI`) cambia la clave/fecha a hoy y reenvía TODAS las pendientes (también las 15 ya autorizadas → riesgo de duplicado): no usarlo sin revisar antes. Lista de las 116 en el scratchpad (huerfanas.json; rehacer si se borra).

- [ ] **Traspaso de lo de Chris a districauchos7 (empezado 23/12, PAUSADO por el usuario).** Mapa sacado del código: `out/cliente/mapa-cuenta-chris.md`. Hecho: 12 hojas con districauchos7 EDITOR (Kike: las hojas siguen siendo de Chris). Revisado: Firebase districauchos-vch y el firmador (Google Cloud "My First Project" 654250407493, org chris96vm-org) solo tienen a Chris de propietario; activador del POS onOpen basado en tiempo = huérfano (onOpen no existe), 100 % error. Faltan: 5 carpetas + logo + 4 archivos como editor; districauchos7 Propietario en Firebase y en el proyecto de Cloud; capturas de Facturación y Credenciales (Gemini) de ese proyecto; borrar el activador; compartir el POS; al final districauchos7 crea la versión (cambia quién ejecuta) en horario sin ventas, probar venta SRI; volver = Chris crea la versión. Después: cambiar la clave de Firebase escrita en el código.
- [ ] **Notas de crédito electrónicas (23/12):** el POS NO las emite al SRI (solo devolución/cambio interno con el botón de devolución de cada venta). Propuesta enviada; esperar respuesta.

**PLAN DEL MÓDULO DE COMPRAS (aprobado por el usuario 18/12; todo va primero a PRUEBAS, aprueba el cliente y luego al real)**
- Fase 1 (sobre el sistema de hoy):
  - [ ] **1.1** A/B/C nueva (10+, 6-9, <6 unidades al mes; último mes cerrado; 3 sucursales + por mayor). **HECHA EN PRUEBAS @144 = `pos-111` (abc-1812); falta que el cliente la apruebe.** Compras ABC: letra nueva bajo la actual y botón "A/B/C nueva" (A 41, B 49, C 958 en noviembre, y los que cambian de letra). `abcMensual()` se calcula sola al abrirla la primera vez del mes y queda en `BD_ABC` (historial por mes); no cambia el Consolidado ni las sugerencias de compra. Excluye "Abono de fiado", anulaciones y gastos. Por mayor = local de Firebase "Bodega (X Mayor)" (`historico` + `diario`): en PRUEBAS Firebase está apagado, así que esa parte solo está probada con datos simulados. test-abc-1812 (31) + todas. Al reemplazar la letra en el real hay que corregir también "Rotación 6M", que sale del mismo histórico parado.
    - **18/12 (tarde): el cliente confirmó** que se cuentan unidades (10 de una vez = A), que las ventas por mayor están en "Bodega (X Mayor)" y que la nueva **REEMPLAZA** a la actual. **Hecho en PRUEBAS @150 = `pos-112`** (Compras ABC sin emojis, pedido del usuario: no usarlos en pantallas nuevas salvo que hagan falta; 53 pruebas propias y todas las demás bien). Candidato real **`out/pos-real-412`** armado y probado, **SIN SUBIR** (esperar "publica"; antes comparar el HEAD real con `pos-real-411`).
    - Qué cambió: la letra del mes se escribe en el Consolidado (col. L) al abrir Compras ABC la primera vez del mes y en "Actualizar Inventario"; las fijadas a mano (col. P) y las vetadas mandan. "Rotación 6M" (col. M) vuelve a estar al día (3 locales, sin por mayor). Si no se pueden leer las ventas, se conservan letra y rotación. `calcularABCGlobal` eliminada. Botón "Ver A/B/C del mes" con pestaña "Fijadas a mano". La lista de compras ya no queda congelada en el navegador: solo se guarda si la editan (`mrpDraft_V3`).
    - Hallazgo: en el histórico de Tabiazo/Cusubamba hay códigos con formato de fecha (el 51 se lee "19/2/1900"); se corrigen al leer (`abcSinFecha_`). Rotación en vivo comprobada contra cálculo aparte (51 = 6819, 50 = 5734.7).
    - **Compras ABC se congelaba en Clase C y Ver Todos (reportado por el usuario; también pasa en el real v407):** dibujaba 5174 filas de golpe y el modo claro comparaba cada fila con todas. Ahora va por páginas de 50 (Anterior/Siguiente; lo marcado incluye las otras páginas) y `procesar()` del modo claro usa un Set. Medido en Chrome con 4000 filas: de más de 90 s a unos 0,5 s.
    - [x] **Envío a proveedores (pedido del usuario 18/12), PRUEBAS @153 = `pos-113` (parche `entrega-1812`):** el botón es "Enviar marcados (N)": manda solo lo marcado, pregunta antes (productos, unidades y marcados en otras páginas), no acepta cantidades en cero, va de 25 en 25 y, si falla a la mitad, dice cuántos salieron y deja marcados los que faltan. Antes mandaba toda la lista (5236) sin preguntar; el real v407 todavía es así.
    - Por vigilar: las ventas por mayor solo se probaron con datos simulados (Firebase apagado en PRUEBAS); revisar la columna "Por mayor" en el real. Muchos productos genéricos (51, 50, 3, 36…) tienen stock muy negativo (el 51, unos -10 000) y por eso la cantidad sugerida sale enorme: decidir con el cliente.
  - [ ] **1.2** Tiempo de entrega por proveedor. **HECHO EN PRUEBAS @153 = `pos-113`; falta que el cliente lo apruebe.** Candidato real **`out/pos-real-413`** (= `pos-real-412` + esto), SIN SUBIR.
    - Compras ABC: botón "Tiempos de entrega" (máximo de días por proveedor, 0 a 60) y, debajo del proveedor, "Llega hoy o mañana" / "Llega en N días". Solo informa: no cambia la cantidad sugerida. Cualquiera en el POS puede editarlo; queda el nombre del cajero.
    - Se guarda en la columna nueva `Entrega_Dias` (K) de BD_Proveedores; el Gestor escribe solo en A-J. Se crea sola al primer guardado, con los 6 del cliente (Santa Bárbara, DISPROAC, TRG, Ecuamanguera = 1; Cerón, Magiaty = 2). "Disproat" del mensaje = DISPROAC en la lista.
    - Medido en el inventario real: 9530 productos, 2851 son de proveedores con tiempo puesto y 3251 no tienen proveedor. Los 51 nombres de proveedor se reconocen sin confusiones. test-entrega-1812 (37) + todas.
  - [ ] **1.3** Valor en $ de cada envío y total del mes por sucursal. **HECHO EN PRUEBAS @154 = `pos-114` (parche `valor-1812`, 34 pruebas); falta que el cliente lo apruebe.** Candidato real **`out/pos-real-414`** (= `pos-real-413` + esto), SIN SUBIR; las pruebas anteriores pasan sobre él.
    - **Costos:** el "precio de COSTO" del inventario (col. I de "Codigos Existentes" = col. N de "InventarioTabiazo"; la col. I de InventarioTabiazo es "ingresos de Stock", NO es costo) está CON IVA: de 208 productos comparados con su factura, 147 con IVA, 13 sin IVA, 30 con otro valor, 17 vacíos. Solo ~3.740 de 9.507 productos tienen costo.
    - **Cómo:** pestaña "Valor por sucursal" en Llegadas y ajustes: por mes y local, llegó de proveedores + de otros locales + diferencias al recibir − salió a otros; cada envío con sus productos. También el $ en Enviados y en las órdenes. Sale de "Historial de transferencias" (conteos y negativos no cuentan); costo de la factura, si no el del inventario, si no el de su última factura. Lo que no tiene costo se avisa y se lista. Solo lee: no toca cupo ni stock. El celular no recibe costos en las órdenes.
    - **Comprobado con los datos reales (solo lectura, 18/12):** diciembre = Tabiazo $3.331,91, Cusubamba $2.618,07, Maldonado $2.155,01, Bodega $1.191,53; 31 productos sin costo. Las facturas repartidas completas coinciden con su total.
    - Los traslados usan el costo de HOY: si cambia el costo, cambia el valor de meses pasados. Lo ve cualquiera que entre a esa ventana del POS (decidir con el cliente si se limita).
    - De paso: en "Últimos ingresos" el costo de lo que viene en paquete ahora sale por unidad (antes, el del paquete entero).
  - [ ] **1.4** Google Merchant. **HECHO Y PROBADO EN LOCAL (18/12); YA EN LÍNEA (comprobado 31/12: `https://districauchosvch.com/google-merchant.xml`, 379 productos; salió probablemente con el `./deploy.sh` del 30/12 del stock, que sube también la web).** Falta solo lo del cliente (abajo). La tienda no tiene copia de pruebas en línea: se ve en `http://localhost:3000` con Docker.
    - `/google-merchant.xml` (RSS 2.0, `web/src/lib/merchant.ts` + API `/api/catalog/merchant`): solo fichas con foto y precio (379 de 8.685; 359 disponibles). Se arma solo con los datos de cada sincronización. Si la API falla responde 503 (Google conserva el listado anterior). No lleva costo, cantidad ni ubicación.
    - Ficha: datos para Google con precio, USD y disponibilidad en los 8.685 productos (antes sin precio). El precio grande es el de la opción principal y debajo "Hay opciones entre X y Y" (103 fichas con foto mostraban un rango y Google exige un solo precio). Marca "Importadora VCH" + mpn solo en VCH; el OEM va en título y descripción (es del fabricante del carro, no de la pieza). Sitemap sin fecha (salía "hoy" en todas).
    - Revisor: `node web/scripts/revisar-merchant.mjs [url] [cuántas, 0 = todas]`: en local 365 fichas comparadas, todo bien (las 14 fotos de Drive solo están en el servidor). **Correrlo contra la tienda al publicar.**
    - **Reglas de Google (leídas 18/12):** Ecuador está en la lista con USD, pero sin la marca de pestaña Shopping; precio con IVA; fotos de 500 x 500 o más desde el 31/01/2027 (las nuestras son 1000 x 1000). Las imágenes GENERADAS con IA deben conservar ese dato en el archivo: las nuestras son fotos de internet retocadas con IA y sin metadatos → riesgo de rechazo o reclamo; sigue pendiente el permiso escrito de los dueños.
    - **31/12, respuestas del cliente:** marca en mayúsculas "IMPORTADORA VCH"; devoluciones: 7 días después de recibir, y fuera de Pichincha el comprador paga el envío; dice que SÍ tienen permiso de las fotos (de palabra; pedir el respaldo escrito); la cuenta de Merchant la crea el usuario con districauchos7. **PUBLICADO 31/12 en la tienda** (copia anterior en el servidor: imagen `districauchos-web:antes-3112`)**:** marca (listado y ficha), página `/devoluciones` (enlace en el pie, Cómo comprar y sitemap), texto en `negocio.ts` (`returns`). Respuestas 2: los 7 días valen en todo el país, el comprador siempre paga el retorno, producto sin instalar y sin grasa, dinero / cambio / nota de crédito a elección: ya en la página. Etiqueta de verificación de Google en `layout.tsx` (no quitar). El cliente confirmó el 31/12 dejarlo TAL COMO LO DIJO (7 días y el comprador paga el retorno también si llegó dañado), avisado de lo de la ley: ya está en la página. OJO LEY (31/12): El Diario (02/04/2026) dice que el art. 45 da 15 días, no 7, y que no se puede obligar a nota de crédito; el art. 71 obliga a reparar, reponer o devolver el dinero si el producto es defectuoso. Texto vigente del art. 45 NO confirmado. **Merchant Center configurado 31/12** (cuenta districauchos7): envío fijo $5 (Quito gratis y Galápagos $80 no se pueden separar ahí), devoluciones 7 días, listado por enlace diario: 379 de 379 cargados, "Under review". Falta: apagar "found by Google", días de reembolso (preguntar al cliente), permiso escrito de las fotos y revisar "Needs attention" en 3 a 5 días. Sin Google Ads.
- **AL RETOMAR (desde el 19/12):** (1) preguntar si se publica el 1.4 en la tienda; después correr el revisor contra la tienda. (2) Si el cliente aprueba 1.1, 1.2 y 1.3: comparar el HEAD real con `out/pos-real-411` y subir `out/pos-real-414`; el cliente crea la versión y se verifica. (3) Con los catálogos en `out/cliente/catalogos/`, empezar la 2.1.
- Fase 2 (la base):
  - [ ] **2.1** Prueba con 2-3 catálogos (el usuario los baja a `out/cliente/catalogos/`).
    - Idea del cliente (18/12): llenar proveedor, costo y OEM vacíos desde los catálogos. Solo casillas vacías, con lista aprobada y su permiso para escribir. Falta saber: precios con o sin IVA, descuentos y si las listas están al día.
  - [ ] **2.2** Base de datos: productos, códigos y proveedores (falta aprobación y elegir Supabase o servidor propio).
  - [ ] **2.3** Cargar todos los catálogos.
  - [ ] **2.4** Buscador de catálogos.
- Fase 3 (comprar):
  - [ ] **3.1** Pedido a proveedor con aviso de sobrestock (falta: quiénes pueden pedir).
  - [ ] **3.2** Cupo: bloquea el general, informa por sucursal, exceso con código de administrador.
  - [ ] **3.3** WhatsApp al proveedor por enlace (faltan los números).
- Fase 4 (controlar y vender):
  - [ ] **4.1** Factura contra pedido.
  - [ ] **4.2** Comparador de precios entre proveedores.
  - [ ] **4.3** Modo vendedores (sin costo).
- Aparte: botón "No lee: leer el texto" + registro de etiquetas que fallan (esperando respuesta del cliente).

**Del 18/12 — Módulo de compras (documento del cliente `out/cliente/Especificaciones_Modulo_Compras_Districauchos.md`)**
- [ ] 9 puntos: 1 Google Merchant/SEO (las fichas ya tienen Schema Product en `web/src/app/repuesto/[slug]/page.tsx`; falta el feed de Merchant), 2 A/B/C automática (solo A definida: ≥7 ventas/30 días), 3 catálogos de Drive con IA, 4 módulo sobre BD, 5 buscador de catálogos, 6 sobrestock + comparador de precios (depende de equivalencias/OEM), 7 cupo + aprobación, 8 WhatsApp + conciliación factura vs pedido, 9 modo vendedores.
- [ ] Opinión enviada al usuario: hacerlo por fases (1: Merchant + A/B/C + tiempos de entrega; 2: BD + catálogos + buscador; 3: pedidos con cupo + WhatsApp gratis (enlace) + sobrestock; 4: conciliación + comparador + vendedores). Recomendaciones: PIN por gerente con registro en vez del código maestro general; WhatsApp gratis primero (API Business = pago); costo y stock solo con permiso, vendedores solo precio; llamar "Pedido a proveedor" (ORD ya son los cartones).
- [ ] El punto 4 pide el **módulo** en BD; la **migración del sistema principal NO está incluida** (la da por hecha aparte). Recomendado: etapa 1 de la migración primero y el módulo encima, con la Fase 1 rápida en paralelo. Preguntar al cliente si la migración va ya o el documento es solo el módulo.
- [x] **Respuestas del cliente (18/12):** (3) el sobrecupo se aprueba con el **código de administrador en el lector** (decidido; no PIN por gerente). (4) Cupo **general y por sucursal**, 45 % de las ventas del mes pasado; por ahora **manda el general**, y quiere ver cuánta mercadería (en $) entra a cada sucursal en cada envío. (5) Precio de referencia = **costos ya ingresados en el sistema + lista de precios de la carpeta de catálogos**.
- Revisado en el código: el 45 % general ya está en el POS (`obtenerPresupuestoComprasPOS`) y el Gestor calcula general y por local (`topeLocales`), pero en el Gestor un bloque guardado en BD_Cupos manda sobre el 45 %. Falta el valor en $ de cada envío. `validarCredencialPOS` acepta a cualquier empleado activo: para el sobrecupo hay que distinguir al administrador. Ya hay A/B/C en el POS (acumulado 80 % / 95 % de las unidades vendidas, 6 meses, con forzado manual).
- [x] **Más respuestas (18/12):** (2) **A = 10 o más al mes** del mismo ítem sumando todas las sucursales y por mayor; **B = 6 a 9; C = menos de 6**; se recalcula **cada mes** (reemplaza el "7 o más" del documento). Tiempos de entrega: Santa Bárbara, Disproat, TRG y Ecuamanguera el mismo día por la tarde o máximo al día siguiente; Cerón y Magiati 2 días, vienen de Santo Domingo (reemplaza los 3 días de Cerón del documento).
- **A/B/C medida con ventas reales (18/12, solo lectura; Tabiazo + Cusubamba, por unidades):** noviembre A 36, B 37, C 833; mayo-noviembre A entre 28 y 44. Si se contaran ventas y no unidades: noviembre A 19, B 23. **Con Maldonado: noviembre A 42, B 49, C 967** (mayo-noviembre A entre 30 y 50). Las ventas de Maldonado se leen de la hoja `Historico` de Inventario Maldonado (`1FHi…`, IMPORTRANGE de su caja, al día al 17/12); su caja `1Np8…` da 403 a la cuenta de servicio, pero no hace falta. Por mayor: está en Firebase, local "Bodega (X Mayor)" (ver 1.1). Hay que excluir servicios/abonos ("Abono de fiado") y ver qué hacer con los códigos generales (vinchas, abrazaderas).
- [ ] **Hallazgo:** `calcularABCGlobal` del POS lee `Historico` del archivo `1Z4W…`, que termina el 08/09/2026, y `Historico Maldonado`, que está vacía; las ventas al día están en `Historico` de `1uOk…`. La A/B/C que hoy muestra el POS (y que toma la tienda) está desactualizada. Leer la fuente correcta al hacer la nueva.
- [ ] Por confirmar: si lo que va a Bodega cuenta en la sucursal recién cuando se le envía (recomendado), y si los bloques de cupo del Gestor siguen en uso.
- [ ] (Lista original; 3, 4 y 5 ya respondidos) Datos que faltan del cliente: límites B y C, 2-3 catálogos reales (PDF y Excel), tiempos de entrega por proveedor, quién pide y quién aprueba, cupo general o por sucursal, de dónde sale la proforma. Sin plazo total hasta tenerlos (y revisar si los 2-3 meses de la migración incluían el backend).

**Del 17/12 (noche)**
- [x] **v407 creada y activa (18/12), VERIFICADA:** los 4 archivos iguales a `out/pos-real-411` (copia en `out/ver-407`); en vivo cap 11, órdenes ORD0001-0003 (ya existe la de **Bodega, ORD0003**), cartones por factura y quitar responden bien.
- [ ] **Lector:** la etiqueta de IMPORCASTEL `09-073` (foto `out/cliente/codigoquenolee.jpeg`, Code 39) no se lee por una raya blanca de 1 px que parte una barra gruesa (impresora del proveedor); rellenando la raya se lee. No es el celular. Ya usamos zxing-wasm (lo que sugirió el cliente); ML Kit solo en app nativa; la línea roja es adorno (se lee todo el recuadro). **Propuesta enviada, esperando respuesta:** (1) botón "No lee: leer el texto" con foto + Gemini que busca solo entre las líneas de la factura; (3) registrar cuándo escriben a mano tras intentar escanear (por proveedor). Después, si hace falta: (2) lectura tolerante a rayas finas validada contra la factura; (4) prueba gratis de un lector comercial (Scandit/Dynamsoft). Quizá cambiar la línea roja por un marco.

**Para el 14/12**
- [ ] Que el cliente cree la **v401 del POS real** desde la cuenta de Chris y verificarla contra `out/pos-real-404`.
- [x] Subir el candidato `out/pos-real-404` al HEAD del script real con `clasp push -f` (verificado 100% igual con pull).
- [x] Desplegar `/bodega/` en vivo al VPS con `./deploy.sh --files` (commit `f05b840`).
- [x] Instalación de `EtiquetasDistricauchos.exe` en los locales por el usuario (13/12).

**Del 12/12**
- [x] Verificar que el cliente creó versiones del POS real: creó v398, v399 y v400 (activa @400). Verificada y respaldada en `out/respaldos-pos-real/v400`.
- [ ] Después: preguntar si la marca se ve bien en los locales; que oculten ACONTPLUS y PARRA CORREA (🙈); que la bodega
  revise la de Autoradiador; que usen Duplicados.

**Del cliente**
- [ ] **Correos de las cuentas de los vendedores** para `PLATE_STAFF_EMAILS` en el `.env` del servidor (150 consultas de
  placa al día por vendedor; el público tiene 12 por hora por IP).
- [x] **Clave de consultas.ec del cliente** puesta en el `.env` local y en el del servidor (2026-11-25, respaldo
  `.env.bak-20261125-160216`; API reiniciada, `/api/plate/status` = enabled, sin errores). Falta probar una placa nueva en
  la página para confirmar que la clave tiene créditos (si no, el log dice "no hay saldo").
- [ ] **Banners originales** (sin pasar por Instagram) para reemplazar los de `web/public/promos/`; promociones nuevas
  se piden por separado (mensaje ya enviado 2026-11-24).
- [x] Token de una aplicación **Web** en PayPhone Developer (2026-11-19).
- [x] **Barra de vehículo con 5 filtros** (pedido del cliente 2026-11-21, captura `out/capturas/mansuera categorias.jpeg`): "Mi garaje" es ahora una sola barra con Marca, Modelo, Año, Cilindraje y Categoría + Buscar (antes: marca y modelo; el año solo en Administrar; la categoría abajo en "Filtrar resultados", que se quitó de ahí). Año y cilindraje son opcionales y **solo ocultan lo que sabemos que es de otro año/motor**; lo que no tiene el dato sigue apareciendo. Cilindraje: `EngineSize` + `VehicleExtractor.ExtractEngines` lo sacan de la descripción y se asigna al modelo de antes, igual que los años ("Sail 1.4L / Aveo 1.6"), más la columna Motor de la hoja de compatibilidades. Tabla `product_vehicle_engines`, campo `engine_fit` en Meilisearch, `?motor=1.6` en /buscar, `engine` en la API. En la lista solo salen cilindrajes con ≥4 repuestos de ese modelo (`MinEngineItems`; con 3 salía ruido como Sail 3.0). El garaje guarda también el cilindraje. ✅ **Publicado 2026-11-21** (sync 305; 117 modelos con cilindraje; Aveo 2010 1.6 + Mangueras = 88). No se pudo probar la vista de celular (Chrome maximizado y la página no se deja mostrar en iframe): revisarla en un teléfono.
- [ ] **Fotos de productos** (pedido 2026-11-20). Primero se pidieron fotos propias por OEM (solo Importadora VCH; lista `out/fotos-productos/FOTOS-VCH-TANDA-01.csv`, 338). El cliente mandó 259 fotos sacadas de internet y retocadas con IA y **afirma tener consentimiento de los dueños** (2026-11-20; pedirle el respaldo por escrito y guardarlo). Igual se excluyeron **84** con marca de agua, logo/caja/etiqueta de otra marca u original (Toyota, GM, Kia…), carros o dibujos, o que no son el producto: `out/fotos-productos/FOTOS-VCH-TANDA-01-NO-USADAS.csv` (con motivo). **175 fotos → 188 fichas**. Técnico: `web/scripts/fotos-productos.mjs` (recorta, centra, 1000×1000 WebP) → `media/productos/CLAVE.webp` (no va a git); el Worker las asigna en cada sync (`ProductImages`, clave = OEM solo letras y números) y Caddy las sirve en `/fotos/`. ✅ **Publicado 2026-11-20** (sync 151: 188 con foto). **2026-11-21:** el cliente mandó versión nueva de las 84 rechazadas (sin etiquetas ni marcas de agua); se subieron 256 de 259 (fuera `684263` y `8941303540`, que muestran un carro, y `F01R00A013`, una manguera en un capuchón de bobina: `out/fotos-productos/NO-SUBIR.txt`). Sync 223: **274 fichas con foto**. **Tanda 2 (2026-11-21):** lista `FOTOS-VCH-TANDA-02.csv` (OEM, nombre, descripción; 83 VCH con stock sin foto) → el cliente mandó 82 fotos (`fotos_vch_02_pulidas/`, cubren las 83 claves) → sync 260: **360 fichas con foto; 0 VCH disponibles con OEM sin foto**. Fotos nuevas: `./deploy.sh --fotos`. Lista de los 10 VCH sin stock: `FOTOS-VCH-SIN-STOCK.csv`. **Fotos automáticas desde Drive ✅ publicado 2026-11-21 (sync 268: 368 con foto):** el cliente creó una carpeta de Drive donde sube fotos con el OEM como nombre (o el código del local si no tiene OEM). El Worker la revisa cada 5 min (`DrivePhotoService` → `DrivePhotoSync` + `PhotoProcessor` con SkiaSharp, mismo resultado que el script) y publica solas las nuevas, reemplazadas y borradas; ya no hace falta avisar. Las fichas sin OEM (`COD:`) ahora también llevan foto, con clave sacada del código. Drive gana si la misma foto está también en `media/productos`. Configurado: `DRIVE_FOLDER_FOTOS` en el .env del servidor (copia en `.env.bak-*`), carpeta compartida con `catalogo-lector@districauchos-catalogo.iam.gserviceaccount.com`, API de Drive activa. Sin OEM también vale el **código alterno** (primeras fotos: `C2058` → DB001, `C2062` → DB002); con OEM solo el OEM, porque hay códigos del local que son el OEM de otro producto (MD797 tiene código HPA0001PR). En la carpeta hay un `LOGO.jpg` que no es de ningún producto (no sale en la página). Ojo: lo de Drive sale sin revisión; revisar de vez en cuando que no suban fotos con marcas de agua o de otras marcas.
- [ ] **OEM duplicados por apóstrofos**: la hoja escribe algunos OEM como `8'94408'840'1` y otros como `8944088401`; la normalización no quita el apóstrofo y quedan como 2 productos distintos (ej. 8944088401, 4881542090, 54570JY00A, 1226137050). Arreglar quitando `'` al normalizar (cambia slugs de esos productos → redirigir los viejos). Fase 6.
- [ ] Tarjeta vigente en WordPress.com: el dominio se renueva el **10-dic-2026** ($13/año, renovación automática encendida, Visa …7324).
- [ ] Los 18 productos del PDF de importación que en la hoja no figuran como VCH.
- [ ] Los 8 productos del Excel que no son VCH, y el precio de 9023781 ($13 por mayor contra $5 público).

**Gestor de pagos (copia de pruebas)**
- [ ] Revisión del cliente de los bloques A, B y C; luego pasar al Gestor real (con su visto bueno, sin el acceso abierto).
- [ ] Respuestas del cliente: monto mínimo por cheque; quién marca FAC/DOC en una devolución; diferencias de DISPROAC.
- [ ] Bloque D: devoluciones desde el POS (hace falta una copia de pruebas del POS; nunca tocar el real).
  2026-11-30 tarde: Chris y el dueño dieron permiso; Chris es quien mueve el POS. SRI apagado en la copia (decisión).
  **POS de PRUEBAS creado** en la cuenta del usuario: carpeta Drive "POS PRUEBAS (copias) 2026-11-30" (11 copias de hojas
  + RRHH solo con encabezados y cajero PRUEBA-01; fiados Maldonado/Tabiazo sin permiso → usan la copia de fiados Cusubamba;
  BD_Facturas → hoja PRUEBAS Gestor). Proyecto ligado a la copia del buscador (script 1La3tcT…, web app
  AKfycbyD87…/exec @2). Armado con scratchpad `armar-pos-pruebas.js` desde el POS real @377 (= HEAD): IDs cambiados,
  Firebase/SRI/6 correos apagados, enlaces a otras apps apagados, franja roja. Copiador: proyecto "POS PRUEBAS - copiador
  (borrar después)". Autorizado y probado (inicio y ventas Maldonado cargan con franja roja). Falta: revisar el otro proyecto copiado en la hoja
  ("Copy of Proyecto sin título"); luego la opción "Devolución a proveedor" en Traslado inmediato.
  Respuestas del cliente (2026-11-30): al ingresar/escanear el código del proveedor mostrar el precio del sistema para
  comparar con la hoja (puede haber subido → corregir); producto nuevo → a mano; elegir FAC (+IVA 15%) o DOC (sin IVA);
  se descuenta de la factura elegida o del total del proveedor. En el Gestor, dos cifras por proveedor: deuda con lo
  "por confirmar" a la vista, y deuda menos lo ya confirmado como devuelto (solo lo confirmado resta de verdad).
  Precio de compra: Inventario (InventarioTabiazo) col I "precio de COSTO" (casi vacía); el POS muestra siempre el precio de venta y el costo solo informativo (cliente). Pendiente: ¿guardar costos nuevos en col I o solo en el historial?
  **Devolución a proveedor v1 en el POS de PRUEBAS (@5)**: Traslados → opción "🔙 DEVOLUCIÓN A PROVEEDOR" (también en la lista que
  se rearma sola) → ventana: código (catálogo local: descripción + precio de venta grande; servidor: costo informativo col I y
  proveedor col H), proveedor (BD_Proveedores), cantidad, valor unitario de la hoja del proveedor, FAC (+15%)/DOC, descontar de
  factura (BD_Facturas 12 meses) o total del proveedor, nota. Guarda en la hoja del Gestor (de pruebas) pestaña
  BD_Devoluciones_Proveedor, estado POR CONFIRMAR; historial con Devuelta / Se vendió / Se queda. Probado: registro OK
  (ABRAZADERA 3A, RECALFRENO, $6.33). No probado: botones de estado (usan confirm). No toca stock. Scripts guardados en
  `out/pos-pruebas-scripts/` (armar + parche + mapa). Siguiente: Gestor de pruebas lee BD_Devoluciones_Proveedor (deuda actual
  resta DEVUELTA; "por confirmar" aparte).
  **Gestor con devoluciones** (en `out/gestor-final`, SIN publicar; copia de pruebas @40): `leerDevolucionesProveedor_` va en
  cuentasProveedor.devoluciones; capa sobre obtenerSaldosFacturas: DEVUELTA baja el saldo DESPUÉS de los cheques (factura
  elegida y el resto a las pendientes más antiguas; historial "Devolución"); lista de deudas: "🔙 N por confirmar: $X → quedaría $Y"
  y "✔ ya resta $Z"; ventana de detalle por proveedor. Probado en pruebas (por confirmar) y la cuenta con datos inventados.
  Para el real: el POS escribe directo en la hoja → el caché de Firebase del Gestor no se entera hasta otra escritura o
  "Subir Sheets a Firebase" (resolver antes de publicar). Preguntas: ¿descontar stock al marcar devuelta? ¿guardar costo nuevo en col I?
  **Devoluciones v2 (2026-11-30, pruebas: POS @6, Gestor @41):** historial del POS agrupado por proveedor, casilla
  escanear-para-marcar, "Seleccionar todo (devolución completa)", cantidad parcial (5 → se lleva 3: fila nueva DEVUELTA
  "Parcial: 3 de 5" y quedan 2 por confirmar), un solo botón "Confirmar devolución de N productos" (`devProvConfirmarDevueltas`).
  Gestor: en 💸 Pagar se ven las devoluciones confirmadas y las por confirmar; cada saldo dice "ya restada devolución";
  el asistente de cheques las lista por factura (fix11). Scripts en `out/pos-pruebas-scripts/`.
  **v3 (respuestas del cliente, pruebas: POS @7, Gestor @42):** motivo obligatorio (Precio muy alto / Mal estado / Equivocado /
  No se vende / Otro) + comentario → columna 23 "Motivo" (el Gestor lo muestra); al confirmar parcial, las que no se lleva
  el proveedor se "conservan" (SE QUEDA) o siguen pendientes; "Se vendió"/"Conservar" también por cantidad
  (`devProvResolver` general); aviso en caja: tras cobrar, si se vendió algo pendiente pregunta y lo marca VENDIDA
  ("Vendida en caja", fecha y vendedor). El aviso en caja falta probarlo con una venta real en el POS de pruebas.
  2026-11-30: el POS real va en la implementación @377 y su código cambió desde la copia `out/pos-codigo` (26/11): alguien
  lo trabaja seguido → coordinar con esa persona. Conecta 3 hojas, Firebase y el firmador SRI (Cloud Run): la copia de
  pruebas debe ir desconectada de los tres. Mensaje a Christian enviado/por enviar (quién lo trabaja, permiso de copia, SRI pruebas).
- [x] 2026-11-30 `out/cliente/3011_requisito3.jpeg`: en 🧮 asistente, al cambiar el monto de un cheque lo que falta se
  reparte en partes iguales entre los cheques no tocados (casilla "repartir", marcada por defecto). En `out/gestor-final`, va en la v45.
- [x] 2026-11-30 13:40: **Gestor publicado v45 desde districauchos7** (clasp `-u districauchos7`; API de Apps Script activada
  en esa cuenta; `autorizarCorreoYCalendario` corrido por ella). `CORREOS_POR_CARTERO = false` → **el cartero ya no hace falta**.
  Fotos nuevas van al Drive de districauchos7 ("Evidencias_Districauchos"); roles de pago salen desde districauchos7.
  Volver atrás: `clasp -u districauchos7 deploy -i AKfycbwWw… -V 44`. Revisado en vivo: carga datos y columna Foto.
  Falta que el equipo pruebe: subir foto, Guardar plazo con pendientes (P Y B), mover un cheque de prueba con correo.
- [x] 2026-11-30 **varias fotos por factura** — PUBLICADO v46 (districauchos7) (respaldo de la v45 en
  el scratchpad): misma celda BD_Facturas!M con URLs separadas por " | " (compatible con las de 1 foto); `agregarEvidenciaFactura`
  (con lock, en la lista de Firebase); selección múltiple al registrar y en ➕ Foto; fotos se achican a 2000 px JPG; botón
  "📸 Ver" / "📸 N fotos" abre la ventana con todas las fotos y deja agregar más (historial, deudas y ventana Pagar).
  También acepta **PDF** (pedido del cliente): máx. 15 MB, se guarda con enlace `/file/d/ID/view` (visor de Drive) y se
  muestra como "📄 Ver PDF"; mezcla de archivos = "📎 N archivos".
- [ ] 2026-11-30 BD_Proveedores real: 15 guardados hoy (10:06–10:49), 24 nunca guardados (sin plazo); el cliente dice que
  llenó todos → se perdió lo no guardado. PUBLICADO v46 (probado en copia de pruebas @38):
  filas sin guardar en amarillo que no se pierden al buscar, barra "💾 Guardar todos los cambios" (guarda y aplica plazos a
  pendientes) y aviso al cerrar con ✖ (segundo clic sale sin guardar).
  Quedó "PROVEEDOR PRUEBA" en la hoja real (copiado 00:05 antes del ajuste): quitar con permiso.
- [x] 2026-11-30 **✏️ Modificar factura** — PUBLICADO v46: `modificarFactura`
  cambia total y N°, reparte por los % del local (o por los valores si no hay %), no deja bajar de lo ya pagado (pantalla),
  pide motivo y registra en hoja nueva `BD_Cambios_Facturas`. Botón en Historial y en el detalle de deudas. Probado en
  copia de pruebas @39 (ventana y vista previa) y la lógica con hoja simulada; falta probar el guardado real.
- [x] 2026-12-01 **Falla por almacenamiento lleno**: districauchos7 llegó a 16.1 GB de 15 GB (casi todo Gmail/Fotos) → nadie
  podía escribir en sus hojas (POS sin ventas ~9:35–11:40, Gestor con "no tienes permiso"). El cliente compró 400 GB; desde
  ~11:40 todo escribe normal (verificado: ventas en Maldonado y hojas con cambios). No hace falta hacer públicas las hojas:
  los web apps corren con la cuenta que los publica. Falta: que el cliente reingrese ventas no registradas en ese lapso.
- [x] 2026-12-01 **Cupo de diciembre en $0**: no era falla. Las 2 facturas de ECUAMANGUERA ingresadas hoy (11:42 y 11:44)
  tienen emisión 30/11 → cuentan en el cupo de NOVIEMBRE (el POS suma BD_Facturas por columna C Mes + L Año).
- [x] 2026-12-01 **PUBLICADO v47** (districauchos7; real era igual a v46; respaldo v47 en el scratchpad, `prueba13b` = v46 +
  fix13 + fix14, SIN devoluciones): ✏️ editor de factura cambia **fecha de emisión** (actualiza Mes y Año del cupo) y
  **vencimiento** (se corre los mismos días); no deja emisión futura ni vencimiento antes de emisión; fotos dentro del editor y
  **🗑️ quitar archivo** (`quitarEvidenciaFactura`, el archivo queda en Drive); todo se anota en `BD_Cambios_Facturas`
  (4 columnas nuevas de fechas). La pantalla se repinta al instante tras guardar/subir/quitar y la recarga sigue por detrás.
  Scripts: `out/pos-pruebas-scripts/fix13-editar-fecha-fotos.js` y `fix14-repintar-al-instante.js` (también en
  `out/gestor-final`). Volver atrás: `deploy -i AKfycbwWw… -V 46`.
- [ ] Devoluciones a proveedor (POS @8 y Gestor de pruebas @47): el cliente las está probando; publicar el Gestor con
  fix10–12 + fix15 + fix16 solo cuando Chris pase el POS. Preguntas abiertas: ¿bajar stock al confirmar DEVUELTA? ¿guardar costo nuevo?
  2026-12-01 fix15 (pedido del cliente, `out/capturas/112_requisito1.jpeg`): en la ventana "PAGAR A" se listan las devoluciones
  POR CONFIRMAR (descripción, cantidad × valor, FAC/DOC, factura, motivo, total) y cada una tiene casilla "descontar":
  baja el saldo y el monto del cheque al momento. Al guardar el cheque se anota en BD_Devoluciones_Proveedor col 24
  "Descontada_En_Pago" (fecha | ID cheque | N° | quién); sigue POR CONFIRMAR en el POS. Si luego queda VENDIDA/SE QUEDA se
  vuelve a deber (aviso rojo); al anular el cheque se quita el descuento. Probado: 16 pruebas con datos inventados y la
  ventana en el Gestor de pruebas (RECALFRENO $250 → $243.67); no se guardó ningún cheque de prueba. El POS ya muestra "ya descontada" (fix17) y el asistente tiene la casilla (fix16).
  2026-12-02 **fix16 (pruebas @47, también en `out/gestor-final`, SIN publicar al real)**: el 🧮 asistente de cheques ahora
  muestra las devoluciones POR CONFIRMAR con casilla "descontar"; al marcar baja el total y se vuelven a sugerir los
  cheques; las marcadas viajan con el PRIMER cheque (si se anula ese cheque, se quita el descuento). El detalle de factura
  distingue "confirmada en el POS" de "sin confirmar, descontada". Probado: 21 pruebas (`test-fix16.js`) + fix15 sigue 16/16
  + vista en el navegador (RECALFRENO $250 → $243.67, 3 cheques); no se guardó ningún cheque. Script:
  `out/pos-pruebas-scripts/fix16-dev-en-asistente.js`. Copia de pruebas en el scratchpad de la sesión ff5f35af (`prueba16`).
  2026-12-02 **fix17 POS de pruebas @8** (`fix17-pos-ya-descontada.js`, 14 pruebas en `test-fix17.js`): el POS lee la columna 24
  `Descontada_En_Pago` (ahora en DEVPROV_CAB) → en el historial "💸 Ya descontada en un pago del Gestor (fecha · Cheque N°)",
  cabecera del proveedor con cuántas van descontadas; "Se vendió"/"Conservar" y el aviso en caja avisan que se vuelve a deber;
  ya resueltas muestran "⚠️ se vuelve a deber". Las filas parciales copian la marca (el Gestor sigue la cuenta bien).
  Verificado en el navegador que el historial carga (Maldonado); la insignia no se vio en vivo porque no hay ningún cheque de
  prueba con descuento guardado. Para el real: estos cambios van en el POS de Chris (pasarle el script).
- [ ] **Facturas XML del correo** (pedido 2026-12-01, `out/cliente/requisitos 2026-12-01.txt` + `112_requisitonuevo1-6.jpeg`):
  leer los XML del SRI, registrar la factura sola en el Gestor, recepción en el POS escaneando (✅ llegó / ❌ no vino /
  🔙 devolución, "OK a toda"), subir stock e imprimir etiquetas. Plan en 3 fases (1: bandeja XML + registrar en el Gestor de
  pruebas; 2: recepción en el POS de pruebas; 3: stock y etiquetas, con Chris). El correo es Hotmail (districauchosich@):
  propuesta = regla de reenvío a un Gmail del sistema. Preguntas al cliente (a–g) armadas el 2026-12-02, sin respuesta aún:
  reenvío, 3–4 XML de muestra, ¿código del empaque = inventario?, impresora y datos de la etiqueta, repartir a locales,
  ¿guardar costo real?, proveedores sin XML.
  **Respuestas del cliente 2026-12-02** (`out/cliente/respuestas 2026-12-02.txt`, `etiqueta.jpeg`): a) todo llega a
  districauchosich@hotmail.com; reenvío a **districauchos7@gmail.com** (el usuario lo confirma con ellos). b) 3 XML en
  `out/cliente/xml/` (SANAUTOPARTES en CDATA, IMPORTADORADAVILA escapado/UTF-16 con 77 ítems y plazo 60, nota de crédito
  ECUAMANGUERAS). c) el código del proveedor cambia por puntos/comas/números → buscador de parecidos y guardar 3.º/4.º código
  alterno (parte 2, escribe en inventario: con Chris). d) ya tienen un Apps Script de etiquetas (solo poner el código del
  proveedor): lo van a compartir; formato = logo, código vertical, descripción, código de barras y "AJ.JJ" (¿costo en clave?
  PREGUNTAR). e) reparto: producto por producto o toda la factura a un local. f) costo nuevo + historial de costos.
  g) sin XML (PDF/papel): IA lee la foto → revisión humana → corregir (parte 4, después del XML).
  **Parte 1 HECHA en pruebas (Gestor @49, también en `out/gestor-final`, SIN publicar):** fix18 (`fix18-facturas-xml.js` +
  `fix18/servidor.js` + `fix18/cliente.html`, 43 pruebas con los 3 XML reales en `test-fix18.js`). Botón "📥 Cargar XML del SRI"
  en Ingresar nueva factura → ventana con la factura armada como el PDF (costo unitario con descuento + IVA por producto);
  proveedor por RUC (columna 10 "RUC" nueva en BD_Proveedores) o sugerido por nombre; plazo del Gestor vs el del XML (si el
  proveedor no tiene plazo se usa el del XML); "Pasar al formulario" llena todo y al Guardar va por `registrarFacturaXml`
  (mismo reparto por local, XML a Drive, enlace en la evidencia, hoja nueva `BD_Facturas_XML` con ítems JSON y estado
  POR REVISAR). Duplicados: misma clave de acceso → bloquea; mismo N° ya digitado a mano → "🔗 Vincular el XML a esa factura"
  (`vincularXmlAFactura`, no crea otra). Nota de crédito → crédito a favor en BD_Ajustes_Proveedor (`registrarNotaCreditoXml`).
  Probado en el navegador con una copia local (servidor simulado): las 3 vistas y el paso al formulario. NO se guardó nada en
  las hojas de pruebas todavía. Falta: lectura automática del correo.
  **Reenvío del correo LISTO (2026-12-02, probado):** en districauchosich@hotmail.com, regla "Facturas al sistema" = tiene
  datos adjuntos → redirigir a districauchos7@gmail.com. En districauchos7, filtro
  `{to:districauchosich@hotmail.com from:districauchosich@hotmail.com filename:xml}` → etiqueta **Facturas XML** + nunca a
  Spam. Lo que el Hotmail manda a su "Correo no deseado" NO se reenvía (marcarlo "No es correo no deseado"). La lectura
  automática debe leer la etiqueta "Facturas XML" y tomar solo los .xml (también llegan fotos/PDF).
  **Lectura del correo HECHA en pruebas (Gestor @50, también en `out/gestor-final`, SIN publicar):** fix19
  (`fix19-xml-del-correo.js` + `fix19/servidor.js` + `fix19/cliente.js`, 29 pruebas en `test-fix19.js` con Gmail simulado y
  los 3 XML reales; fix18 sigue 43/43). Botón "📬 Facturas del correo (N)" junto a "📥 Cargar XML": lee la etiqueta
  "Facturas XML" (últimos 90 días, hasta 80 conversaciones) de la cuenta con la que corre el Gestor, saca los .xml (también
  dentro de .zip, y en UTF-16), no repite claves, salta las ya registradas y las ocultadas, y las abre en la misma ventana
  del fix18 con "📬 Llegó por correo el … de …". "🙈 No es para registrar" las oculta (hoja nueva `BD_Correo_XML_Omitidos`,
  no borra el correo). Al abrir el Gestor cuenta las nuevas en el botón. Necesita permiso de Gmail: correr UNA vez
  `autorizarLecturaCorreoXml` en el editor con la cuenta que publica (en pruebas y en el real = districauchos7).
  El parche cambia CRLF solo.
  **2026-12-02: el Gestor de PRUEBAS @51 corre con districauchos7** (compartidas como Editor: hoja de pruebas 1r9bw… y copia de Totales 1GcolAl…; sin la segunda el Gestor sale en $0) para leer su
  correo de verdad. Solo en pruebas: `pruebas-sin-correos.js` cambia MailApp.sendEmail y el calendario por versiones que solo
  anotan en el registro (se niega a tocar gestor-final). Push y deploy de pruebas ahora con `clasp -u districauchos7`.
  **Etiquetas: ya existe (revisado 2026-12-02).** Es otra app de Apps Script, "Sistema de Etiquetas: Tabiazo y Maldonado",
  que se abre desde el POS real en ⚙️ Sistema → 🏷️ Etiquetas:
  https://script.google.com/macros/s/AKfycbx37wRyNcm8Y5jlFE8F4CGDWesP9f1vlSe2-ibJAVOs9Gk5nKBKafoTLsw6K5wPOqzB/exec
  Pasos: tamaño (PEQUEÑA 50x40 / GRANDE 98x48), local (Tabiazo / Maldonado) → escanear el código → muestra descripción,
  precio y "codPrecio" (lo más probable es que sea el "AJ.JJ" de la etiqueta, el costo en clave) → 🖨️ IMPRIMIR ETIQUETA (abre
  un PDF). Funciones del servidor: buscarProducto(codigo, local, tipo), ejecutarGeneracionPDF(local, tipo),
  normalizarCodigo, copiarNuevosCodigos_ColumnaI, sincronizarWooCommerce, entre otras. Trabaja con la hoja
  1hp4GItQ…IZPQmk (pestaña gid 1351958361). No tenemos su código del servidor: para la parte 3 basta con abrir ese enlace con el
  código ya puesto o que nos compartan el proyecto. Cusubamba no aparece en la app.
- [ ] **Recepción de mercadería desde la factura del correo** (pedido 2026-12-03, `out/cliente/requisitos 20226-12-03.txt`,
  `punto1a/1b.jpeg`, `punto2a/2b/2c.jpeg`).
  **Punto 1 HECHO en pruebas (Gestor @53, también en `out/gestor-final`, SIN publicar):** fix20 (`fix20-orden-como-pdf.js`): la
  factura del XML se ve en el orden del PDF (por código, comparado como texto: 15300…22650, 4PK…, 6PK…, LP A…; verificado en vivo
  con Dávila, igual al PDF) y hay un botón para verla "como viene en el XML" (se recuerda en el navegador). Solo cambia la vista.
  **Punto 2, etapa A HECHA en el POS de PRUEBAS @9** (`recepcion-a.js` + `recepcion-a/servidor.js` + `recepcion-a/cliente.html`,
  26 pruebas en `test-recepcion-a.js` con la factura real de Dávila): botón "Facturas del correo" en el menú del sistema (junto a
  Gestionar) → lista de facturas registradas en el Gestor desde su XML (BD_Facturas_XML, últimos 120 días) → factura en el orden
  del PDF con buscador/escáner (código exacto, parecido o descripción) → ✔ OK / ⚠ incompleto / ✖ no recibido / ↶ devolución
  (crea POR CONFIRMAR en BD_Devoluciones_Proveedor con costo del XML, FAC/DOC y la factura del Gestor) → etiqueta A Districauchos /
  B del proveedor + reparto Matriz Tabiazo / Cusubamba / Maldonado. Filas revisadas pintadas y subrayadas, novedades (no está en
  la factura: de más / equivocado / mal etiquetado), "OK a toda la factura" (todo a un local), "Terminar" con resumen; si faltan
  productos ofrece "los que faltan NO llegaron". Guarda en la hoja nueva `BD_Recepcion_Facturas` (hoja del Gestor de pruebas).
  **No toca el stock.** Verificado en vivo: el botón y la ventana abren ("No hay facturas para recibir": no hay ninguna factura
  registrada desde XML en pruebas). Falta: registrar una factura de prueba desde XML en el Gestor de pruebas y probar todo.
  Preguntas al cliente (mensaje armado 2026-12-03): ¿lo que no llegó resta de la deuda?; ¿stock por local y bodega?; ¿columna
  del 3.er código alterno?; datos mínimos de producto nuevo; proyecto de etiquetas.
  **Respuestas del cliente 2026-12-03** (`out/cliente/respuestas 2026-12-03.txt`): faltante = crédito por producto faltante en esa
  factura (no devolución); la bodega entra en el reparto; columna nueva para 3.er/4.º código alterno; producto nuevo rápido = solo
  descripción + precio de venta (que ya salga en el POS de otras sucursales) + lista numerada de pendientes de completar; etiquetas =
  la app que ya está en el sistema.
  **Cómo sube el stock hoy (leído en las hojas, solo lectura, 2026-12-03):** el maestro es "Codigos Existentes" (A código, B desc,
  C precio venta, F OEM, H proveedor, I costo, J código alterno; K fórmula de repetidos; L en adelante libre) en el archivo
  Principal y otra copia "Codigos existentes" en el de Maldonado; los Inventario* lo jalan con ARRAYFORMULA (solo G ubicación e I
  ingresos son editables). Stock = J + W + X + R: X = suma de la pestaña "Ingresos" de ese archivo, R = neto de traslados de
  "Maestro Bodega" (archivo de bodega: SUMIFS de "Historial de transferencias" por destino RECIBIDO − origen; bodega = col C).
  Plan: ingresar como fila en "Historial de transferencias" con origen PROVEEDOR y destino TABIAZO/CUSUBAMBA/MALDONADO/BODEGA
  (+ fila en Maestro Bodega si falta el código) y microActualizarConsolidado; comprobar en las copias de pruebas que sube en
  los 4 (Cusubamba usa además "Movimientos"). Ojo: registrarNuevoProductoGlobal del POS escribe el código alterno en la col O
  de Codigos Existentes, pero el alterno real está en la J (posible error de ellos: avisar a Chris).
  **Etapa B hecha en el POS de pruebas @14 (2026-12-03)** con `out/pos-pruebas-scripts/recepcion.js` (reemplaza a recepcion-a.js;
  va sobre la base @8; código en `recepcion/servidor.js` + `recepcion/cliente.html`; 30 pruebas en `test-recepcion.js`, todas bien):
  columna Inventario (✔ código / ⚠ no está); "Buscar coincidencias" (mismo código salvo guiones/puntos, contiene, 1 carácter) +
  buscador manual → "Es este" guarda el código del proveedor en col L/M (CODIGO ALTERNATIVO 3/4, en Principal y Maldonado; el
  buscador de caja también los encuentra); producto nuevo rápido (descripción + precio; costo de la factura en col I; fila
  numerada en la hoja "Pendientes de completar" del archivo Principal); "⚡ guardar de una vez los iguales"; Terminar no carga
  stock si algo que llegó no está en el inventario; al terminar: filas PROVEEDOR → local en "Historial de transferencias" + Maestro
  Bodega + microActualizarConsolidado, crédito por faltante (BD_Ajustes_Proveedor + BD_Creditos_Aplicados, aplicado a la factura)
  y lista de etiquetas con botón a la app de Etiquetas; "📦 llegó después" en factura terminada (sube stock y rehace el crédito).
  Probado en vivo: lista, abrir (~10 s), coincidencias, búsqueda manual, producto nuevo (15430 ✔, ~25 s). Arreglado en vivo: la col H
  (proveedor) tiene lista desplegable y rechazaba "IMPORTADORA DAVILA S A S" → ahora usa el nombre de la lista o la deja vacía, y si
  un intento quedó a medias lo completa. **Falta probar en vivo Terminar** (stock y crédito): bloqueado porque en la factura de Dávila
  **46 de 77 códigos no existen en el inventario (ni en el real, leído 2026-12-03)** y ninguno coincide "igual" → pregunta al cliente
  (abajo). Datos de prueba que quedaron: 6PK2045 y 15420 creados a medias en las copias (en Principal; quizá falten en Maldonado/
  Consolidado), 15430 completo; la factura de Dávila de pruebas quedó con "OK a toda" (Tabiazo), EN REVISIÓN.
  **Respuesta del cliente 2026-12-04:** primero buscar coincidencias por código y descripción; terminar cargando lo que sí está y
  dejar el resto en lista de espera (para ir etiquetando lo que ya está); tabla para crear de una vez los nuevos con código y
  descripción del proveedor y **precio sugerido = costo + 130 %**; etiquetas de todo lo cargado (se etiqueta en Matriz y se envía);
  lo que queda en Matriz va a una lista para asignar ubicación (las sucursales verifican y ponen la suya).
  **Hecho en el POS de pruebas @16 (2026-12-04)**, 36 pruebas bien: Terminar ya no se traba (lo que no está en el inventario queda
  ⏳ en espera, col. "en espera" en la lista de facturas, y se carga solo con su reparto al resolverlo: código alterno, producto
  nuevo, tabla o "iguales"); coincidencias por código, **código del proveedor dentro de la descripción del inventario** (fuerte) y
  por descripción; vista "📋 Productos sin inventario": por fila descripción editable, costo, precio sugerido editable,
  coincidencias con "Es este", y "➕ Crear los marcados" en bloque (Codigos existentes de los 2 archivos, Consolidado, Firebase
  catalogo_maestro, Pendientes de completar numerados); botón "🏷️ Etiquetas Districauchos" en la factura terminada; vista
  "📍 Ubicación pendiente en Matriz" (lo que entró a Tabiazo sin ubicación en InventarioTabiazo col G → la guarda en G y en
  Consolidado). En vivo con Dávila: de 29 sin inventario solo 5 quedan marcados como nuevos; los otros 24 tienen coincidencia.
  Nueva columna 22 "Ubicacion_Matriz" en BD_Recepcion_Facturas.
  - [ ] Confirmar con el cliente: el +130 % se calcula sobre el costo **sin IVA** (con descuento) de la factura. Si es con IVA,
    cambiar `RECEP_MARGEN_SUGERIDO`/`recepPrecioSugerido_`.
  **Terminar probado en vivo (2026-12-04, Dávila):** 150 unidades al stock (Tabiazo 145, Cusubamba 3, Maldonado 2), 29 productos
  (87 u.) en espera, crédito por faltante $2.75 (15360 ×1) verificado en el Gestor de pruebas (AJU-FALT Aplicado + APL-FALT
  Activo); 150 + 87 + 1 = 238 unidades de la factura. Tardó ~90 s → ahora el Consolidado se actualiza en bloque (@17).
  **Problema encontrado y corregido (@18):** códigos del proveedor iguales a códigos nuestros de OTRO producto (Dávila 15350,
  15360, 15390, 15410 = nuestras mangueras; 17300 = pastilla; 17700 = colgante). Ahora un código igual solo cuenta si la
  descripción se parece (≥2 palabras), el código está en nuestra descripción o el proveedor coincide; si no, sale
  "⚠ ¿otro producto?" y queda en espera. "Es este" lo enlaza en la hoja nueva **"Codigos por proveedor"** (archivo Principal:
  proveedor, código proveedor, código inventario); producto nuevo con código propio sugerido (ej. 15350-DAV) que queda enlazado.
  40 pruebas bien. Ojo: en las copias de pruebas esos 6 ya recibieron stock por error en la prueba (solo datos de prueba).
  - [ ] Probar en vivo: resolver en la tabla (Es este / crear) con la factura ya terminada → que cargue lo que estaba en espera;
    ubicaciones de Matriz; "llegó después".
  Siguiente después: etapa C (etiquetas). Para el real: todo pasa por Chris.
- [ ] (hecho arriba) Gestor a la cuenta districauchos7 (Christian comparte el proyecto + 4 hojas como Editor; inicio de sesión de
  districauchos7 en nuestro equipo por videollamada). Luego: apagar `CORREOS_POR_CARTERO`, correr `autorizarCorreoYCalendario`
  como districauchos7 y no hace falta el cartero.
- [x] 2026-11-28 (deploy @36): pedidos de `out/cliente/requisitos 2026-11-28.txt` — asistente con mapa de cupo por
  mes/fecha (libre y girado), cuotas mensuales iguales con plazo desde la última factura y días de más, detalle por
  factura, modo claro con letras grandes para todo el Gestor, correo del proveedor, y mover un cheque para liberar cupo
  (correo programado o inmediato + evento en calendario con invitado districauchos7@gmail.com + deshacer).
- [x] 2026-11-28 (deploy @37): modo claro también para colores que el navegador reescribe en rgb() (recuadro negro de "Pagar a"); "Ver" en Historial Cheques ya no abre el panel de cheques movidos. Prueba de envío: SANDRO VARELA $228.55 movido 30 dic → 10 feb con correo al Gmail del equipo (sin calendario): ✅ el correo llegó.
- [ ] Después de la prueba: ↩ Deshacer el movimiento de SANDRO VARELA y anular el cheque de prueba PROVEEDOR PRUEBA N° PRUEBA-01 ($10, 30 dic).
- [x] 2026-11-28: el cliente revisó y **aprobó lanzar al Gestor real** (propuesta: domingo 2026-11-29 en la noche, con respaldo;
  si algo falla se vuelve a la versión anterior). Devoluciones del POS (bloque D) quedan para una segunda entrega.
- Datos del Gestor real: proyecto "Utilidades districauchos VCH" (copia en `out/codigo-utilidades`, NO-PUSH), dueño chris96vm,
  nuestra cuenta puede editar. El 2026-11-28 el código real era idéntico a esa copia. Implementación real v41 (USER_DEPLOYING):
  **corre con la cuenta de quien actualiza la implementación** → la versión nueva la publica Christian, no nuestra cuenta.
- [ ] El cliente quiere los correos desde districauchos7@gmail.com. Propuesta A (recomendada, falta que el usuario y el cliente
  la confirmen): "cartero" en la cuenta districauchos7 (activador cada minuto: envía BD_Correos_Programados y crea/borra los
  eventos en su calendario); el Gestor sigue como Christian. B: que districauchos7 publique el Gestor (necesita acceso a todas las hojas).
- [ ] Preguntar al cliente (mensaje ya enviado o por enviar) si pasamos plazos/grupos/FAC-DOC/correos de proveedores de pruebas al real.
- [x] 2026-11-29 ~23:56: **código final subido al Gestor real (HEAD)** desde `out/gestor-final` (real seguía igual a la v42;
  IDs reales, Firebase encendido, sin letrero). Correos y calendario por el **cartero** (`out/cartero/Cartero.js`, cuenta
  districauchos7, cada 5 min; `CORREOS_POR_CARTERO = true`). Datos de pruebas: `revisarDatosDePruebas` / `traerDatosDePruebas`.
  La implementación sigue en **@42** hasta que Christian cree la versión nueva (volver atrás = elegir la 42).
- [x] 2026-11-30: Christian publicó la **versión 43** (verificado: igual a `out/gestor-final`). Volver atrás = elegir la 42.
- [ ] Christian: confirmar respaldo de la BD real y que está compartida como editor con districauchos7; mandar el registro de
  `revisarDatosDePruebas` y luego correr `traerDatosDePruebas`.
- [x] 2026-11-30 novedades del cliente (`out/cliente/3011_requisito1/2.jpeg`), **subido al HEAD 11:42** (la implementación
  sigue en @44 = versión de anoche con el ajuste de PROVEEDOR PRUEBA; falta que Christian cree la versión nueva; volver = 44):
  plazos sí se guardaban (verificado en vivo, no se perdió nada) pero no cambiaban el vencimiento → ahora Guardar lo aplica
  a sus pendientes (sin botón global, a pedido del usuario: para lo ya guardado se usa 📅 Vencimientos por fila); botón ➕ Foto / 📸 Ver en el detalle de deudas y en el Historial completo (antes solo
  existía escondido dentro de la ventana 💸 Pagar; verificado en vivo 2026-11-30); Firebase se sincroniza también tras
  cambiarTipoDocFactura, moverChequeYAvisar y deshacerMovimientoCheque (antes quedaban viejos en pantalla).
- [ ] districauchos7: proyecto nuevo con `Cartero.js` y correr `instalarCartero`; probar moviendo un cheque de prueba.
- [x] Antes de subir: volver a bajar el real y comparar; armar la versión final (ID de la BD real, Firebase encendido, cajas como
  en el original, sin letrero rojo, `appsscript.json` del real); el usuario da permiso explícito para el push de ese lanzamiento.
- [ ] Autorizar correo/calendario en la copia: correr `autorizarCorreoYCalendario` en el editor (lo hace el usuario).
- [ ] Anular los cheques de prueba que el cliente generó el 27/11 (ocupan el cupo de dic/ene), si confirma que eran pruebas.

**Nuestros: Semana 4**
- [x] Servidor preparado: seguridad, swap y Docker (2026-11-19).
- [x] Página instalada en el VPS (2026-11-19). Era: VPS **ffxf Nano** (1 vCPU, 2 GB, 20 GB; Montreal) + 2 GB de swap; las imágenes se construyen fuera del servidor, Docker, `.env` de producción y `secrets/google-sa.json`.
- [x] Nameservers del dominio pasados a Cloudflare (2026-11-19). El dominio sigue registrado en WordPress.com.
- [x] Lanzamiento: DNS en Cloudflare apuntando al servidor, con proxy y Full (strict) (2026-11-19).
- [x] Cloudflare: DNS, HTTPS y proxy hacia la web (2026-11-19). La API no se expone.
- [x] SMTP para los avisos de pedidos (Brevo, 2026-11-19).
- [x] El cliente confirmó que recibe el correo de prueba en su Hotmail.
- [x] `import-prices` corrido contra la base del servidor (65 precios, 2026-11-19).
- [x] `PAYMENTS_MODE=payphone` y compra real de $1 (2026-11-23, pedido #1002, con cuenta): pagado, correo al local enviado,
  ligado a la cuenta y datos guardados. Anularla en PayPhone Business (lo hace el usuario). El #1001 ($4.50, 2026-11-19) es
  una prueba vieja que quedó Pending: no cobra ni se muestra.
- [ ] Desactivar la aplicación PayPhone vieja (tipo API) después de la compra de prueba.
- [x] Plan WordPress.com Personal ($9/mes) cancelado 2026-12-05: renovación automática apagada, **caduca el 9-dic-2026** (no se
  cobra más). El dominio no se tocó. Después del 9-dic ya no sirve el "volver a la página vieja" de emergencia.
- [ ] Revisar en el celular real antes del lanzamiento.

- [ ] **Reseñas en la página**: esperar 8–10 buenas con texto (ver §6, 2026-11-22). Revisar de vez en cuando los 3 perfiles.

**Ideas para después**
- Medidas y fotos del PDF de importación. No se extrajeron porque el texto del PDF mezcla datos entre productos.
- Aviso automático por WhatsApp con la API oficial de Meta.
- Panel simple de pedidos para el local.

## 8. Enlaces de los sistemas (revisado 2026-12-02)

Salen de Apps Script → Implementar → Gestionar implementaciones (no usar los enlaces /dev ni "HEAD").

| Sistema | Versión | Enlace |
|---|---|---|
| Gestor de pagos REAL | @50 (2026-12-06: + retenciones sin error; devoluciones + facturas XML del correo al POS + revisión de bodega + facturas grandes) | https://script.google.com/macros/s/AKfycbwWwM2zbMncj2EqxrexO66mxzpCnMYmA89-BhDRpY5hCsg6_gj4g6IMZJydBtgQr_ZB/exec |
| POS / buscador REAL | @381 (2026-12-06: recepción, llegadas, devoluciones, últimos ingresos con costo, modo claro; publicada por Chris) | https://script.google.com/macros/s/AKfycbw0ASaGfq74QrSsw-kAsnZDkt5INAOfy0Qo80x82bnuPH-q6RW2YC73mrtL6EWcbySkuw/exec (un local: `?page=ventas&local=Maldonado`) |
| Etiquetas (del cliente) | — | https://script.google.com/macros/s/AKfycbx37wRyNcm8Y5jlFE8F4CGDWesP9f1vlSe2-ibJAVOs9Gk5nKBKafoTLsw6K5wPOqzB/exec |
| Gestor de PRUEBAS | @63 (+ fix26 empresas ocultas; + fix25 retenciones sin error; corre con districauchos7; + facturas del correo al POS, revisión de bodega al pagar y fix23: todo el correo, no solo 80; fix24: facturas con muchos productos) | https://script.google.com/macros/s/AKfycbxuN57Q6uIU9RhibbghAxo0w1LHOoSLJ747vSRknV7b61yJMVi8ej_dmJlxfUNk3Za9/exec |
| POS de PRUEBAS | @50 (grupos de proveedores de BD_Proveedores + stock antes de repartir + código con otro final + WhatsApp de los locales + factura en tiempo real + categorías + etiquetas J/stock por OEM/poner en 0 + costo con IVA + precio por OEM + otro proveedor + no es producto · @25 + apóstrofos = guiones + precio sugerido + últimos ingresos + etiquetas con logo B/N + facturas que llegan por correo + filtro por mes + costo y 2000 filas en últimos ingresos + facturas con muchos productos + modo claro con letras grandes) | https://script.google.com/macros/s/AKfycbyD87Nmjb9Wp3ZKh00oH8G3C4LjSlp7_2TxfccHuekWqah-qJq2jor8wZAwWJxEKqbr/exec |

## 9. Cómo retomar en una terminal nueva

```bash
cd C:\dev\districauchos
docker compose --profile web up -d --build     # todo: db, search, worker, api, web
# web: http://localhost:3000  ·  API: http://localhost:8080/api/health
dotnet test                                    # pruebas
```

- Los archivos privados que no están en GitHub (`.env`, `secrets/`, `BRIEF-*.md`, `out/`) **solo existen en esta computadora**. Conviene tener una copia de seguridad aparte, por ejemplo en un gestor de contraseñas o un disco cifrado.
- Al terminar cada sesión de trabajo, actualizar §3, §6 y §7 de este archivo.
