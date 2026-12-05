# Lucas, el empleado de confianza — diseño

Fecha: 4 dic 2026 · Rama: `unir-rutas` · Aprobación del enfoque: Carlos, «dale» (4 dic).

## Para qué

Carlos: que Lucas sea «un super agente, un super empleado para los usuarios de
la aplicación», y que sea quien pase el cuaderno de los nuevos a la app
(dirección del 4 dic: «capital primero, luego Lucas»).

Hoy Lucas es un chat que casi nadie usa (su memoria no se escribe desde agosto,
cero eventos medibles) y que el 81 % de los negocios no puede abrir (Inicial y
Básico, donde cae todo registro nuevo).

Éxito = un prestamista le pide a Lucas trabajo de verdad —«¿quién no me pagó
ayer?», «pásame estos cinco clientes del cuaderno»— y Lucas lo hace bien, con
las mismas cifras que la pantalla, y lo medimos.

## Metas

1. **Lucas sabe**: responde preguntas leyendo la base de datos con herramientas
   de consulta, no solo con la foto del Inicio que va en el prompt.
2. **Lucas encadena**: puede consultar varias veces antes de contestar y
   proponer varias acciones juntas en una sola tarjeta con un solo «Confirmar».
3. **Lucas pasa el cuaderno**: el dueño dicta o escribe préstamos que ya venía
   cobrando y Lucas los mete como cartera pasada (préstamo migrado con su abono
   previo), sin mover la caja del día.
4. **Memoria más larga**: 20 mensajes de historial, no 6.
5. **Tope de verdad**: un cupo POR DÍA (Bogotá/país) y POR NEGOCIO, contado en
   la base de datos, no por hora ni por instancia de PM2.
6. **Medición**: cada mensaje y cada acción de Lucas queda en `Evento`, con los
   tokens gastados.
7. **Acceso** (decisión de Carlos): en la prueba de 14 días todos tienen Lucas
   con cupo de Crecimiento (20/día); después, Inicial y Básico 5/día;
   Crecimiento 20, Profesional 60 y Empresarial 200 siguen igual.

## No-metas (esta tanda)

- Lucas proactivo (avisos que él inicia), redactar y enviar cobros por WhatsApp.
- Abrir más herramientas al cobrador que las de consulta de su propia ruta.
- Cambiar de modelo (sigue `deepseek-v4-pro`, Claude de respaldo).
- Tocar la pill. Lucas ya está en el FAB («Pregúntale a Lucas») y en el Sidebar.

## Anti-metas (si pasa esto, fracasó aunque funcione)

- **Una cifra de Lucas distinta a la de la pantalla.** Cada número que lee sale
  de la MISMA función que usa la pantalla correspondiente. Si no hay función
  reutilizable, esa consulta no se hace en esta tanda: no se recalcula a mano.
- **Lucas dice «listo» y nada se guardó.** Se mantiene la regla actual: el texto
  libre no confirma acciones; las escrituras solo pasan por la tarjeta.
- **Una cadena a medias que nadie ve.** Si el paso 2 de 3 falla, la tarjeta dice
  cuáles quedaron hechos y cuáles no, y reintentar no repite los hechos.
- **El cuaderno mueve la caja de hoy.** Un préstamo pasado por Lucas es migrado
  (`esAsientoDeMigracion`), fuera de lo cobrado y lo prestado del día.
- **Saltarse los permisos.** Cada paso pasa por la ruta API de siempre con la
  cookie del usuario: si la pantalla no le deja, Lucas tampoco.

## Cómo funciona hoy (lo que se toca)

- `app/api/asistente/route.js` (686 líneas): arma prompt + historial
  `slice(-6)`, llama a DeepSeek en streaming, usa SOLO `toolCalls[0]`. Si es
  `lookup_client` hace una segunda vuelta; cualquier otra herramienta sale como
  `action_proposal` (una tarjeta).
- `app/api/asistente/accion/route.js`: ejecuta UNA herramienta llamando por
  `fetch` a la ruta API real con la cookie (`/api/clientes`, `/api/prestamos`…).
  `create_loan` recorta `fechaInicio` a −30 días.
- `lib/asistente-tools.js`: 10 herramientas; cobrador = lookup, pago, gasto.
- `lib/rate-limit.js` `getAsistenteLimiter`: `aiMensajesDia` pero ventana de 1 h
  en memoria. `app/api/asistente/uso` lee ese mismo contador.
