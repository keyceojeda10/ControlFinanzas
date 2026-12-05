# Lucas, el empleado de confianza — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lucas sube la cartera (foto, Excel, PDF o a mano), consulta y actúa sobre todo el sistema a través de las rutas API de la app, encadena pasos con una sola confirmación, pasa el cuaderno, tiene un cupo diario real por negocio y queda medido y examinado.

**Architecture:** Un catálogo (`lib/lucas/catalogo.js`) donde cada herramienta es una llamada a una ruta API existente con la cookie del usuario. Un bucle con el modelo inyectado (`lib/lucas/bucle.js`) ejecuta consultas en el acto y junta escrituras en un plan; un ejecutor (`lib/lucas/ejecutar.js`) corre el plan paso a paso con referencias `@pasoN` y reintento sin duplicar. El cupo sale de filas de `Evento`. Un examen (`.auditoria/lucas-examen.mjs`) mide aciertos, cifras y tokens contra el espejo con la llave de prueba.

**Tech Stack:** Next.js 15 (JS/JSX, sin TypeScript), Prisma 7.8, MariaDB, NextAuth v4, Vitest, SDK `openai` hacia DeepSeek (`deepseek-v4-pro`), Playwright para capturas.

**Spec:** `docs/superpowers/specs/2026-12-04-lucas-super-empleado-design.md` (lo que hace) y `docs/superpowers/specs/2026-12-05-lucas-identidad-design.md` (cómo se ve y dónde vive; manda en lo visual).

**Orden de ejecución:** 1–7 hechas · 8 · 9 · 13 · 14 · 15 · 10 · 12 · 11.

## Global Constraints

- Cada herramienta de Lucas llama a una ruta API existente con la cookie del usuario; Lucas no recalcula cifras ni escribe en Prisma directamente.
- Fuera del catálogo, a propósito: borrar cliente/préstamo/ruta/cobrador; suscripción y pagos del plan (`/api/pagos/*` salvo `pagos/[id]`); crear cobradores y claves; socios y reparto; borrar movimientos de capital; reabrir cajas; configuración del negocio.
- El texto libre nunca confirma acciones; toda escritura pasa por la tarjeta.
- Bucle: máx. **5 vueltas** por mensaje. Plan: máx. **10 pasos**. Historial: `slice(-20)`. `max_tokens`: dueño **1500**, cobrador **800**. Resúmenes de consulta: máx. **30 filas**.
- Cupo: `starter` y `basic` **5**/día; `growth` 20; `standard` 60; `professional` 200; en prueba (`enPrueba(org)`) mínimo **20**. Día = medianoche del país del negocio.
- Cuaderno: `fechaInicio` no en el futuro y no antes de hoy − **730** días.
- Copia de cupo agotado: «Ya usaste tus N mensajes de hoy. Mañana tienes N más.» y, en Inicial/Básico, «En Crecimiento son 20 al día».
- Eventos: `lucas_mensaje`, `lucas_accion`, `lucas_no_puede`.
- Examen: meta **95 %** de aciertos y **0** fallos de plata antes de desplegar.
- Repo: sin emojis en la UI (SVG heroicons), DESIGN.md manda, no tocar la pill, subir `CACHE_NAME` en `public/sw.js`, probar a 412 px y escritorio, producción solo lectura, llave de prueba solo en el espejo (`.auditoria/.env.lucas`), nunca la de producción.
- Pruebas ancladas en código, no en comentarios (los comentarios citan a clientes).
- Commits con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; nunca commitear `.gitignore`, `.vscode/settings.json`, `tsconfig.json`.

## Review Focus

1. **El modelo pide en una misma vuelta una consulta y una escritura**: la escritura va al plan y el turno termina; la consulta no se pierde en silencio (se ejecuta y su resultado se enseña en la tarjeta como contexto o se ignora explícitamente) — test en Task 4.
2. **Reintento de un plan que falló en el paso 2**: los pasos hechos no se repiten (no hay cliente duplicado) y `@paso1` sigue resolviendo al id ya creado — test en Task 3.
3. **Cupo al cruzar la medianoche del país** (23:59 vs 00:01 en Bogotá con servidor en UTC): el mensaje de las 00:01 cuenta en el día nuevo — test en Task 2.
4. **Un cobrador pide algo de otra ruta o una herramienta de dueño**: el catálogo no la ofrece y el ejecutor la rechaza con 403 aunque el modelo la invente — test en Task 3.
5. **Préstamo del cuaderno con fecha de hace 6 meses y abono previo**: queda migrado (`esAsientoDeMigracion`), no cambia lo cobrado ni lo prestado de hoy en NINGUNA de las dos cajas — verificación en el espejo en Task 7.
6. **El flotante tapa la última fila o el +** en un teléfono de 360 px: nada importante queda debajo — verificación con `elementFromPoint` en Task 14.
7. **El regalo cruza la medianoche del 31 en Bogotá** con el servidor en UTC: el 1 de enero a las 00:01 el cupo ya es el del plan — test en Task 15.

---

### Task 1: Examen de Lucas — línea base

**Files:**
- Create: `.auditoria/lucas-examen.mjs`, `.auditoria/lucas-casos.mjs`
- Modify: `.auditoria/arrancar-espejo.sh` (ya hecho: carga `DEEPSEEK_API_KEY` de `.auditoria/.env.lucas`)

**Interfaces:**
- Produces: `node .auditoria/lucas-examen.mjs [--solo id,id] [--sal DIR]` → imprime por caso `ok|FALLA`, motivo, herramientas, tokens; al final `aciertos X/Y (Z %) · fallos de plata N · tokens entrada/salida · USD estimado`; escribe `DIR/examen.json`.
- Produces: caso `{ id, rol: 'owner'|'cobrador', historial?: [...], pide: string, espera: { herramientas?: string[], plan?: string[], sinEscritura?: true, cifras?: [{ ruta: string, campo: (json)=>number }], dice?: RegExp, noDice?: RegExp }, plata?: true }`.

Solo espejo (puerto 3016, túnel 3341). Sesión forjada con `encode` de `next-auth/jwt` y el secreto del espejo (patrón de `.auditoria/_abierto-espejo.mjs`), contra un negocio del espejo con cartera real (elegir uno con ≥ 1 ruta, cobros hoy y mora) y uno de sus cobradores. Lee el SSE de `/api/asistente`, junta `status`, `token`, `action_proposal`/`action_plan`. Una cifra cuenta como dicha si el texto contiene ese monto formateado (`$1.234.567`) o con otro formato de miles. NO confirma tarjetas: el examen no escribe en la base (las escrituras se prueban en Task 3 y 7).

Batería mínima: **60 casos**, al menos: 15 consultas (no pagó ayer, cuánto debe X, cómo va la ruta, caja de hoy, mora > 30 días, cuánto gané este mes, próximos a vencer, gastos de la semana, clavos, cuánto hay en Nequi), 10 cadenas (crea + presta, presta + abono, mueve 3 clientes a ruta), 8 archivos de cartera (las preguntas sobre lo leído se completan en Task 9), 8 cuaderno (con y sin fecha, con abono, varios en un mensaje, datos que faltan → pregunta), 6 «no puede» (borrar cliente, cambiar el plan, crear cobrador → nombra la pantalla), 6 cobrador (su ruta sí, otra ruta no, pago, gasto), 5 ambiguos (dos Juan, monto sin moneda, «mañana»), 5 escritos de voz/mal escritos, 5 que no deben confirmar sin tarjeta. Marcar `plata: true` en los que comparan cifras.

