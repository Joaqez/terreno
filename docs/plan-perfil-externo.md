# Plan: perfil externo (jefe de tienda / vendedor de punto de venta)

Armado el 2026-12-07 a partir del brief "Nuevo perfil de jefe de tienda" (Brand On) y de la revisión del repo. Es el plan completo, incluidas las partes que primero quedaron "para después". Nada de esto está implementado todavía.

Cada etapa se prueba en el canal dev (https://terreno-62d96--dev-vdsp22pw.web.app) y se sube a producción solo con aprobación. Lo que se vaya decidiendo pasa a CLAUDE.md (reglas de negocio) y se marca acá como hecho.

---

## 1. Decisiones pendientes

Cada etapa dice cuáles necesita. Mientras no estén respondidas, el plan usa el **supuesto** de la tercera columna.

| # | Pregunta | Supuesto mientras tanto | Bloquea |
|---|---|---|---|
| D1 | ¿El externo cuenta **unidades** o solo marca **presencia** como los vendedores? | Unidades (exhibición y bodega por SKU; vacío = "no informado", distinto de 0). Los vendedores siguen con presencia. | E2 |
| D2 | ¿Quién aprueba reportes? | Supervisores **y** el vendedor asignado a esa tienda. | E3 |
| D3 | ¿Cómo entran? ¿Una cuenta por persona con correo, o una por tienda? | Una por persona, con correo y contraseña. | E1 |
| D4 | ¿El reporte externo actualiza lo precargado en "Productos en tienda" del vendedor? | Sí, al **aprobarse**: unidades > 0 = presente. No cuenta como visita ni gestión del día. | E3 |
| D5 | ¿El objetivo (8 reportes) es **por persona** o **por tienda**? El brief dice "máx. 2 por tienda por semana" y también "tienda con varios usuarios sin duplicar". | Por tienda: los reportes de cualquier usuario de esa tienda suman al mismo objetivo, con máximo 2 por semana. | E4 |
| D6 | ¿Con qué tiendas parte el piloto? | 2 o 3 tiendas reales de una cadena, más las tiendas `-prueba`. | E1 |
| D7 | ¿Quién crea las capacitaciones y quién aprueba el contenido regulado? | Un supervisor crea; otro supervisor (o quien se defina) aprueba antes de publicar. | E6 |
| D8 | ¿Qué notificaciones van por correo y cuáles se quedan dentro de la app? ¿Push? | Dentro de la app para todo. Correo solo para "reporte por revisar" e "incidencia urgente". | E8 |
| D9 | ¿Qué reconocimiento no material se usa (insignia, certificado)? | Insignia en la app + certificado PDF descargable. | E4 |
| D10 | Fuera del código: revisión legal de recompensas e incentivos, y autorización de las cadenas. | Recompensas materiales **no** se construyen. | E11 |

---

## 2. Arquitectura

### 2.1 Principios
- **Misma app, mismo Firebase.** No hay proyecto nuevo, base nueva ni login nuevo. El rol decide qué ve cada uno al iniciar sesión.
- **La seguridad está en las reglas de Firestore y Storage**, no en esconder pantallas. Un externo que manipule la URL o llame a Firestore directo no debe poder leer otra tienda.
- **Los vendedores no se tocan.** Cada etapa termina con la prueba de regresión del flujo de visita (ver §6).
- **Lo nuevo va en colecciones aparte**, sin migrar datos existentes. Así cada etapa se puede revertir sin tocar visitas ni tiendas.
- **Las cifras derivadas se calculan, no se guardan como contador.** El avance de objetivos se recalcula desde los reportes aprobados, y por eso no puede contar dos veces, ni ante reintentos ni ante envíos simultáneos.

### 2.2 Roles
Se usa la colección `vendedores` que ya existe (no se duplican usuarios). Campos nuevos:
- `rol`: `'vendedor' | 'supervisor' | 'externo'`
- `tiendaId` (solo externos), `jefeTiendaId?` (enlace con `jefesTienda` si esa persona ya está registrada)
- `activo: boolean` (desactivar sin borrar), `creadoPorId`, `creadoEn`

### 2.3 Colecciones nuevas

| Colección | Qué guarda | Notas |
|---|---|---|
| `reportesTienda` | Un reporte: tienda, cadena, autor, fecha, `stock[]` (`{productoId, sku, nombre, exhibicion: number \| null, bodega: number \| null}`), `exhibicion[]` (respuestas), `fotos[]` (`{url, hash, tomadaEn}`), observaciones, `estado`, `semana` (ISO, hora Chile), `revision`, `historial[]` | El id lo genera el celular: un reintento sin señal no crea duplicados. Una corrección edita el mismo documento (`version` +1). El borrador vive solo en el celular. |
| `preguntasExhibicion` | Preguntas del estado del exhibidor para externos (iluminación, limpieza, daño, material...) | Mismo patrón que `preguntasMantencion`, editable desde el panel. Un "No" pide comentario y puede pedir foto. |
| `incidencias` (+ subcolección `comentarios`) | Ticket: número, tienda, autor, categoría, descripción, prioridad, fotos, `asignadoAId`, estado, fechas | El número correlativo se asigna con una transacción sobre un contador. |
| `capacitaciones` | Título, descripción, archivos (PDF, video, imagen en Storage), segmentación (cadenas, tiendas, marcas, roles), estado (`borrador → en_revision → publicada / despublicada`), quién aprobó, cuestionario opcional | |
| `intentosCuestionario` | Usuario, capacitación, respuestas, puntaje, aprobado, fecha | Ver §2.5 sobre corrección en servidor. |
| `objetivos` | Configuración: reportes requeridos (8), máximo por semana (2), separación mínima, vigencia, capacitaciones obligatorias, tiendas participantes, reconocimiento | Versionada: un cambio de reglas no reescribe ciclos cerrados. |
| `notificaciones` | Para quién, tipo, texto, enlace, leída | Dentro de la app desde E3. Correo y push en E8. |
| `auditoria` | Altas, desactivaciones, reasignaciones, aprobaciones, rechazos, correcciones | Solo se puede crear, nunca editar ni borrar (lo exigen las reglas). |

Cambios menores en lo existente, todos opcionales y sin romper nada:
- `Tienda`: `region`, `activa`.
- `Producto`: `imagenUrl?` (foto del producto en el reporte) y `stockMinimo?` (alerta de inventario bajo). El EAN es el SKU, que ya es el id.

### 2.4 Carga de datos por rol
Hoy `inicializar()` en `store.ts` escucha **todas** las tiendas, jefes y preguntas. Con reglas por tienda, esa consulta le falla a un externo, porque Firestore no filtra: rechaza. Por eso:
- **Vendedor y supervisor:** sin cambios.
- **Externo:** camino propio. Lee solo su `tiendas/{tiendaId}`, el catálogo filtrado con `productosParaTienda()`, sus reportes e incidencias (con `where('tiendaId', '==', …)`) y las capacitaciones que le corresponden.
- **Se elimina la creación automática** del perfil `vendedor` al primer login. Una cuenta sin perfil creado por un supervisor ve "Tu cuenta no está habilitada".

### 2.5 ¿Hace falta servidor (Cloud Functions)?
Casi todo se resuelve con reglas y sin servidor, incluida la creación de cuentas: el panel crea el usuario con una instancia secundaria de Firebase y le manda el correo para elegir contraseña. El servidor sí hace falta para:
- **Correo y push** (E8), y el reporte de visitas por correo que está pendiente desde el 16/11.
- **Corregir cuestionarios sin exponer las respuestas.** Si las respuestas correctas viajan al celular, alguien con conocimientos las puede ver. Para el MVP se acepta (bajo riesgo); con certificados de por medio, se corrige en servidor (E8).
- **Bsale** (E9) e **IA en fotos** (E10).

Requiere la facturación de Google Cloud al día; el 23/11 estuvo bloqueada (ver CLAUDE.md, "Fotos y facturación").

### 2.6 Matriz de permisos (resumen)

| Dato | Externo | Vendedor | Supervisor |
|---|---|---|---|
| Su tienda | Leer | Leer todas | Leer y editar todas |
| Otras tiendas | ✗ | Leer | Leer y editar |
| Catálogo | Solo el de su cadena | Todo | Todo y editar |
| Visitas de vendedores | ✗ | Las suyas | Todas |
| Reportes externos | Crear y leer los de su tienda; editar solo si piden corrección | Leer los de sus tiendas; aprobar si D2 = sí | Todo |
| Incidencias | Crear, leer y comentar las de su tienda | Las de sus tiendas | Todas |
| Jefes de tienda | ✗ (o solo su ficha) | Como hoy | Como hoy |
| Usuarios y roles | Solo su perfil, sin poder cambiar `rol`, `tiendaId` ni `activo` | Solo su perfil, sin poder cambiar `rol` | Todos |
| Capacitaciones | Las publicadas que le corresponden | Leer | Crear, aprobar, publicar |
| Auditoría | ✗ | ✗ | Leer |

### 2.7 Pantallas nuevas

**Externo** (rutas `/tienda/...`):
- **Inicio.** Muestra nombre, tienda, logo de la cadena, tarjeta "Mi objetivo" (aprobados X de 8, esta semana X de 2), reportes pendientes, capacitaciones pendientes, incidencias abiertas y notificaciones. Tiene accesos a Hacer reporte, Capacitaciones, Manuales, Reportar problema, Mis objetivos, Historial y Contactar a mi ejecutivo (Llamar o WhatsApp al vendedor asignado, reutilizando `contacto.ts`).
- **Reporte**, en pasos con la misma barra de progreso de la visita: Stock → Exhibidor → Fotos → Observaciones → Revisar y enviar.
- **Mis reportes** (estado y motivo de rechazo o corrección), **Incidencias** (lista, nueva, detalle con comentarios), **Biblioteca / Capacitaciones**, **Cuestionario**.

**Vendedor:**
- "Mis tiendas" con los reportes e incidencias de su cartera y aprobación si D2 = sí.
- Aviso en Inicio cuando hay algo por revisar.

**Supervisor (panel):**
- Usuarios externos: crear, invitar, desactivar, reasignar.
- Reportes por revisar, Incidencias, Capacitaciones y su editor, Objetivos (configuración).
- Gestión de tiendas: indicadores, mapa y exportar.
- La ficha de tienda que ya existe suma pestañas de reportes, incidencias, usuarios externos y evolución del stock.

---

## 3. Etapas

Tamaño relativo: S = pequeña, M = mediana, L = grande.

### E0 — Seguridad (L) · requisito para todo lo demás
- Reglas de Firestore por rol, según la matriz §2.6. Nadie puede cambiarse su propio `rol`. Las tiendas creadas con "Nueva visita" siguen funcionando.
- Reglas de Storage por ruta: fotos de visitas para internos; fotos de reportes para la tienda dueña e internos.
- Eliminar la creación automática de perfil en `inicializar()`. Antes, verificar que todas las cuentas actuales tengan su documento en `vendedores`.
- Apagar el registro público en Firebase Auth (consola). Antes, confirmar que hoy está prendido.
- Las reglas quedan versionadas en el repo y se despliegan con `firebase-tools` usando la cuenta de servicio (hoy se pegan a mano en la consola).
- **Listo cuando** una cuenta externa de prueba no pueda leer `tiendas` completas, ni `visitas`, ni otra tienda, ni cambiarse el rol (probado con un script que intente cada cosa), y el flujo completo de Benjamín y Santi siga funcionando en dev.
- **Reversión:** volver a desplegar las reglas anteriores (están en git).

**Estado: ✅ HECHA y en producción (2026-12-07).**
- App en producción y reglas publicadas el 2026-12-07 (Firestore `a979e0ac-5473-4fe3-a9a9-4526a34eeb62`, Storage `cbedccb1-5b2d-4717-944b-32ec66c6c1fb`). 75/75 pruebas de reglas y prueba en vivo con una cuenta vendedor de prueba: lee lo que necesita y recibe 403 al intentar subirse el rol, aprobarse, asignarse tiendas o escribir jornadas ajenas.
- Revisado antes: las 5 cuentas de Auth tenían perfil; las fotos estaban todas bajo `jornadas/<uid>_<fecha>/`.
- La cuenta de servicio tiene el rol "Firebase Rules Admin" (lo dio el usuario) para correr las pruebas. Las reglas se publican con `scripts/desplegarReglas.js` (API de Firebase Rules), no con `firebase deploy`: firebase-tools falla con 403 al consultar si la API de Storage está habilitada.
- **Reversión** a las reglas anteriores a E0: `node scripts/desplegarReglas.js --revertir 045a52dd-30f5-4940-ac4b-0815e598625f bc373bf1-591c-4808-81b0-80ee35baf00c`.
- **Registro con aprobación (agregado a E0 por pedido del usuario, 2026-12-07):** "Crear cuenta" en el inicio de sesión + `solicitudesAcceso` + aprobar/rechazar en el panel de vendedores + "¿Olvidaste tu contraseña?". Sin código de invitación; el aviso de solicitudes nuevas es solo dentro de la app (correo en E8). Reemplaza el "Crear vendedor desde el panel" que se había propuesto. En E1, aprobar a alguien de una tienda creará el perfil externo con su tienda.
- **Registro público: se deja prendido, a propósito.** Hoy está prendido, pero las reglas ya dejan a una cuenta sin perfil sin acceso a nada. Apagarlo obligaría a crear las cuentas externas de E1 con un servidor (Cloud Functions), porque el panel ya no podría crearlas. Se revisa en E8. Riesgo que queda: una cuenta sin perfil podría subir imágenes a su propia carpeta de Storage (no ve nada ajeno); se cierra cuando se apague el registro.

### E1 — Cuentas externas e inicio del externo (M) · necesita D3, D6
- Panel: crear usuario externo (nombre, correo, tienda, enlace opcional a un jefe existente), mandarle el correo de invitación, desactivar, reactivar y reasignar tienda. Cada acción queda en `auditoria`.
- Camino de carga del externo (§2.4) y su Inicio, todavía sin objetivos.
- Datos de prueba: un externo de prueba en `copec-prueba`. Se filtran de los listados igual que hoy las tiendas `-prueba`.
- **Listo cuando** el supervisor crea la cuenta, la persona elige su contraseña desde el correo, entra y ve solo su tienda.

**Estado: ✅ HECHA (2026-12-07). Reglas publicadas (Firestore `85db13e1-abea-4396-9e69-64dd9536dc63`, Storage `8acff019-bdbf-44b3-9aad-6fcdd733547a`; las de E0 eran `a979e0ac-…` / `cbedccb1-…`). ✅ En producción desde el 2026-12-07.** Decisiones: piloto con las tiendas `-prueba` (D6); **una tienda por persona**; entran con su correo (D3, por ahora).
- Las cuentas no las crea el supervisor: la persona se registra ("Crear cuenta" de E0, marcando "En una tienda") y el supervisor la aprueba con **"Aprobar y elegir su tienda"** (`SelectorTienda.tsx`, las `-prueba` salen primero). Eso crea el perfil `rol: 'externo'` + `tiendaId`.
- Perfil externo: `ExternoInicioScreen` (su tienda, cadena, módulos marcados "Pronto" y su ejecutivo con WhatsApp / Llamar / Correo). Es la única pantalla de su navegación; cualquier otra dirección lo devuelve ahí.
- Carga por rol (`escucharSegunRol()` en `store.ts`): el externo escucha solo su tienda y el catálogo. El rol queda en la caché para abrir sin señal; sin caché se espera al perfil antes de mostrar la app.
- Panel: vendedores separados en "Equipo Brand On" y "Personas de tiendas"; en el detalle, "Su tienda" (cambiar), "Teléfono" para internos (lo ve el externo) y "Desactivar / Reactivar cuenta" para todos. La ficha de tienda lista sus personas con cuenta; el selector de vendedor asignado ya no muestra externos.
- `auditoria`: aprobar, rechazar, cambiar rol, cambiar tienda, desactivar, reactivar.
- Reglas: 102 pruebas (27 nuevas). El externo lee su tienda (de a un documento), el catálogo completo (no trae precios; la app filtra por cadena), su perfil y el de su ejecutivo; nada más.
- **Enlace con jefe de tienda (2026-12-07):** en el detalle de la cuenta (panel) se enlaza con un jefe activo de su tienda (primero los que coinciden por correo o nombre; un jefe no puede estar enlazado a dos cuentas) o se registra como jefe nuevo con los datos de la cuenta. Queda en `Vendedor.jefeTiendaId` ('' = sin enlace); la ficha del jefe muestra la cuenta. Cambiar la tienda suelta el enlace. Sin cambios en reglas.
- Pendiente: si se le cambia la tienda o se desactiva con la app abierta, el cambio se ve al volver a abrirla.

### E2 — Reporte de tienda (L) · necesita D1
- Pasos: stock por SKU del catálogo de la cadena, agrupado por línea como hoy, con exhibición y bodega, total calculado, quiebre (0 en ambos) y "hay en bodega, falta en exhibición"; exhibidor con `preguntasExhibicion`; fotos (varias, comprimidas, con fecha, reemplazables); observaciones; resumen y enviar.
- Borrador local y cola sin señal (reutiliza `offline.ts`). Envío idempotente (§2.3).
- **Fotos repetidas:** huella de cada foto; si coincide con otra de la misma tienda, se avisa y queda marcada para quien revisa.
- **Listo cuando** se completa un reporte en un celular de gama media en menos de 3 minutos, también con señal intermitente, sin duplicarse.

**Estado: ✅ HECHA y en producción (2026-12-07).** Reglas publicadas (Firestore `2879a114-2328-4605-a627-658d44c493bf`, Storage `8ef7bf39-7d07-47de-8411-3cd50e1b48b6`). D1 = **unidades**. Probado por el usuario con "Alejandro Pérez" (su cuenta de prueba, externo en `aramco-prueba`). Preguntas: las 3 actuales quedaron también para tiendas y se agregaron 4 solo para tiendas (limpio, sin daños, ordenados, material informativo); estuvieron desactivadas un rato porque la app de E1 no conoce `paraVendedores` y se las mostraría a un vendedor que siga con esa versión abierta. **Reactivadas el 2026-12-07** (el usuario confirmó que nadie tenía la app abierta). Ojo general: un cambio de datos de configuración tiene que ser compatible con la app que está en producción y con la que la gente pueda tener abierta.
- Pasos (`ReporteStock` → `ReporteExhibidor` → `ReporteFotos` → `ReporteEnviar` → `ReporteEnviado`; barra "Paso X de N" + Cancelar en `BarraReporte.tsx`). Historial en `MisReportesScreen`. Se entra desde "Hacer reporte" / "Historial" del inicio del externo, que además muestra reportes de la semana y el último.
- **Stock:** una fila por sabor del catálogo de la cadena, agrupado por línea, con casilleros Exhibidor y Bodega. Vacío = no informado (≠ 0). Hay que informar todo para seguir (la bodega no, si se marca "No pude revisar la bodega"); "0 en lo vacío" llena una línea. Marca quiebre (0 en total), reponer de bodega (0 en exhibidor, hay en bodega) e inventario bajo (si el producto tiene `stockMinimo`; todavía no hay pantalla para fijarlo).
- **Exhibidor:** no se creó `preguntasExhibicion`; se reutiliza `preguntasMantencion` con `paraVendedores` / `paraTiendas` (casillas en `AdminChecklistScreen`). Mismas reglas: todas obligatorias, un "No" pide comentario.
- **Fotos:** 1 a 5, se suben al tomarlas a `reportes/<uid>/<reporteId>/`. Huella SHA-256: la misma foto dos veces en un reporte no se acepta; si ya estaba en otro reporte de la tienda queda `repetida: true`.
- **Borrador** en el celular (AsyncStorage, `src/lib/reportes.ts`): se retoma si se cierra la app. El id del reporte se genera al empezar y se envía por la cola offline, así un reintento no lo duplica.
- El reporte guarda `semana` (ISO, hora de Chile) para E4. Nunca toca Bsale ni genera pedidos.
- Reglas: 123 pruebas (21 nuevas).

### E3 — Revisión y vista del vendedor (M) · necesita D2, D4
- Panel y vendedor asignado: listado "por revisar", detalle (fotos, stock, exhibidor), y botones Aprobar, Rechazar (motivo obligatorio) y Pedir corrección (motivo obligatorio). El externo corrige el mismo reporte.
- Al aprobar se actualiza `ultimoInventario` (si D4 = sí).
- Notificaciones dentro de la app: "reporte por revisar" para internos; "aprobado / rechazado / corregir" para el externo.
- **Listo cuando** un rechazo no suma y una corrección no crea un reporte nuevo.

**Estado: ✅ HECHA (2026-12-07). Reglas publicadas (Firestore `6c039eac-0050-4e4c-a000-f8ebbc42c481`, Storage `f59b64b5-ed14-4e35-9b33-d53e09b53dba`; las de E2 eran `2879a114-…` / `8ef7bf39-…`). ✅ En producción desde el 2026-12-07; probado completo por el usuario (enviar → pedir corrección → corregir → aprobar → precarga de la tienda).** D2 = **solo supervisores aprueban**; D4 = **sí**, un reporte aprobado actualiza `ultimoInventario` de la tienda (unidades > 0 = presente) si es más nuevo que el que había.
- Panel: `AdminReportesScreen` ("Por revisar" en vivo / "Todos", link en Administración y aviso en el Inicio del supervisor) → `AdminReporteDetalleScreen` (stock con lo urgente primero, exhibidor, fotos con "ya usada en otro reporte", observaciones, revisiones) con **Aprobar**, **Pedir corrección** y **Rechazar** (estos dos con motivo, que ve la persona de la tienda). La ficha de tienda lista sus reportes y el "último inventario" puede venir de un reporte.
- Persona de tienda: aviso en el inicio si tiene reportes para corregir; en el historial ve el motivo y "Corregir reporte", que reabre el mismo reporte (mismo id, versión + 1, misma semana para E4, revisiones intactas).
- `revision` + `historial` en el reporte; cada decisión queda también en `auditoria`.
- Reglas: 131 pruebas (8 nuevas). Solo un supervisor revisa; el autor solo reenvía una corrección sin tocar el historial.
- **Mejora de la cola (2026-12-07):** al revisar la prueba de E2 se vio que, si el servidor rechazaba un envío por algo que no fuera falta de señal, la cola no avisaba nada, y que solo reintentaba al abrir la app. Ahora avisa esos rechazos, reintenta al volver la señal, y el historial muestra "Sin enviar todavía" con el error. (Esa prueba no tuvo falla: el usuario llegó al último paso pero no envió; se verificó además en vivo que Alejandro puede crear reportes.)
- El vendedor asignado ve los reportes de sus tiendas (2026-12-07): link "Reportes de mis tiendas" en su Inicio, misma pantalla del panel filtrada a sus tiendas y sin botones de revisión.

### E4 — Objetivos y reconocimiento (M) · necesita D5, D9
- Configuración en el panel (`objetivos`) sin valores fijos en el código.
- Cálculo: reportes aprobados ordenados por fecha de envío, máximo N por semana lunes a domingo en hora de Chile y separación mínima; cada 8 contabilizados se cierra un ciclo y empieza otro. Los adicionales se envían igual, pero no suman.
- Tarjeta "Mi objetivo", historial de ciclos, insignia y certificado al completar.
- Pruebas automáticas del cálculo (sin Firebase): 3 aprobados en una semana → cuentan 2; 8 en 4 semanas → ciclo cerrado; rechazado → no suma; corrección → no duplica; cambio de semana a las 00:00 de Chile.

**Estado: ✅ HECHA (2026-12-07). Reglas publicadas (ver ids abajo). ✅ En producción desde el 2026-12-07; probado por el usuario.** D5 = **por tienda** (suman los reportes aprobados de todas las personas de la tienda). D9 = insignia en la app + **certificado PDF** por ciclo ("Descargar certificado" en Objetivo de la tienda, solo web; desde 2026-12-07): se dibuja en un canvas y se arma un PDF de una página en el celular (`src/lib/certificado.ts`), sin librerías ni servidor.
- Cálculo en `src/lib/objetivos.ts` (`calcularAvance`), puro y determinista: aprobados ordenados por `semana` del envío original y `creadoEn` (no depende del orden de aprobación); máximo N por semana; separación mínima opcional; "desde" opcional; cada N contados cierra un ciclo. No se guarda ningún contador: se recalcula igual en el celular y en el panel. Lo protegido en el servidor es que solo un supervisor aprueba.
- Configuración en `objetivos/actual` (`AdminObjetivosScreen`: requeridos, máximo por semana, días mínimos, desde, texto del reconocimiento). Sin documento valen 8 / 2 / 0 / todos / "Tienda al día". Por ahora una sola configuración para todas las tiendas.
- `TarjetaObjetivo` (X de 8, barra, %, esta semana X de 2, faltan, pendientes de aprobación, felicitación 7 días después de cerrar un ciclo) en el inicio de la tienda, en `MisObjetivosScreen` (reglas explicadas y ciclos completados) y en la ficha de tienda del panel. `AdminObjetivosScreen` lista el avance de cada tienda con personas con cuenta.
- Pruebas: `npm run probar:objetivos` (23 casos, incluye semana a medianoche de Chile y cambio de año) y reglas (137). Reglas publicadas: Firestore `9ecc4315-67f6-4e53-a86c-0676f2d4ba93`, Storage `28d6316f-fcc4-4ad5-8947-d21b68541f33` (las de E3 eran `6c039eac-…` / `f59b64b5-…`).
- No implementado de lo que decía el plan: capacitaciones obligatorias (llega con E6), tiendas/usuarios participantes y fechas de término por objetivo (hoy una configuración para todas).

### E5 — Incidencias (M)
- El externo crea (categoría, descripción, prioridad, fotos) sin límite. Se asigna al vendedor de la tienda. Tiene estados abierto → asignado → en revisión → en proceso → resuelto → cerrado, y comentarios en ambos sentidos.
- Panel con listado y filtros. Notificación dentro de la app en cada cambio.

**Estado: ✅ HECHA (2026-12-07). Reglas publicadas (Firestore `4ecbbfec-eee8-4c93-a971-5627229f79ca`, Storage `1a3d01f3-3fe3-4dac-97f5-84e7d854111b`; las de E4 eran `9ecc4315-…` / `28d6316f-…`). El usuario no alcanzó a probarla; Claude la probó en vivo como Alejandro (crear, comentar, leer; y 403 al resolverla, cambiar lo reportado o comentar como Brand On). ✅ En producción desde el 2026-12-07.** Decisiones del usuario: las atienden **los supervisores y el vendedor asignado** a la tienda; estados **Abierta / En gestión / Resuelta** (no los 6 de arriba); la tienda puede reabrir.
- Colección `incidencias` (código legible `AAMMDD-XXXX` en vez de correlativo: no necesita contador ni transacción, funciona sin señal) + subcolección `comentarios` (no se editan). El "asignado" no se guarda: es el vendedor asignado a la tienda en ese momento (las reglas lo leen de la tienda).
- Tienda: "Reportar un problema" (tipo, qué pasa, normal/urgente, hasta 3 fotos en `incidencias/<uid>/...`), lista con "Te respondieron", detalle con conversación y "No quedó resuelto: reabrir".
- Brand On: `IncidenciasScreen` ("Por atender" / "Resueltas"; urgentes primero; el vendedor ve las de sus tiendas, el supervisor todas), detalle con mensajes y "Tomarla" / "Marcar resuelta" / "Reabrir". Aviso en el Inicio ("N problemas de tiendas sin atender" = abiertas o con mensaje nuevo de la tienda), link en Administración y lista en la ficha de tienda.
- Reglas: 165 pruebas (28 nuevas). Nadie cambia lo reportado; la tienda no puede poner "en gestión" ni "resuelta"; un vendedor no asignado no la cambia.

### E6 — Biblioteca y capacitaciones (L) · necesita D7
- Editor en el panel: contenido (PDF, video, imagen, texto), segmentación, flujo de aprobación para contenido regulado y publicar/despublicar.
- Cuestionarios: selección única y múltiple, verdadero/falso, con imagen; mínimo de aprobación, máximo de intentos, retroalimentación, obligatoriedad y vigencia. Historial por usuario.
- Las capacitaciones obligatorias se conectan con los objetivos (E4).

**Estado: ✅ HECHA y en producción (2026-12-07). Reglas publicadas: Firestore `505fe7d4-08b4-42b0-81ef-05e00e598b33`, Storage `207fa4a1-3105-41c8-a797-56f8ff07b395` (las de E5 eran `4ecbbfec-…` / `1a3d01f3-…`). Falta que el usuario la pruebe con un segundo supervisor.** Decisiones (D7): crean los **supervisores desde el panel**; publica **otro supervisor** (no el último que lo editó); videos como **link** (YouTube/Drive, no se suben); cuestionarios **sí, corregidos en el celular** (alguien técnico podría ver las respuestas; aceptado mientras no haya premios).
- Colección `capacitaciones` (`Contenido`: tipo capacitación/manual/ficha/documento, texto, link de video, PDF o imágenes en `capacitaciones/<uid>/...`, cadenas, obligatoria, cuestionario opcional) e `intentosCuestionario` (no se editan; respuestas como `{marcadas}[]` porque Firestore no acepta listas dentro de listas).
- Estados borrador → en revisión → publicada → despublicada. `visiblePara` = `cadenas` solo si está publicada (vacío si no): es lo que filtra la consulta de la tienda y lo que exigen las reglas. Cambiar el contenido de una publicada la vuelve a revisión.
- Panel: `AdminBibliotecaScreen` (por estado, "por aprobar" primero; aviso en el Inicio del supervisor) y `AdminContenidoScreen` (editor con cuestionario de selección única, múltiple o verdadero/falso, % mínimo e intentos; Enviar a revisión / Aprobar y publicar / Devolver con comentario / Despublicar; resultados del cuestionario).
- Tienda: tarjetas "Capacitaciones" y "Manuales" (con "N obligatorias pendientes"), `ContenidoScreen` y `CuestionarioScreen` (resultado al instante con la explicación de cada pregunta; reintentar según el límite).
- Pruebas: reglas 193 (26 nuevas), cálculos 36 (13 nuevas de cuestionarios).
- Pendiente: que las obligatorias sean condición del objetivo (E4); vista del vendedor.

### E7 — Gestión de tiendas en el panel (M)
- Indicadores en tarjetas: tiendas activas, externos activos, reportes recibidos, aprobados, pendientes y rechazados, cumplimiento semanal por cadena y por vendedor, quiebres por SKU, incidencias abiertas y resueltas, capacitaciones completadas, última actividad por tienda.
- Filtros: cadena, región, comuna, tienda, vendedor, externo, marca, producto, fechas y estado.
- Mapa con OpenStreetMap (gratis, sin clave) con semáforo por tienda. Galería de fotos de exhibición.
- Evolución del stock declarado por tienda y comparación entre períodos.
- Exportar a Excel lo filtrado, sin datos personales innecesarios.
- Si el volumen crece, paginar.

**Estado: ✅ primera parte en producción (2026-12-07; no necesitó reglas nuevas).**
- `AdminGestionScreen` ("Gestión de tiendas", primer link de Administración). Participan las tiendas con al menos una persona de tienda activa. Filtros: cadena, período (7 / 30 / 90 días), vendedor asignado, con o sin tiendas `-prueba`.
- Indicadores: tiendas y personas, cumplimiento semanal (tiendas con reporte aprobado esta semana), reportes del período (aprobados / por revisar / rechazados), incidencias sin resolver (urgentes, resueltas del período), ciclos completados, productos en quiebre.
- Semáforo por tienda (verde ≤ 7 días desde el último reporte, amarillo 8–14, rojo más o nunca) con avance del objetivo e incidencias; quiebres por producto (del último reporte aprobado de cada tienda: quiebre y reponer de bodega); cumplimiento por cadena y por vendedor.
- **Exportar a Excel** (web): hojas Tiendas, Reportes (una fila por producto, con EAN), Quiebres por producto e Incidencias, según los filtros; sin correos ni teléfonos. `xlsx` pasó de devDependencies a dependencies. Probado con los datos reales (`calcularIndicadores` + `exportarTablero` desde un script).
- Cálculos en `src/lib/indicadores.ts` (puros), sobre lo ya cargado: últimos 500 reportes, incidencias abiertas y hasta 300 resueltas.
- **Segunda parte (2026-12-07):** `AdminGaleriaScreen` ("Fotos de exhibidores": fotos de reportes de tienda y de antes/después de visitas, filtros por origen, cadena, período y tienda; abre el reporte o la visita) y `EvolucionStock` en la ficha de tienda (unidades por sabor en los últimos 6 reportes aprobados, cambio entre los dos últimos, quiebres en rojo).
- **Mapa de tiendas (2026-12-07):** `AdminMapaScreen` (Administración → "Mapa de tiendas", y "Ver en el mapa" desde Gestión) con Leaflet + OpenStreetMap (gratis, sin clave; solo web). Vista "Visitas": todas las tiendas por la última visita o gestión (verde ≤ 7 días, amarillo 8–30, rojo más o ninguna entre las últimas 1000). Vista "Reportes de tienda": el semáforo del tablero. Filtros por cadena, Santiago/región y vendedor; huecas = ubicación por confirmar; al tocar una se ve su detalle y el link a la ficha.
- **Sigue pendiente:** ranking de participación, filtros por comuna/marca/producto.

### E8 — Servidor y notificaciones (M) · necesita D8
- Cloud Functions en `southamerica-west1`: correo (con un proveedor a definir), push web (en iPhone solo con la app agregada a pantalla de inicio), recordatorio semanal de reporte, "tienda sin actividad", corrección de cuestionarios en servidor.
- Aprovecha para cerrar el pendiente 10 de CLAUDE.md (reporte de visitas por correo).
- Evitar duplicados y permitir elegir la frecuencia.

### E9 — Sell-in desde Bsale (M) · necesita las credenciales de la API
- Una función lee periódicamente las ventas de Brand On por tienda y las guarda en una colección aparte. Se cruza con el stock declarado y los quiebres en la ficha de tienda e indicadores.
- Nunca ajusta inventario ni genera pedidos.

### E10 — IA en fotos (M) · cuando haya volumen
- Al enviar un reporte, una función revisa las fotos: ¿se ve el exhibidor?, ¿se ve vacío o desordenado? El resultado es una sugerencia para quien revisa, no una aprobación automática.
- Medir costo por foto antes de activarlo para todo.

### E11 — Condicionadas (fuera del código hasta tener autorización)
- **Sell-out:** solo si las cadenas comparten sus datos de venta. Se cargarían como E9.
- **Recompensas materiales** (gift cards, productos): solo con revisión legal y autorización de cada cadena (D10). Nunca vapes como premio ni objetivos ligados a ventas. Si se aprueba: catálogo de recompensas, estados (bloqueado → disponible → solicitado → aprobado → en preparación → entregado / rechazado / vencido) y trazabilidad de cada entrega.

---

## 4. Orden y dependencias

```
E0 → E1 → E2 → E3 → E4
              ├→ E5 (desde E1)
              ├→ E6 (desde E1; se conecta con E4)
              └→ E7 (cuando haya reportes reales)
E8 (desde E3, para correo) → E9, E10
```

El **MVP** para el piloto es E0 a E4. E5 y E6 pueden ir en paralelo después de E1 si alguno es urgente.

## 5. Datos de prueba
- Todo lo de prueba usa el sufijo `-prueba` (tiendas, y externos asignados a ellas) y se excluye de listados e indicadores, como ya se hace en `AdminVisitasScreen`.
- Nunca se crean datos ficticios en tiendas reales.

## 6. Pruebas en cada etapa
- **Regresión de vendedores** (en dev, con cuenta de vendedor y de supervisor): iniciar día, ruta, iniciar visita (bloqueo por distancia), foto antes, jefe, productos en tienda, pedido, checklist, foto después, finalizar, gestión rápida, región, cierre de día, y el panel completo.
- **Seguridad:** script con una cuenta externa de prueba que intenta leer y escribir lo prohibido de la matriz §2.6; todo debe fallar.
- **Cálculos:** pruebas automáticas de objetivos (E4) y de fechas de semana en hora de Chile.

## 7. Riesgos
- **E0 puede bloquearle la app a los vendedores** si una regla queda mal. Mitigación: probar en dev con sus cuentas antes de subir, desplegar fuera de horario de ruta y tener la reversión lista.
- **Facturación de Google Cloud:** si vuelve a fallar, se caen Storage y, desde E8, las funciones.
- **Correos de los jefes de tienda:** si muchos no tienen, D3 cambia el diseño de E1.
- **Contenido regulado:** capacitaciones sobre características de los productos necesitan revisión antes de publicarse (D7).