- `lib/planes.js` `planTieneIA(plan)`: growth/standard/professional. Lo usan la
  ruta, `/uso` y el bot de ventas (`lib/bot-v2/kb.js`).
- UI: `components/asistente/AsistenteChat.jsx` (maneja `action_proposal`,
  `plan_upgrade_required`, `rate_limit`), `AccionCard.jsx`, `pantallas/Lucas.jsx`.
- Préstamo pasado: `POST /api/prestamos` con `fechaInicio` pasada y `yaAbonado`
  escribe el abono previo con `NOTA_ABONO_PREVIO_MANUAL`
  (`lib/dinero/abono-previo.js`), que es lo que lo marca como migrado.
- Prueba: `enPrueba(org)` en `lib/adicionales.js` (`planDemoHasta > ahora`).

## Enfoques considerados

1. **A+B en una tanda (elegido por Carlos).** Primero el motor (consultas,
   cadena, memoria, cupo, medición); encima, pasar el cuaderno. B necesita la
   cadena de A (crear cliente → préstamo → abono).
2. **Solo B primero.** Más rápido para los nuevos, pero sin cadena cada cliente
   del cuaderno eran 2–3 confirmaciones y sin consultas no puede revisar si el
   cliente ya existe. Descartado.
3. **Reescribir Lucas sobre otro agente/SDK.** Tira 3.300 líneas que ya cuidan
   voz, emojis, respaldo con Claude y confirmaciones. Descartado.

## Diseño

### 1. El bucle (ruta `/api/asistente`)

- Hasta **5 vueltas** por mensaje. En cada vuelta el modelo puede pedir varias
  herramientas (`tool_calls` completas, no solo la primera).
- **Herramientas de consulta**: se ejecutan en el servidor en el acto, el
  resultado vuelve al modelo como mensaje `tool`, y sigue el bucle. Se emite un
  `status` legible («Buscando a María…», «Mirando los cobros de ayer…»).
- **Herramientas de escritura**: NO se ejecutan. Se juntan todas las de la
  vuelta en un **plan** y se emite un solo evento `action_plan` con
  `pasos: [{ tool, input, displayData }]`. Ahí termina el turno.
- Se conservan los respaldos actuales (reintento con `tool_choice:'none'`,
  Claude) y la regla «suena a confirmación ⇒ pide confirmar en la tarjeta».
- `action_proposal` (una sola acción) sigue existiendo para no romper el
  cliente: un plan de un paso puede emitirse así, o la UI trata `action_plan`
  de un paso igual que hoy. Decisión del constructor.
- Historial: `history.slice(-20)`. `max_tokens` dueño 1500, cobrador 800.

### 2. Referencias entre pasos

Un paso puede usar lo que crea uno anterior: `"clienteId": "@paso1"` (1-based).
El ejecutor resuelve `@pasoN` con el `id` que devolvió ese paso. Una referencia
a un paso inexistente, posterior, o que no devuelve `id` invalida el plan antes
de ejecutar nada. El prompt lo enseña con el ejemplo «crea a Juan y préstale».

### 3. Ejecutar un plan (ruta `/api/asistente/accion`)

- Acepta lo de hoy `{ tool, input }` y además `{ pasos: [...], hechos?: {N: id} }`.
- Ejecuta en orden, cada paso por el mismo `switch` de hoy (misma ruta API con la
  cookie, mismos permisos de cobrador). Se detiene en el primer fallo.
- Responde `{ resultados: [{ paso, ok, id?, message?, error? }] }`.
- **Reintento sin duplicar**: la tarjeta guarda los `id` de los pasos hechos y
  los manda en `hechos`; el ejecutor los salta y los usa para resolver `@pasoN`.
- No es atómico (cada paso es su propia transacción en su ruta). Es a propósito:
  reusar las rutas es lo que garantiza el dinero y los permisos. La honestidad
  la da la tarjeta (anti-meta 3).
- El límite `accionLimiter` cuenta una vez por plan, no por paso; un plan tiene
  como máximo **10 pasos**.

### 4. Un catálogo, y cada herramienta es una ruta API de la app

Carlos, 4 dic (al dar la llave de prueba): «que sea un super trabajador y sirva
para literalmente todo lo que se quiera hacer en el sistema».