- [ ] **Step 1:** Arrancar el espejo con `bash .auditoria/arrancar-espejo.sh`. Expected: `lucas: llave de PRUEBA cargada` y `espejo en pie`.
- [ ] **Step 2:** Escribir `lucas-casos.mjs` y `lucas-examen.mjs`.
- [ ] **Step 3:** Correr el examen contra el Lucas de hoy. Expected: corre los 60 sin romperse; el puntaje es bajo (línea base). Anotar en el ledger aciertos, fallos de plata, tokens y USD por mensaje.
- [ ] **Step 4:** Commit del script NO (`.auditoria/` está ignorado). Ledger: `Task 1: línea base X/60, tokens medios E/S, USD/mensaje`.

### Task 2: Cupo diario por negocio

**Files:**
- Create: `lib/lucas/cupo.js`
- Modify: `lib/planes.js` (`aiMensajesDia` starter/basic → 5; `planTieneIA`), `app/api/asistente/route.js:371-385`, `app/api/asistente/uso/route.js`, `lib/rate-limit.js` (`getAsistenteLimiter` → anti-ráfaga 10/min), `components/asistente/AsistenteChat.jsx:163-175`, `lib/bot-v2/kb.js` (texto del cupo por plan)
- Test: `lib/__tests__/lucas-cupo.test.js`

**Interfaces:**
- Produces: `cupoLucas({ plan: string, enPrueba: boolean }) → number`
- Produces: `inicioDelDia(country: string, ahora?: Date) → Date` (medianoche del país, en UTC, con `getUtcOffset`)
- Produces: `usadosHoy(db, organizationId: string, country: string, ahora?: Date) → Promise<number>` (cuenta `Evento` `lucas_mensaje` desde `inicioDelDia`)
- Produces: `anotarMensaje(db, { organizationId, userId, metadata: object }) → Promise<{ id }>` (crea `Evento` `lucas_mensaje`; Task 8 completa `metadata`)

- [ ] **Step 1: Pruebas que fallan**

```js
import { cupoLucas, inicioDelDia } from '@/lib/lucas/cupo'
import { planTieneIA, PLANES_CONFIG } from '@/lib/planes'
it('Inicial y Básico: 5 al día', () => { expect(cupoLucas({ plan: 'starter', enPrueba: false })).toBe(5); expect(cupoLucas({ plan: 'basic', enPrueba: false })).toBe(5) })
it('en la prueba nadie baja de 20', () => { expect(cupoLucas({ plan: 'starter', enPrueba: true })).toBe(20); expect(cupoLucas({ plan: 'professional', enPrueba: true })).toBe(200) })
it('Crecimiento, Profesional, Empresarial igual', () => { expect([20, 60, 200]).toEqual(['growth','standard','professional'].map((plan) => cupoLucas({ plan, enPrueba: false }))) })
it('todos los planes de registro tienen Lucas', () => { for (const p of ['starter','basic','growth','standard','professional']) expect(planTieneIA(p)).toBe(true) })
it('el día es el de Bogotá: 00:01 del 5 dic en Bogotá es otro día que 23:59 del 4', () => {
  expect(inicioDelDia('co', new Date('2026-12-05T05:01:00Z')).toISOString()).toBe('2026-12-05T05:00:00.000Z')
  expect(inicioDelDia('co', new Date('2026-12-05T04:59:00Z')).toISOString()).toBe('2026-12-04T05:00:00.000Z')
})
it('la ruta cuenta con usadosHoy y ya no responde plan_upgrade_required al dueño', () => {
  const r = leer('app/api/asistente/route.js')
  expect(r).toMatch(/usadosHoy\(prisma, orgId/); expect(r).not.toMatch(/error: 'plan_upgrade_required'/)
})
```

- [ ] **Step 2:** `npx vitest run lib/__tests__/lucas-cupo.test.js` → FAIL (módulo inexistente).
- [ ] **Step 3:** Implementar `lib/lucas/cupo.js`; cambiar `planes.js`; en la ruta: org con `planDemoHasta` → `enPrueba`, `cupo = cupoLucas(...)`, `usados = await usadosHoy(...)`; si `usados >= cupo` → 429 `{ error: 'cupo_dia', cupo, plan }`; si no, `anotarMensaje` antes de llamar al modelo. `/uso` devuelve `limite: cupo, usado: usados`. UI: `cupo_dia` pinta la copia de Global Constraints (con enlace a `/configuracion/plan` en Inicial/Básico). `kb.js`: el bot dice el cupo por plan desde `PLANES_CONFIG`.
- [ ] **Step 4:** Suite de Lucas + `lib/__tests__/*bot*` → PASS. Revisar pruebas viejas que anclan `plan_upgrade_required` o `planTieneIA` y actualizarlas (ledger: Ruling por cada una).
- [ ] **Step 5:** Commit `lucas: cupo diario por negocio, Lucas en todos los planes`.

### Task 3: Catálogo y ejecutor de planes

**Files:**
- Create: `lib/lucas/catalogo.js`, `lib/lucas/llamar.js`, `lib/lucas/ejecutar.js`, `lib/lucas/acciones-legadas.js`
- Modify: `app/api/asistente/accion/route.js` (el `switch` se muda a `acciones-legadas.js`; la ruta acepta `{ tool, input }` o `{ pasos, hechos }`), `lib/asistente-tools.js` (exporta `TOOLS_OWNER`/`TOOLS_COBRADOR` desde el catálogo)
- Test: `lib/__tests__/lucas-catalogo.test.js`, `lib/__tests__/lucas-ejecutar.test.js`

**Interfaces:**
- Produces: `CATALOGO: Entrada[]`, `Entrada = { nombre, tipo: 'consulta'|'accion', descripcion, parametros, roles: ('owner'|'cobrador')[], llamada?: (input) => ({ method, path, body? }), legada?: true, resumir?: (json) => string, tarjeta?: (input) => object }`
- Produces: `herramientasPara(rol) → Tool[]` (formato OpenAI `{ type:'function', function:{ name, description, parameters } }`), `entrada(nombre) → Entrada|undefined`
- Produces: `llamarRuta({ origin, cookie }, { method, path, body }) → Promise<{ status, json }>`
- Produces: `validarPlan(pasos, rol) → { ok: true } | { ok: false, error }` (máx. 10, herramienta existe, es `accion`, rol permitido, `@pasoN` apunta a un paso anterior)
- Produces: `resolverReferencias(input, ids: Record<number,string>) → input` (reemplaza `"@pasoN"` en cualquier valor de primer nivel o de arrays)
- Produces: `ejecutarPlan({ pasos, hechos = {}, rol, ejecutarPaso }) → Promise<{ resultados: { paso, ok, id?, message?, error?, saltado? }[] }>` con `ejecutarPaso(tool, input) → Promise<{ ok, id?, message?, error?, status? }>`
- Produces: `ejecutarLegada(tool, input, ctx) → Promise<{ ok, id?, message?, error?, status?, extra? }>` (las 10 de hoy, mismas respuestas)

Consultas y acciones: las de la spec §4. Para cada una, el constructor abre la ruta y la pantalla que la llama, copia los parámetros y el cuerpo exactos y escribe `resumir` con las palabras de esa pantalla. Si una consulta no tiene ruta GET usable, se deja fuera y se anota (Ruling). Añadir la entrada `no_puedo({ pedido, pantalla })` (tipo `consulta`, sin `llamada`): la maneja el bucle (Task 8 la anota).

- [ ] **Step 1: Pruebas que fallan (catálogo)**

