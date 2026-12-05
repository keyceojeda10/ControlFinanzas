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

### 4. Herramientas de consulta

Regla: cada cifra sale de la función que usa la pantalla. El constructor
localiza esa función (graft) y, si no existe una reutilizable, la herramienta
queda fuera de esta tanda y se anota.

Dueño:
- `buscar_cliente({ buscar })` — sustituye a `lookup_client` (mismo nombre si
  conviene para no romper el prompt): por préstamo activo, saldo, cuota,
  frecuencia, días de mora (`calcularDiasMora`), último pago, ruta. Hasta 5.
- `cobros_del_dia({ fecha?: 'hoy'|'ayer'|'YYYY-MM-DD', rutaId? })` — a quién le
  tocaba, quién pagó, quién no, y cuánto. Mismo cálculo que «Lo que toca hoy»
  (`lo_de_hoy_una_sola_cuenta`, `esperadoDelDia`/`stats-dia.js`).
- `clientes_en_mora({ rutaId?, minDias? })` — misma lista y días que la pantalla
  de mora.
- `resumen_de_ruta({ rutaId })` — cartera, cobrado hoy, en mora, cobrador.
- `caja_del_dia({ fecha?, cobradorId? })` — lo cobrado, prestado, gastos y lo que
  se entrega, IDÉNTICO a la caja del cobrador (la referencia). Si no hay función
  compartida con `app/(dashboard)/caja/page.jsx`, queda fuera.
- `listar_rutas()` — id, nombre, cobrador (para que el modelo resuelva «la ruta 2»).

Cobrador: `buscar_cliente` y `cobros_del_dia` limitados a sus `rutaIds`
(el mismo filtro que ya usa `buildContextoCobrador`).

Todas: `organizationId` de la sesión siempre en el `where`; resultados
recortados (máx. 30 filas, texto compacto) para no inflar tokens.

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
- Foto de cartulina: fuera de esta tanda (el lector ya existe en
  `/api/herramientas/leer-cartulina`; meterlo en Lucas es otra tarea).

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

## Riesgos y preguntas abiertas

- **Probar la conversación de verdad.** El espejo no tiene `DEEPSEEK_API_KEY` y
  la de producción no se trae. Sin clave solo se prueban prompt, bucle y
  ejecutor con un modelo falso (respuestas guionadas). Para verla hablar hace
  falta una clave de prueba aparte — **la decide Carlos**.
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