Por eso Lucas no recalcula nada ni escribe por su cuenta: **cada herramienta es
una llamada a la ruta API que ya usa la pantalla**, con la cookie del usuario
(como ya hace `accion/route.js`). Consecuencias:
- La cifra de una consulta es IDÉNTICA a la de la pantalla, por construcción.
- Permisos, plan (p. ej. `reportesNivel`), rutas del cobrador y reglas del
  dinero las pone la ruta, no Lucas.
- Herramienta nueva = una entrada en el catálogo, no lógica nueva.

`lib/lucas/catalogo.js`: cada entrada `{ nombre, tipo: 'consulta'|'accion',
descripcion, parametros (JSON Schema), roles: ['owner','cobrador'],
llamada(input) → { method, path, body? }, resumir(json) → texto compacto,
tarjeta?(input) → displayData }`. `resumir` recorta (máx. 30 filas) y nombra
las cifras con las palabras de la pantalla. De ahí salen `TOOLS_OWNER`,
`TOOLS_COBRADOR` y el `switch` del ejecutor.

**Consultas de esta tanda** (GET): buscar clientes (`/api/buscar` o
`/api/clientes`), ficha de cliente (`/api/clientes/[id]`), préstamo
(`/api/prestamos/[id]`, `cuota-que-toca`, `liquidacion`), cobros de hoy
(`/api/cobros-hoy`), mora (`/api/mora`), caja (`/api/caja`,
`/api/caja/cobrador/[id]`), rutas (`/api/rutas`, `/api/rutas/[id]`), resumen del
Inicio (`/api/dashboard/resumen`), capital (`/api/capital/resumen`), gastos
(`/api/gastos`), reportes (`/api/reportes/dia`, `cobros-mes`, `ingresos`),
clavos (`/api/clavos`), calendario (`/api/calendario`), cobradores
(`/api/cobradores`). El constructor confirma los parámetros que acepta cada una.

**Acciones de esta tanda** (las 10 de hoy, más): editar cliente, asignar/quitar
clientes de ruta, trasladar préstamo de ruta, renovar préstamo, editar y anular
un pago (la ruta ya limita el reverso al día abierto), editar y borrar gasto,
pasar plata entre cuentas (`caja/cuentas/traslado`), crear cuenta de pago,
aprobar/rechazar préstamo pendiente, marcar festivo, pasar préstamo del
cuaderno (punto 5). El cuerpo de cada una es EL MISMO que manda su pantalla:
el constructor lo copia del componente que la llama.

**Fuera, a propósito** (Lucas dice en qué pantalla se hace): borrar cliente,
préstamo, ruta o cobrador; todo lo de la suscripción y pagos del plan; crear
cobradores y claves; socios y reparto; borrar movimientos de capital; reabrir
cajas; configuración del negocio. Son irreversibles, de plata del plan o de
seguridad.

**Lo que no sabe hacer, se anota**: cuando Lucas no tiene herramienta para lo
que le piden, lo dice con la pantalla donde se hace y escribe un `Evento`
`lucas_no_puede` con el pedido. Esa lista ordena la siguiente tanda: se amplía
por lo que la gente pide de verdad, no por lo que suponemos.

Cobrador: las consultas de su ruta (la ruta API ya filtra por `rutaIds`) y las
acciones de hoy (pago, gasto).

### 5. Pasar el cuaderno

- Herramienta de escritura `pasar_prestamo_del_cuaderno` con
  `{ clienteId | "@pasoN", montoPrestado, tasaInteres, frecuencia, diasPlazo?,
  fechaInicio, yaAbonado }`. Llama a `POST /api/prestamos` con `fechaInicio`
  pasada y `yaAbonado`, sin el recorte de −30 días (el cuaderno puede tener
  préstamos de meses). Límite: no en el futuro, no antes de 2 años.
- Se crea el cliente con `create_client` en el mismo plan si no existe (el
  modelo primero hace `buscar_cliente` para no duplicar).
- El prompt enseña a pedir lo que falta (monto, tasa, frecuencia, desde cuándo,
  cuánto le ha pagado) y a no inventar: sin fecha de inicio, pregunta.