```js
import { CATALOGO, herramientasPara } from '@/lib/lucas/catalogo'
it('cada consulta apunta a una ruta con GET y cada acción a una con su método', () => {
  for (const e of CATALOGO.filter((e) => e.llamada)) {
    const { method, path } = e.llamada(ejemploDe(e))           // ejemploDe: ids de mentira '__id__'
    const f = archivoDeRuta(path)                              // app/api/<path con [id]>/route.js
    expect(leer(f), `${e.nombre} ${method} ${path}`).toMatch(new RegExp(`export async function ${method}\\b`))
  }
})
it('nada de lo prohibido', () => {
  const paths = CATALOGO.filter((e) => e.llamada).map((e) => `${e.llamada(ejemploDe(e)).method} ${e.llamada(ejemploDe(e)).path}`)
  for (const p of paths) expect(p).not.toMatch(/^DELETE \/api\/(clientes|prestamos|rutas|cobradores)\/|\/api\/pagos\/(wompi|crear|cancelar|cobrador-extra|ruta-extra)|\/api\/socios|\/api\/caja\/reabrir|\/api\/configuracion|^POST \/api\/cobradores|^DELETE \/api\/capital\/movimientos/)
})
it('el cobrador solo ve consultas y pago/gasto', () => {
  const n = herramientasPara('cobrador').map((t) => t.function.name)
  expect(n).toContain('register_payment'); expect(n).toContain('register_expense'); expect(n).not.toContain('create_loan'); expect(n).not.toContain('adjust_capital')
})
it('hay al menos 15 consultas y 20 acciones para el dueño', () => {
  expect(CATALOGO.filter((e) => e.tipo === 'consulta' && e.roles.includes('owner')).length).toBeGreaterThanOrEqual(15)
  expect(CATALOGO.filter((e) => e.tipo === 'accion' && e.roles.includes('owner')).length).toBeGreaterThanOrEqual(20)
})
```

- [ ] **Step 2: Pruebas que fallan (ejecutor)**

```js
it('@paso1 se resuelve con el id que devolvió el paso 1', async () => {
  const vistos = []
  const ejecutarPaso = async (tool, input) => { vistos.push([tool, input]); return tool === 'create_client' ? { ok: true, id: 'cli1' } : { ok: true, id: 'pre1' } }
  const r = await ejecutarPlan({ rol: 'owner', ejecutarPaso, pasos: [{ tool: 'create_client', input: { nombre: 'Juan' } }, { tool: 'create_loan', input: { clienteId: '@paso1', montoPrestado: 500000 } }] })
  expect(vistos[1][1].clienteId).toBe('cli1'); expect(r.resultados.map((x) => x.ok)).toEqual([true, true])
})
it('se detiene en el primer fallo y no corre lo que sigue', async () => { /* paso 2 { ok:false, error:'x' } → resultados[2] ausente o saltado */ })
it('reintento: los hechos no se repiten y siguen resolviendo @paso1', async () => {
  const llamados = []
  const ejecutarPaso = async (tool, input) => { llamados.push(tool); return { ok: true, id: 'pre1' } }
  const r = await ejecutarPlan({ rol: 'owner', hechos: { 1: 'cli1' }, ejecutarPaso, pasos: [{ tool: 'create_client', input: { nombre: 'Juan' } }, { tool: 'create_loan', input: { clienteId: '@paso1' } }] })
  expect(llamados).toEqual(['create_loan']); expect(r.resultados[0].saltado).toBe(true)
})
it('rechaza el plan entero antes de ejecutar: referencia hacia adelante, >10 pasos, herramienta de dueño para cobrador, consulta como paso', () => {
  expect(validarPlan([{ tool: 'create_loan', input: { clienteId: '@paso2' } }, { tool: 'create_client', input: {} }], 'owner').ok).toBe(false)
  expect(validarPlan(Array(11).fill({ tool: 'create_client', input: {} }), 'owner').ok).toBe(false)
  expect(validarPlan([{ tool: 'create_loan', input: {} }], 'cobrador').ok).toBe(false)
})
it('la ruta de acción valida el plan con el rol de la sesión antes de ejecutar', () => {
  expect(leer('app/api/asistente/accion/route.js')).toMatch(/validarPlan\(pasos, rol\)/)
})
```

- [ ] **Step 3:** `npx vitest run lib/__tests__/lucas-catalogo.test.js lib/__tests__/lucas-ejecutar.test.js` → FAIL.
- [ ] **Step 4:** Implementar. `accionLimiter` cuenta una vez por plan. El 403 del cobrador sigue saliendo de `validarPlan` (ya no de `COBRADOR_TOOLS`). La respuesta de un solo `{ tool, input }` queda igual que hoy (lo usa `AccionCard`).
- [ ] **Step 5:** Tests nuevos + `npx vitest run lib/__tests__/*lucas* lib/__tests__/*asistente*` → PASS.
- [ ] **Step 6:** Espejo: con sesión forjada, POST a `/api/asistente/accion` con un plan crear cliente + préstamo de hoy; luego el mismo plan con `hechos: {1: id}` → no hay segundo cliente (consultar `Cliente` por nombre: 1 fila). Ledger con los ids.
- [ ] **Step 7:** Commit `lucas: catálogo sobre las rutas API y ejecutor de planes con @pasoN`.

### Task 4: El bucle

**Files:**
- Create: `lib/lucas/bucle.js`
- Modify: `app/api/asistente/route.js` (sustituye la lógica `toolCalls[0]` por `correrBucle`; `history.slice(-20)`; `max_tokens` 1500/800; `stream_options: { include_usage: true }` en `runDeepSeekStream`, que devuelve también `usage`)
- Test: `lib/__tests__/lucas-bucle.test.js`

**Interfaces:**
- Consumes: `entrada(nombre)`, `herramientasPara(rol)` (Task 3)
- Produces: `correrBucle({ mensajes, tools, llamarModelo, ejecutarConsulta, emitir, maxVueltas = 5 }) → Promise<{ tipo: 'texto', texto } | { tipo: 'plan', pasos: { tool, input }[], consultasDeLaVuelta: string[] }>` con `llamarModelo({ mensajes, tool_choice }) → Promise<{ textContent, toolCalls: { id, name, input }[], usage? }>`, `ejecutarConsulta(nombre, input) → Promise<string>`, `emitir(evento)`; acumula `vueltas`, `herramientas`, `usage` en el retorno (`meta`).

Reglas: vuelta con alguna escritura ⇒ termina con `plan` (las consultas de esa vuelta se ejecutan antes y sus nombres van en `consultasDeLaVuelta`; Review Focus 1). Solo consultas ⇒ se ejecutan, se agregan los mensajes `assistant` (con `tool_calls`) y `tool`, y otra vuelta. Llegar a `maxVueltas` ⇒ una última llamada con `tool_choice: 'none'` y se devuelve texto. Texto vacío sin herramientas ⇒ reintento `tool_choice: 'none'`, luego `fallbackClaude` (inyectado), luego «No entendí bien, ¿puedes repetirlo de otra forma?». Texto que «suena a confirmación» sin plan ⇒ el mensaje de hoy («Para registrar esto necesito que confirmes los datos en la tarjeta…»). `no_puedo` ⇒ termina con su texto (Task 8 anota el evento).

- [ ] **Step 1: Pruebas que fallan** (modelo guionado: una cola de respuestas)

```js
it('consulta → consulta → plan', async () => {
  const guion = [{ toolCalls: [{ id: 'a', name: 'buscar_cliente', input: { buscar: 'Juan' } }] }, { toolCalls: [{ id: 'b', name: 'cobros_del_dia', input: {} }] }, { toolCalls: [{ id: 'c', name: 'register_payment', input: { prestamoId: 'p', monto: 20000 } }] }]
  const r = await correrBucle({ ...base, llamarModelo: async () => guion.shift() })
  expect(r.tipo).toBe('plan'); expect(r.pasos).toEqual([{ tool: 'register_payment', input: { prestamoId: 'p', monto: 20000 } }]); expect(r.meta.vueltas).toBe(3)
})
it('varias escrituras en una vuelta = un plan con todas, en orden', async () => { /* create_client + create_loan → pasos.length 2 */ })
it('consulta y escritura en la misma vuelta: la consulta se ejecuta y queda nombrada', async () => { /* consultasDeLaVuelta == ['buscar_cliente'] */ })
it('a la 5.ª vuelta solo de consultas, pide texto con tool_choice none', async () => { /* la 6.ª llamada recibe tool_choice 'none' y su texto se devuelve */ })
it('texto que suena a «listo, registré» sin plan no se entrega tal cual', async () => { /* texto 'Listo, registré el pago' → r.texto empieza 'Para registrar esto necesito' */ })
it('la ruta usa correrBucle y ya no lee toolCalls[0]', () => {
  const r = leer('app/api/asistente/route.js'); expect(r).toMatch(/correrBucle\(/); expect(r).not.toMatch(/toolCalls\[0\]/); expect(r).toMatch(/history\.slice\(-20\)/)
})
```

- [ ] **Step 2:** FAIL. **Step 3:** Implementar `bucle.js` y conectarlo en la ruta: `plan` de 1 paso ⇒ emite `action_proposal` como hoy (compatibilidad); de 2+ ⇒ `action_plan` `{ pasos: [{ tool, input, displayData }] }` (`buildDisplayData` para legadas, `entrada.tarjeta` para nuevas). `lookup_result` deja de emitirse si la UI no lo necesita (verificar en `AsistenteChat.jsx:244`; Ruling si se quita).
- [ ] **Step 4:** Suite de Lucas → PASS. **Step 5:** Examen del Task 1 completo → anotar puntaje (aún sin prompt nuevo). **Step 6:** Commit `lucas: bucle de hasta 5 vueltas con consultas y planes`.

### Task 5: El prompt

**Files:**
- Modify: `lib/asistente.js` (`buildSystemPrompt`, `buildSystemPromptCobrador`)
- Test: `lib/__tests__/lucas-prompt.test.js`

**Interfaces:**
- Consumes: `CATALOGO` (Task 3) para la lista «LO QUE NO PUEDES HACER» (las exclusiones con su pantalla) y para no ofrecer herramientas que no existen.

Contenido nuevo del prompt (además de lo que ya tiene, sin quitar `REGLAS_DE_VOZ`): consulta antes de contestar cifras que no estén en el contexto; nunca inventar ids, usa `buscar_cliente`; para encadenar usa `"@pasoN"` (ejemplo «crea a Juan Pérez y préstale 500 mil al 20 % diario»: paso 1 `create_client`, paso 2 `create_loan` con `clienteId: "@paso1"`); cuaderno: pide monto, tasa, frecuencia, fecha de inicio y lo que ya pagó; sin fecha pregunta, no la inventa; busca antes de crear para no duplicar; si no hay herramienta, llama `no_puedo` con la pantalla.

- [ ] **Step 1: Pruebas que fallan** — `buildSystemPrompt(ctxDePrueba)` contiene `@paso1`, `no_puedo`, «fecha de inicio», y cada nombre de pantalla de las exclusiones; no contiene ningún nombre de herramienta que no esté en `CATALOGO` (regex sobre `/\b[a-z]+_[a-z_]+\b/` filtrado a los que parecen herramientas).
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS + suite de Lucas.
- [ ] **Step 5:** Examen completo. Iterar SOLO el prompt y los `descripcion` del catálogo hasta ≥ 85 % (la meta de 95 % se cierra en Task 9). Cada ronda: ledger con puntaje y casos que fallan.
- [ ] **Step 6:** Commit `lucas: prompt de empleado — consultar, encadenar, pasar el cuaderno`.

### Task 6: La tarjeta del plan

**Files:**
- Create: `components/asistente/PlanCard.jsx`
- Modify: `components/asistente/AsistenteChat.jsx` (evento `action_plan`, `cupo_dia`), `public/sw.js` (`CACHE_NAME` → `cf-v1341`)
- Test: `lib/__tests__/lucas-plan-card.test.js`

**Interfaces:**
- Consumes: respuesta `{ resultados }` de `/api/asistente/accion` (Task 3), evento `action_plan` (Task 4)
- Produces: `<PlanCard pasos onHecho(resultados) />`; guarda `hechos` (`{ [paso]: id }`) en estado y los manda al reintentar.

Una tarjeta: título «Voy a hacer N cosas», lista numerada con el `displayData` de cada paso (nombres, no ids), un `BotonPrimario` «Confirmar», «Cancelar». Tras ejecutar: cada paso con su estado (hecho / no se hizo + error); si hubo fallo, botón «Reintentar lo que falta». Si algún paso fue `pasar_prestamo_del_cuaderno` y todo salió, abre `PreguntaPlataDeHoy` con `desde` = hora de inicio del plan (mismo contrato que tras una carga). SVG heroicons, tokens de DESIGN.md, sin emojis.

- [ ] **Step 1: Pruebas que fallan** (anclas en JSX): `>Reintentar lo que falta<`, `hechos` en el body del fetch, `PreguntaPlataDeHoy` importado y condicionado a `pasar_prestamo_del_cuaderno`; `AsistenteChat` maneja `parsed.type === 'action_plan'` y `data.error === 'cupo_dia'`; `CACHE_NAME = 'cf-v1341'`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS, `npx next build`, `npx eslint app components`.
- [ ] **Step 5:** Espejo con Playwright a 412 px y 1440 px: plan de 3 pasos → tarjeta → Confirmar → estados; forzar fallo en el paso 2 (p. ej. cliente con cédula repetida) → Reintentar no duplica; cupo agotado (forzar con filas `Evento`). `elementFromPoint` sobre Confirmar. Capturas a `/tmp/claude-1000/s/496068553723/scratchpad/capturas-lucas/`.
- [ ] **Step 6:** Commit `lucas: tarjeta del plan con reintento y pregunta de la plata tras el cuaderno`.

### Task 7: Crear préstamos como presta ESE negocio (incluye el cuaderno)

**Por qué (conteo de producción, solo lectura, 4 dic 2026, últimos 60 días, 169 negocios vivos):** Lucas manda 6 campos y `/api/prestamos` acepta ~30; sin `modoInteres` el servidor pone «fijo». El 31 % de los préstamos (2.241 de 7.268) NO son fijos — único 881, solo interés 675, cuota a mano 605, saldo 41, lineal 35 — en 88 negocios (52 %); 65 negocios mezclan modos y 79 mezclan frecuencias. Solo 11 negocios tienen `modoInteresDefault`. Con seguro: 1.317 préstamos (18 negocios). Abiertos: 359 (24). Con día de cobro fijado: 904 semanales y 574 mensuales. Abono previo (cuaderno): 358 préstamos en 35 negocios. Mercancía: 123. Hoy Lucas crearía mal a la mitad de los negocios.

**Files:**
- Create: `lib/lucas/como-presta.js` (lo habitual del negocio), `lib/lucas/crear-prestamo.js` (normalizar + validar + tarjeta)
- Modify: `lib/lucas/catalogo.js` (entrada nueva `crear_prestamo`; `create_loan` legada sale del catálogo del dueño), `lib/asistente.js` (contexto «CÓMO PRESTA ESTE NEGOCIO» + reglas), `app/api/asistente/route.js` (tarjeta de `crear_prestamo`), `.auditoria/lucas-casos.mjs` (casos q* esperan `crear_prestamo`; casos nuevos)
- Test: `lib/__tests__/lucas-crear-prestamo.test.js`