- Tras ejecutar un plan con algún préstamo del cuaderno, la UI hace lo mismo que
  tras una carga: GET `/api/capital/plata-de-hoy?desde=<inicio de la carga>` y,
  si `falta`, enseña `PreguntaPlataDeHoy` (plan 2026-12-04-capital-correcto).
- `create_loan` (préstamo nuevo de hoy) sigue igual y sigue pasando por la hoja
  «¿cuánta plata tenías?» si aplica — ver el riesgo abierto abajo.
- Foto, Excel y PDF: ver punto 9.

### 6. Cupo diario y acceso

- `lib/planes.js`: `aiMensajesDia` de `starter` y `basic` pasa a 5.
  `planTieneIA(plan)` → `aiMensajesDia > 0`. Nueva
  `cupoLucas(org, plan)` = 20 si `enPrueba(org)` y el plan da menos de 20; si
  no, `aiMensajesDia` del plan. Única función que decide el cupo.
- Conteo: filas de `Evento` con `evento = 'lucas_mensaje'`, `organizationId`,
  `createdAt` desde la medianoche del país (`getUtcOffset`). Sin columna nueva;
  el índice `(organizationId, createdAt)` ya existe. Se cuenta antes de llamar
  al modelo y se escribe la fila al aceptar el mensaje.
- `/api/asistente/uso` lee del mismo conteo. `getAsistenteLimiter` se queda solo
  como freno anti-ráfaga (p. ej. 10/min), no como cupo.
- Mensaje al agotarse: «Ya usaste tus N mensajes de hoy. Mañana tienes N más.»
  + en Inicial/Básico, «En Crecimiento son 20 al día» con enlace a `/configuracion/plan`.
- `plan_upgrade_required` desaparece para el dueño (todos los planes tienen cupo).
- El bot de ventas lee `planTieneIA`: pasará a decir que todos los planes tienen
  Lucas. Revisar el texto de `lib/bot-v2/kb.js` para que diga el cupo por plan.
- La pantalla de planes (`configuracion/plan`) ya pinta «Lucas IA (N/día)» desde
  `aiMensajesDia`: sale sola para Inicial y Básico.

### 7. Medición

- `Evento` `lucas_mensaje`: `metadata` JSON `{ rol, vueltas, herramientas:[…],
  tokensEntrada, tokensSalida, modelo, plan, enPrueba }` (tokens del `usage` del
  stream de DeepSeek; si no viene, `null`).
- `Evento` `lucas_accion`: `{ pasos:[tool…], ok, fallóEn? , cuaderno: n }`.
- Script de solo lectura (`.auditoria/`) que da, por día: negocios que usan
  Lucas, mensajes, acciones confirmadas, préstamos del cuaderno, costo estimado.

### 9. Subir la cartera con Lucas: foto, Excel o a mano

Carlos, 4 dic: «tiene que servir para la migración de las cuentas, tanto por
foto como Excel, como manual… Lucas es el que va a ser el asistente para poder
subir la cartera de los clientes, entonces eso también es primordial».

Las tres vías ya existen en el servidor; Lucas las une en una conversación:
- **Adjuntar** en el chat (clip + cámara): fotos de cartulinas o del cuaderno,
  Excel/CSV, PDF. `POST /api/asistente/archivo` (dueño) →
  `leerArchivo(buffer, { nombre })` de `lib/carga-asesor/lector.js` (el mismo
  lector de la carga con asesor: Gemini para fotos, mapeo de `/carga-masiva`
  para Excel, Crossbox para PDF) → `validarCartera` de `lib/importar-cartera.js`.
  Varias fotos = varios archivos, se juntan las filas.
- **Revisar**: el chat pinta una tarjeta «Leí N clientes · $X en la calle · M
  para revisar». «Revisar» abre en hoja (móvil) / panel (PC) el revisor que ya
  usa `/carga-masiva` (`components/carga-masiva/PasoRevisar.jsx`), con sus
  dudas (`dudasDe`) marcadas. No se reescribe un revisor nuevo.
- **Hablar sobre la carga**: el resumen de lo leído (sin cédulas ni teléfonos
  completos) entra al contexto de Lucas, que responde «¿a quién no le leíste
  la tasa?» y señala las filas con dudas.
- **Subir**: «Subir N clientes» → `POST /api/carga-masiva/importar` (ruta,
  domingos, como esa pantalla) → al terminar, la pregunta de la plata con
  `desde` (igual que tras una carga).