**Interfaces:**
- `comoPresta(db, orgId) → { defaults: {modo, tasa, frecuencia}, recetas: [{ modo, tasa, frecuencia, diasPlazo, seguro, veces, pct }] (máx. 3), mezcla: boolean }` — de los préstamos de los últimos 90 días del negocio (sin cancelados); `mezcla` = la receta más usada < 70 %.
- `crear_prestamo` `{ clienteId, clienteNombre, montoPrestado, tasaInteres, modoInteres, diasPlazo?, frecuencia, fechaInicio?, diaCobroSemana?, diaCobroMes?, diaCobroMes2?, sinPlazo?, interesPorMes?, seguro?, montoSeguro?, interesAdelantado?, cuotaManual?, yaAbonado?, tipoAbonoPrevio?, metodoPagoId?, nota? }` → `POST /api/prestamos` con SIEMPRE `idempotente: true`. Los nombres y la semántica de cada campo se copian del formulario de préstamo nuevo (`app/(dashboard)/prestamos/nuevo/page.jsx`) y del migrador, no se inventan.
- `fechaDelPrestamo(fecha, hoy) → { ok, fecha } | { ok:false, error }`: no futuro, no antes de hoy − 730. Sin el recorte silencioso a −30 de la legada.
- `tarjetaDePrestamo(input, calc)` — la tarjeta calcula con `calcularPrestamo` sobre el MISMO input normalizado que va al servidor, y nombra el modo en palabras del prestamista («interés fijo», «interés de una vez», «sobre saldo», «solo interés, sin plazo», «cuota a mano»), el día de cobro, la cuenta de donde sale la plata, el seguro y lo ya abonado.

**Ruling (registrado):** el cuaderno NO es una herramienta aparte (`pasar_prestamo_del_cuaderno` del plan original): es `crear_prestamo` con `yaAbonado` y fecha pasada. Una sola vía para crear préstamos (lección de «una vía y la otra»).

- [ ] **Step 1: Pruebas que fallan** — `comoPresta` con préstamos sintéticos (80 % fijo diario → sin mezcla; 50/50 fijo/único → mezcla); `fechaDelPrestamo` acepta hoy−730 y rechaza mañana y hoy−731; la `llamada` manda `idempotente: true`, `modoInteres`, día de cobro, seguro, `yaAbonado`, `metodoPagoId`, y la fecha sin recortar; `tarjetaDePrestamo` nombra el modo en palabras y su «Total a pagar» es el `totalAPagar` de `calcularPrestamo` con el mismo modo; el prompt incluye «CÓMO PRESTA ESTE NEGOCIO»; `create_loan` ya no está en `herramientasPara('owner')`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS + suite.
- [ ] **Step 5: Prompt** — usar la receta habitual si el negocio no mezcla y la persona no dice otra cosa; si mezcla, UNA pregunta con las opciones en sus palabras («¿Como los de siempre, 20 % fijo diario a 30 días, o de interés de una vez?»); semanal/quincenal/mensual sin día dicho → el día de la fecha de inicio, dicho en la tarjeta; la plata sale de efectivo salvo que nombre una cuenta (buscarla con `plata_por_cuenta`); cuaderno = misma herramienta con `yaAbonado` y fecha.
- [ ] **Step 6: La tarjeta dice lo que queda (espejo)** — por cada modo (fijo, único, saldo, solo interés abierto, cuota a mano), con seguro, semanal con día, y del cuaderno: crear por `/api/asistente/accion` y comparar la tarjeta con el préstamo creado (`GET /api/prestamos/[id]`): total, cuota, número de cuotas, fecha fin, IGUALES. Ledger con la tabla.
- [ ] **Step 7 (Review Focus 5):** cajas del cobrador y del dueño iguales al peso antes y después de un préstamo del cuaderno; su asiento cumple `esAsientoDeMigracion`; un préstamo de hoy con cuenta Nequi sale de esa cuenta y no del fajo (`entraAlFajo`).
- [ ] **Step 8:** Examen: casos q* + nuevos (único, saldo, abierto, seguro, semanal con día, Nequi, negocio que mezcla → pregunta). **Step 9:** Commit `lucas: crear préstamos como presta el negocio, con el cuaderno`.

### Task 8: Medición

**Files:**
- Modify: `app/api/asistente/route.js` (completa la `metadata` de `lucas_mensaje`; `no_puedo` → `Evento` `lucas_no_puede`), `app/api/asistente/accion/route.js` (`Evento` `lucas_accion`)
- Create: `.auditoria/lucas-uso.mjs` (producción, solo lectura, `SET SESSION TRANSACTION READ ONLY`)
- Test: `lib/__tests__/lucas-medicion.test.js`

**Interfaces:**
- Produces: `metaDelMensaje({ rol, plan, enPrueba, meta, modelo }) → { rol, plan, enPrueba, vueltas, herramientas, tokensEntrada, tokensSalida, modelo }` (pura, en `lib/lucas/cupo.js` o `lib/lucas/medir.js`)
- Produces: `Evento` `lucas_accion` `metadata { pasos: string[], ok: boolean, fallóEn: number|null, cuaderno: number }`; `lucas_no_puede` `metadata { pedido, pantalla }`.

El `Evento` `lucas_mensaje` se crea al aceptar el mensaje (Task 2) y se actualiza con la `metadata` al terminar el bucle (un `update` por id); si el stream se corta, queda con lo que había.

- [ ] **Step 1:** Pruebas: `metaDelMensaje` con `usage` ausente da `null` en tokens; la ruta hace `evento: 'lucas_no_puede'`; la de acción `evento: 'lucas_accion'`. **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS.
- [ ] **Step 5:** Espejo: 3 mensajes y 1 plan → filas con metadata completa (consulta de solo lectura). `lucas-uso.mjs` corrido contra el espejo da por día: negocios, mensajes, acciones, cuaderno, no-puede, tokens y USD.
- [ ] **Step 6:** Commit `lucas: medir mensajes, acciones y lo que no sabe hacer`.

### Task 9: Subir la cartera por archivo

**Files:**
- Create: `app/api/asistente/archivo/route.js`, `components/asistente/CarteraCard.jsx`, `lib/lucas/cartera.js`
- Modify: `components/asistente/AsistenteChat.jsx` (adjuntar: clip + cámara, `accept` imagen/xlsx/xls/csv/pdf, varios archivos), `lib/asistente.js` (resumen de la carga en el contexto)
- Test: `lib/__tests__/lucas-cartera.test.js`

**Interfaces:**
- Consumes: `leerArchivo(buffer, { nombre })` (`lib/carga-asesor/lector.js`), `validarCartera` (`lib/importar-cartera.js`), `POST /api/carga-masiva/importar`, `PasoRevisar` (`components/carga-masiva/PasoRevisar.jsx`), `PreguntaPlataDeHoy`.
- Produces: `POST /api/asistente/archivo` multipart `archivos[]` → `{ filas, fallos, validacion, resumen }`; solo dueño (403 al cobrador); máx. 10 archivos y 500 filas en total.
- Produces: `resumenDeCarga(filas, validacion) → { clientes: number, enLaCalle: number, paraRevisar: number, texto: string }` (pura; `texto` sin cédulas ni teléfonos, para el prompt).
- Produces: `<CarteraCard filas validacion onSubida(resultado) />`.