- **A mano / dictado**: `pasar_prestamo_del_cuaderno` (punto 5), uno o varios
  por mensaje; más de 5 en un mensaje → Lucas los arma como filas y usa la misma
  tarjeta de revisar/subir en vez de un plan de muchos pasos.
- Límites del importador (500 filas, solo dueño) se respetan tal cual.
- Fotos de clientes reales: van al mismo proveedor que ya las lee hoy
  (Gemini); ningún proveedor nuevo.

### 10. La pantalla de Lucas

Carlos: «que se vea bonito, entendible, moderno y muy intuitivo… nada de
preguntas genéricas, nada de preguntas inservibles, todo… orientado al flujo
real de la aplicación».
- Revisar `components/pantallas/Lucas.jsx` y `AsistenteChat.jsx` a 412 px y en
  escritorio antes de cambiar nada (capturas «antes»), con DESIGN.md.
- **Sugerencias desde el estado real**, nunca una lista fija: sin clientes →
  «Sube tu cartera» (foto, Excel, dictar); con cobros pendientes hoy → «¿Quién
  me falta por cobrar? (N)»; con mora → «Los N en mora»; caja con cobros sin
  entregar → «¿Cuánto me entrega X hoy?»; préstamos por vencer → «Los que
  terminan esta semana». Cada una solo si su número es > 0 y solo si hay
  herramienta para ella. Máx. 4.
- **Las preguntas de Lucas también**: pide solo el dato que falta para el paso
  siguiente, con opciones concretas cuando las hay (las rutas por nombre, los
  dos «Juan» con su cédula), nunca «¿en qué más te ayudo?».
- PC: el chat no ocupa todo el ancho; la tarjeta de revisar abre a la derecha.
  Móvil: hojas inferiores. Adjuntar visible junto al campo de texto.

### 8. El examen de Lucas

«Pruebas exhaustivas» (Carlos). `.auditoria/lucas-examen.mjs` contra el espejo
con la llave de PRUEBA: una batería de pedidos en español de prestamista
(consultas, cadenas, cuaderno, archivos de cartera, correcciones, ambigüedades, cosas que no puede
hacer, mensajes de voz mal escritos), como dueño y como cobrador. Para cada uno
comprueba: herramientas llamadas, que no ejecuta escrituras sin tarjeta, y
que cada cifra que dice coincide con la de la ruta API (al peso). Guarda tokens
por caso. Meta para desplegar: 95 % de aciertos y ningún fallo de plata. Se
corre después de cada cambio de prompt o catálogo.

## Riesgos y preguntas abiertas

- **Llave de prueba** (resuelto, 4 dic): Carlos dio una llave de DeepSeek solo
  para pruebas, en `.auditoria/.env.lucas` (ignorado, 600) y cargada por
  `arrancar-espejo.sh`. Saldo inicial USD 4,04: el examen mide el gasto.
- **Costo.** Con 5 vueltas y más historial, un mensaje gasta más que hoy. Se mide
  con los tokens del punto 7 antes de abrir a Inicial/Básico; si se dispara, se
  baja a 3 vueltas.
- **Préstamo nuevo desde Lucas y la hoja del capital.** `create_loan` por Lucas
  no pasa por la hoja «¿cuánta plata tenías?» (es UI del formulario). El GET de
  plata-de-hoy sigue preguntando en el Inicio si queda en negativo. Se deja así.
- **El modelo inventa ids.** Las herramientas de escritura validan que
  `clienteId`/`prestamoId`/`rutaId` sean de la organización (ya lo hacen las
  rutas API) y la tarjeta enseña nombres, no ids.

## Lo que queda al constructor

- Orden y partición en tareas; nombres finales de herramientas.
- Si la UI muestra el plan como una tarjeta con lista de pasos o como tarjetas
  apiladas con un botón común (debe cumplir DESIGN.md, sin emojis, móvil 412 px
  y escritorio).
- Copia exacta de los `status` («Buscando…»).
- Pruebas: bucle con modelo falso (consulta → consulta → plan), `@pasoN`,
  reintento sin duplicar, cupo por día con cambio de medianoche del país,
  `cupoLucas` en prueba/fuera, cifras de consulta = cifras de pantalla en el
  espejo (desglosar un caso al peso).