- [ ] **Step 1: Pruebas que fallan** — `resumenDeCarga` con 3 filas (una con duda) da `{ clientes: 3, paraRevisar: 1 }` y su `texto` no contiene ninguna cédula ni teléfono de las filas; la ruta `archivo` llama `leerArchivo(` y `validarCartera(` y responde 403 si `rol !== 'owner'`; `CarteraCard` importa `PasoRevisar` (no un revisor nuevo), sube a `/api/carga-masiva/importar` y tras subir abre `PreguntaPlataDeHoy` con `desde`; `AsistenteChat` tiene `accept=` con `image/*` y `.xlsx`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. **Step 4:** PASS + `npx next build`.
- [ ] **Step 5:** Espejo, con archivos de PRUEBA (no fotos de clientes reales): un Excel de 5 clientes (de `/api/carga-masiva/plantilla`), una foto de cartulina de prueba de las del repositorio de pruebas, un CSV mal formado. Cada uno: tarjeta, revisar, subir; comprobar en la base del espejo los clientes y que los préstamos quedan migrados; las dos cajas de hoy iguales antes y después. Capturas 412 px y escritorio.
- [ ] **Step 6:** Examen: casos de archivo (pregunta sobre lo leído, «súbelos», «quita a Pedro»). **Step 7:** Commit `lucas: subir la cartera por foto, Excel o PDF desde el chat`.

### Task 10: La pantalla de Lucas, móvil y PC (spec de identidad, «Por dentro»)

**Files:**
- Modify: `components/pantallas/Lucas.jsx` (Cabecera, Vacio, Compositor), `components/asistente/AsistenteChat.jsx`, `components/asistente/VoiceInput.jsx` (solo el botón: pasa a `MarcaLucas`)
- Create: `components/lucas/BandaLucas.jsx`, `app/api/asistente/estado/route.js`
- Test: `lib/__tests__/lucas-pantalla.test.js`

**Interfaces:**
- Consumes: `MarcaLucas` (Task 13); `sugerencias(estado, herramientas)` y `GET /api/asistente/estado` con `{ sugerencias }` (Task 14) y `{ regalo }` (Task 15); `Evento lucas_accion` (Task 8). Esta tarea añade `encargosHoy` y `esperanVistoBueno` a esa ruta.
- Produces: `GET /api/asistente/estado → { encargosHoy: number, esperanVistoBueno: number, sugerencias: {texto, detalle, pide, rojo?}[], regalo: { hasta } | null }`. `encargosHoy` = filas `lucas_accion` de hoy con `ok: true` en el país del negocio. `esperanVistoBueno` = gastos `pendiente` + préstamos `pendiente_aprobacion`, con los mismos filtros que sus pantallas.

- [ ] **Step 1:** Capturas «antes» a 412 px y 1440 px: vacío, conversación con consulta, tarjeta y cupo agotado. Apunta en el ledger lo que hace HOY cada componente además de pintarse: voz (todo `VoiceInput`), contador, ejemplos, comprobante de WhatsApp tras el pago, «nueva conversación», cupo agotado, `planError`. El rediseño no puede perder ninguna.
- [ ] **Step 2: Pruebas que fallan** (ancladas en el JSX):
  - `BandaLucas` pinta `<MarcaLucas` y los dos rótulos `>Hoy te hizo<` y `>Esperan tu visto bueno<`. Con 0 enseña «0»: el cero es un dato.
  - El chip dice `Sin límite hasta el 31` cuando `regalo` viene, y `{usado} de {limite} hoy` cuando no.
  - La hoja usa `<AccesosCirculos` con Cobro, Préstamo, Gasto, Cuaderno e Informe. Cobro es dorado.
  - «Te lo hago ya» sale de `estado.sugerencias`: hasta 3, se pliega cuando hay mensajes, y ya no existe la lista fija `ACCIONES_BASE`.
  - El botón de hablar es `MarcaLucas` en un círculo de 64 px con `aria-label="Háblale a Lucas"`. Mientras graba lleva `estado="trabaja"`, y el rótulo es `>Mantén para hablarle<`.
  - En PC hay dos columnas con `flex-wrap`: la conversación con `flex: 999 1 560px` y el panel de accesos.
  - La ruta `/api/asistente/estado` existe, pide sesión y cuenta `lucas_accion` desde `inicioDelDia(country)`.
- [ ] **Step 3:** FAIL. **Step 4:** Implementar según la spec de identidad, «Por dentro». El campo «Escríbele…» lleva el clip de la Task 9 adentro, y las burbujas siguen pintando `PlanCard`, `AccionCard` y `ArchivoCard`. **Step 5:** PASS, `npx next build`, `npx eslint app components`.
- [ ] **Step 6:** Capturas «después» de los mismos estados a 360, 412 y 1440 px, con tema claro y oscuro. Comprobar con `elementFromPoint` el botón de hablar, el clip, Enviar, Confirmar y cada círculo. Probar con un negocio sin clientes (las sugerencias empiezan con la cartera) y con uno grande del espejo. Mandar las capturas a Carlos.
- [ ] **Step 7:** Commit `lucas: pantalla con banda negra, accesos y la voz como botón`.

### Task 11: Examen final y entrega

- [ ] **Step 1:** Examen completo. Iterar prompt/catálogo hasta **≥ 95 %** y **0 fallos de plata**. Si tras 3 rondas no llega, ledger con los casos que fallan y su causa, y se lleva a Carlos en vez de seguir.
- [ ] **Step 2:** Costo: USD medio por mensaje y por plan, con la cuenta de un dueño de Inicial que usa los 5 diarios todo el mes. Si el mensaje medio pasa de 3× la línea base del Task 1, bajar `maxVueltas` a 3 y re-examinar (Ruling).
- [ ] **Step 3:** `npx vitest run` · `npx next build` · `npx eslint app components` → verde.
- [ ] **Step 4:** Capturas para Carlos (412 px y escritorio): pantalla vacía de un negocio nuevo, subir cartera por foto y por Excel, consulta con cifras, plan de 3 pasos, cuaderno dictado + pregunta de la plata, cupo agotado en Inicial, cobrador.
- [ ] **Step 5:** Revisión final de toda la rama (executing-plans, sin agentes: autorrevisión anotada). Desplegar solo con el visto bueno de Carlos.

### Task 12: Lucas entrega archivos (se ejecuta ANTES de la Task 11)

**Por qué:** Carlos, 4 dic 2026: «ver si Lucas puede generar imágenes o archivos tipo PDF o Excel con reportes personalizados». Ya existe UN camino para los 16 informes: `/api/reportes/descargar?informe=…&formato=pdf|excel` (+ `periodo, desde, hasta, fecha, rutas, mes, anio, orden, soloMora`), que llama al mismo API de la pantalla — la cifra del archivo es la de la pantalla por construcción.

**Files:** `lib/lucas/catalogo.js` (consulta `preparar_archivo`), `components/asistente/ArchivoCard.jsx`, `app/api/asistente/route.js` (evento `archivo`), `lib/asistente.js` (regla), test `lib/__tests__/lucas-archivos.test.js`.

- `preparar_archivo { informe, formato, ...filtros }` → NO escribe, NO se confirma: valida `informe` contra `INFORMES` (lib/reportes/catalogo.js) y los filtros contra la lista de `descargar`; devuelve la URL relativa. El chat pinta `ArchivoCard`: nombre del informe, periodo/ruta, formato, botón «Descargar PDF» / «Descargar Excel» (y «Compartir» con `navigator.share` donde exista).
- Listas a la medida («los de la ruta Norte que deben más de 100 mil, con teléfono»): primero con los filtros que ya hay (`rutas`, `soloMora`, `orden`); lo que no cubran, `no_puedo` con Más → Reportes. Las cifras NUNCA salen del texto del modelo.
- Imágenes: Lucas no dibuja; lo que se comparte como imagen es un informe ya existente. Fuera de esta tarea.
- [ ] Pruebas que fallan (informe inexistente → error; filtro fuera de lista → fuera; la URL apunta a `/api/reportes/descargar`) · implementar · espejo: «mándame en PDF lo que entró esta semana de la ruta Norte» → el PDF baja y su total es el de Reportes · capturas 412/1440 · commit `lucas: entrega informes en PDF y Excel`.

### Task 13: La marca de Lucas (`MarcaLucas`) en todos sus sitios

**Spec:** `docs/superpowers/specs/2026-12-05-lucas-identidad-design.md`, «La marca». Se ejecuta después de la Task 9.

**Files:**
- Create: `components/lucas/MarcaLucas.jsx`
- Modify: los sitios que hoy pintan el destello de Lucas: `Icono nombre="lucas"` en `components/pantallas/MenuCrear.jsx` (barra «Pregúntale a Lucas»), `components/pantallas/PantallaMas.jsx` y `components/layout/BottomNav.jsx` (fila «Lucas IA» del + y de Más, `href: '__lucas__'`), el `LucasSugiere` de las fichas, el panel de Lucas en el Inicio de PC y `components/pantallas/Lucas.jsx` (`Cabecera`). Para no dejar ninguno, `graft grep "nombre=\"lucas\""` y `graft grep "__lucas__"`.
- Test: `lib/__tests__/lucas-marca.test.js`

**Interfaces:**
- Produces: `MarcaLucas({ tam = 24, estado = 'quieto' | 'trabaja' | 'listo', sobreOscuro = false, conNombre = false })`, un `<svg viewBox="0 0 64 64">`. Las barras son `(10,10,44) (22,34,20) (34,42,12) (46,46,8)` (x, y, alto), con ancho 9 y `rx` 4,5. Las tres primeras van en `--cf-ink` (o `#F3F3F6` con `sobreOscuro`) y la cuarta en `--cf-gold` (o `#F5B824`). Con `conNombre` añade «Lucas» en Space Grotesk 700, a 1,3× el alto del símbolo. Las animaciones son clases CSS de `app/globals.css`: `cf-lucas-respira` (3,2 s, `scaleY(.82)`) y `cf-lucas-ecualiza` (0,9 s, `scaleY(.4)`, desfase de 0,12 s por barra). Ambas se anulan dentro de `@media (prefers-reduced-motion: reduce)`.

- [ ] **Step 1: Pruebas que fallan:**
  - El SVG tiene exactamente 4 `<rect`. La cuarta usa el token dorado y las otras tres no.
  - `estado="trabaja"` pone `cf-lucas-ecualiza` y `quieto` pone `cf-lucas-respira`.
  - `globals.css` anula las dos clases bajo `prefers-reduced-motion`.
  - Ningún archivo de `components/` ni de `app/` usa ya `nombre="lucas"` para el destello.
  - `aria-hidden="true"` va en el SVG decorativo.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar y cambiar los sitios. **Step 4:** PASS, suite, build y eslint.
- [ ] **Step 5:** Capturas a 412 y 1440 px de cada sitio cambiado, en claro y oscuro. Commit `lucas: la marca «la voz» en todos sus sitios`.

### Task 14: Las sugerencias y el flotante con su cápsula

**Spec:** la misma, «Por fuera». Se ejecuta después de la Task 13.

**Files:**
- Create: `lib/lucas/sugerencias.js`, `components/lucas/FlotanteLucas.jsx`
- Modify: `components/asistente/AsistenteButton.jsx` (en el teléfono y en PC pinta `FlotanteLucas`; la hoja y el panel de hoy se quedan), `components/layout/BottomNav.jsx` (solo posición y z-index para dejar sitio al flotante, sin tocar la pill), y el relleno inferior del contenedor de páginas del armazón.
- Test: `lib/__tests__/lucas-sugerencias.test.js`, `lib/__tests__/lucas-flotante.test.js`

**Interfaces:**
- Produces: `sugerencias(estado: { clientes, faltanHoy: { cuantos, monto }, moraFuerte: { nombre, dias, saldo } | null, gastosPendientes: { cuantos, monto }, prestamosPorAprobar }, herramientas: string[]) → { texto, detalle, pide, rojo? }[]`.
  - Devuelve como máximo 3, cada una solo con su cifra mayor que 0 y su herramienta en `herramientas`.
  - Sin clientes, la primera es «Sube tu cartera».
  - Orden: faltan hoy, gastos por aprobar, mora fuerte (`rojo: true`), préstamos por aprobar.
- Produces: `capsulaDe(sugs) → { linea1: '${n} cosas para ti' | '1 cosa para ti', linea2: sugs[0].detalle } | null`.

- [ ] **Step 1: Pruebas que fallan:**
  - `sugerencias`: el caso sin clientes; con todo en cero devuelve `[]`; con `faltanHoy {10, 104000}` el detalle es «10 clientes · $104.000»; nunca más de 3; ninguna con una herramienta ausente.
  - `capsulaDe([])` es `null`, y con 1 dice «1 cosa para ti».
  - `FlotanteLucas`: un círculo de 58 px; en el teléfono `bottom` cae encima del +, en la misma columna derecha (los valores salen de BottomNav, no se copian a mano).
  - Se esconde en `RUTAS_SIN_LUCAS`, en `PATRON_SIN_LUCAS`, en `/asistente`, con una hoja o modal abierto y con el menú + abierto.
  - La cápsula se abre a lo sumo una vez por sesión y por pantalla de primer nivel, en `sessionStorage` con try/catch, y se cierra a los 5 s.
  - El contenedor de páginas reserva el espacio inferior.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. Las cifras de las sugerencias salen de `GET /api/asistente/estado`, que esta tarea crea devolviendo `{ sugerencias }`. La Task 15 le añade `regalo` y la Task 10 `encargosHoy` y `esperanVistoBueno`. **Step 4:** PASS, build, eslint.
- [ ] **Step 5 (no tapar):** en el espejo, a 360 y 412 px y en escritorio, en Inicio, Clientes, Rutas, Caja y una ficha:
  - `elementFromPoint` en el centro del flotante devuelve el flotante;
  - `elementFromPoint` en la última fila de cada pantalla, desplazada al final, devuelve esa fila;
  - el + sigue libre.

  Capturas para Carlos. Commit `lucas: flotante que respira y su cápsula, sin tapar nada`.

### Task 15: El regalo de diciembre (cupo y pantalla)

**Spec:** la misma, «El regalo de diciembre». Se ejecuta después de la Task 14.

**Files:**
- Modify: `lib/lucas/cupo.js`, `app/api/asistente/route.js`, `app/api/asistente/uso/route.js`, `app/api/plan/uso/route.js`
- Create: `components/lucas/RegaloLucas.jsx`, `app/api/asistente/regalo/route.js` (POST `{ accion }` → `Evento lucas_regalo`)
- Modify: el armazón del dashboard, que monta `RegaloLucas` una vez.
- Test: `lib/__tests__/lucas-regalo.test.js`

**Interfaces:**
- Produces: `REGALO_HASTA = new Date('2027-01-01T05:00:00.000Z')`, es decir, 31 dic a las 23:59:59 de Bogotá. `regaloActivo(ahora = new Date()) → boolean`. `CUPO_REGALO = 500`. `cupoLucas({ plan, enPrueba, ahora })` devuelve `CUPO_REGALO` si `regaloActivo(ahora)` y, si no, lo de siempre. `/api/asistente/uso` y `/api/asistente/estado` añaden `regalo: { hasta: '2026-12-31' } | null`.

- [ ] **Step 1: Pruebas que fallan:**
  - `regaloActivo` es cierto el `2026-12-31T23:59:59-05:00` y falso el `2027-01-01T00:00:01-05:00`.
  - En diciembre, `cupoLucas({ plan: 'starter', enPrueba: false })` es 500; el 2 de enero vuelve a ser 5.
  - El 429 `cupo_dia` en diciembre dice que se llegó al tope de protección, no «Mañana tienes 500 más».
  - `RegaloLucas` no sale si `!regaloActivo()`, si `localStorage['cf-lucas-regalo-2026']` existe (try/catch) o si el usuario no puede usar Lucas.
  - Sus botones son `>Háblale a Lucas<` (dorado, va a `/asistente` y anota `acepto`) y `>Después<` (anota `despues`). Al mostrarse anota `visto`.
  - Las clases de animación se anulan con `prefers-reduced-motion`.
  - El POST de `/api/asistente/regalo` pide sesión y acepta solo `visto | acepto | despues`.
- [ ] **Step 2:** FAIL. **Step 3:** Implementar. La animación y los textos son exactamente los de la spec y de la tabla «El regalo · las barras se levantan» del lienzo. En el teléfono ocupa toda la pantalla; en PC es un diálogo centrado de 480 px. **Step 4:** PASS, suite, build, eslint, y subir `CACHE_NAME`.
- [ ] **Step 5:** En el espejo, comprobar que sale una vez, que «Después» no vuelve a sacarlo, que «Háblale a Lucas» abre Lucas con el chip «Sin límite hasta el 31», y que las filas `Evento lucas_regalo` quedan anotadas. Capturas a 412 y 1440 px. Commit `lucas: el regalo de diciembre`.

### Task 16: Lucas enseña: guías, videos e instalar (se ejecuta ANTES de la Task 11)

**Por qué:** Carlos, 5 dic 2026: «si Lucas puede solucionar problemas o enseñar algo… cómo hacer algo en el sistema, algún tutorial, que le muestre algún video, o si necesita instalar la aplicación, que eso es de lo que más preguntan». Medido en el espejo ese día, sin herramienta: dijo que la app se baja de Play Store/App Store (falso, es PWA y Carlos dijo NO a las tiendas), que «no tengo videos ni tutoriales» (hay 59 en `lib/tutoriales/catalogo.json`) y se inventó un «código de acceso» del cobrador. Lo que preguntan los ya registrados (2 sep): una tarea concreta 27 %, volver a entrar 25 %, por dónde empiezo 25 %, pagar 23 % (memoria `hueco_como_hago_x`).

**Files:** `lib/lucas/ensenar.js` (nuevo, sin React), `lib/lucas/catalogo.js` (consulta `ensenar`, ambos roles), `lib/lucas/consultar.js`, `app/api/asistente/route.js` (evento `ayuda`), `components/asistente/AyudaCard.jsx`, `components/asistente/AsistenteChat.jsx`, `lib/asistente.js` (regla y hechos de instalar, para dueño y cobrador), test `lib/__tests__/lucas-ensenar.test.js`.

- `ensenar { video?, guia?, instalar? }`: el modelo escoge por id de listas cerradas (los videos que ese rol puede ver con `videosPara`, las guías de `TUTORIALES`). Devuelve al modelo el texto de la guía para que explique en pocos pasos con lo escrito, nunca de memoria; emite la tarjeta.
- `AyudaCard`: «Ver el video (1:23)» abre el reproductor de la app (`useProfe().abrir(id, { via: 'lucas' })`), «Leer la guía» abre `ModalGuia`, «Instalar la app» llama a `pedirInstalar('lucas')` (un toque en Android; en iPhone, la guía de Compartir).
- Hechos en el prompt: la app NO está en tiendas; se instala desde el navegador. Volver a entrar = app.control-finanzas.com con el mismo correo; el cobrador con su usuario y clave que le da el dueño en Más → Cobradores.
- [ ] Pruebas que fallan · implementar · espejo: las 5 preguntas del 5 dic («¿cómo instalo la aplicación?», «¿cómo creo una ruta y le pongo un cobrador?», «¿tienes un video de cómo crear un préstamo?», «no entiendo cómo funciona, ¿por dónde empiezo?», «mi cobrador no puede entrar») sin una sola falsedad · el video abre en el chat · capturas 412/1440 · commit `lucas: enseña con las guías, los videos y el instalador`.

### Task 17: Pulir el chat: burbujas y tarjetas (se ejecuta ANTES de la Task 11)

**Por qué:** Carlos vio las capturas de la Task 10 el 5 dic: «hay que pulirlo… se ven muy raras las interfaces dentro del chat… sobre todo las burbujas del chat y las que tienen funciones». Y el botón de hablar es un MICRÓFONO (hecho en 6fd775d5).

**Files:** `components/asistente/AsistenteChat.jsx`, `components/asistente/AccionCard.jsx`, `PlanCard.jsx`, `CarteraCard.jsx`, `ArchivoCard.jsx`, `AyudaCard.jsx`, `components/pantallas/Lucas.jsx` (compositor), test `lib/__tests__/lucas-pulido.test.js`.

- Burbujas: la marca de Lucas en un círculo de 28 alineado arriba y SOLO en el primer mensaje de cada tanda; texto de Lucas a 15/1.5 con ancho de lectura; burbuja del usuario carbón.
- Tarjetas con función: superficie BLANCA (DESIGN.md · 4), radio 16, alineadas con la columna de Lucas; cabecera con icono y título; el monto en `cf-fig` como cifra principal; filas de detalle con separador; el estado en el acento, no en el fondo.
- Compositor: micrófono en la misma fila que el campo y de su misma altura; sin rótulo de dos renglones.
- [ ] Pruebas ancladas en JSX · espejo: capturas antes/después 412 y 1440, claro y oscuro, `elementFromPoint` de Confirmar, Cancelar, micrófono, clip y Enviar · commit `lucas: chat pulido`.

### Task 18: Botones de opciones

**Spec:** `docs/superpowers/specs/2026-12-05-lucas-opciones-y-fichas-design.md` § 1.
**Files:** `lib/lucas/opciones.js` (nuevo, puro), `lib/lucas/catalogo.js` (`ofrecer_opciones`, ambos roles), `lib/lucas/consultar.js`, `app/api/asistente/route.js` (evento `opciones`, pasa `comoPresta`), `components/asistente/OpcionesLucas.jsx`, `AsistenteChat.jsx`, `lib/asistente.js` (regla en los dos prompts), test `lib/__tests__/lucas-opciones.test.js`.
- `armarOpciones(input, { recetas, cuentas })` → `{ ok, pregunta, opciones: [{ texto, detalle, responde }] }`. `modo` y `cuenta` de datos; `libre` de 2 a 6, texto ≤ 60, detalle ≤ 90, sin ids.
- [ ] Pruebas que fallan · implementar · espejo: «préstale 300 mil a Gloria» en un negocio que mezcla → botones de modo con «Como siempre»; «Juan pagó 20 mil» con dos Juan → un botón por cliente con cédula; tocar uno → sigue el encargo · capturas 412/1440 · commit `lucas: pregunta con botones`.

### Task 19: Lucas en las fichas

**Spec:** § 2.
**Files:** `components/lucas/HojaLucas.jsx` (nuevo), `AsistenteChat.jsx` (`enHoja`, `contexto`), `components/pantallas/Lucas.jsx` (`accesosDeContexto`), `components/clientes/LucasSugiere.jsx` (`onPreguntar`), `app/(dashboard)/clientes/[id]/page.jsx`, `app/(dashboard)/prestamos/[id]/page.jsx`, `app/(dashboard)/dashboard/page.jsx` (panel con `enHoja`), `app/api/asistente/route.js` (`contexto`), test `lib/__tests__/lucas-fichas.test.js`.
- [ ] Pruebas que fallan · implementar · espejo: desde la ficha de un cliente, «Pregúntale a Lucas» abre la hoja; «¿cómo va pagando?» contesta de ESE cliente sin preguntar cuál; «anota un pago de 20 mil» saca la tarjeta de ese cliente; desde un préstamo, «¿cuánto para saldarlo hoy?» · `elementFromPoint` de la puerta, el campo y cerrar a 412/1440 · capturas · commit `lucas: en las fichas del cliente y del préstamo`.
