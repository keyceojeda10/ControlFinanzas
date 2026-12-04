# Capital correcto desde el arranque — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la caja de un negocio diga la plata que de verdad tiene. Para eso,
la pregunta «¿cuánta plata tienes?» sale del arranque y se hace al entregar el
primer préstamo nuevo, repartida por cuentas. Además se vuelve a preguntar
cuando pasar un cuaderno baja la caja.

**Architecture:** Se monta sobre lo que ya existe, `anotarPlataDeHoy`
(`lib/dinero/plata-de-hoy.js`). Esa función asienta la diferencia para que el
capital quede en la cifra dicha. El plan hace tres cosas con ella:

- la extiende para que reparta esa diferencia por cuenta;
- la llama desde la creación del préstamo, dentro de la misma transacción;
- amplía el GET para que también pregunte después de una carga.

Los préstamos migrados siguen moviendo el capital, como se decidió el 18 oct.

**Tech Stack:** Next.js 15 App Router, JS/JSX sin TypeScript, Prisma 7.8 +
MariaDB, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-04-capital-correcto-design.md`

## Global Constraints

- Producción se LEE, no se escribe: el Task 0 es solo lectura (`SET SESSION TRANSACTION READ ONLY`).
- Nunca publicar datos reales de clientes fuera de la máquina (el desglose del Task 0 se queda en el VPS y en la memoria local, sin nombres).
- Las dos cajas (cobrador `app/(dashboard)/caja/page.jsx` y dueño `components/caja/CajaCobradorDetalle.jsx`) dan idéntico al peso.
- Los préstamos migrados SIGUEN moviendo el capital (opción A, 18 oct). Ningún `noMueveCapital` nuevo.
- Ninguna cifra histórica cambia sola: nada de scripts que reescriban movimientos.
- Sin emojis en la interfaz; tokens de `DESIGN.md`; no tocar la pill.
- `EnlaceProfe junto="Ya había pagado algo antes"` se queda literal: busca el tramo del video por esa frase.
- Textos exactos de la hoja: título «Vas a entregar {monto}», pregunta «Antes de este préstamo, ¿cuánta plata tenías para prestar?», filas «Tenías» y «Te queda después de entregar», botones «Entregar {monto}» y «Ahora no».
- Aviso sin bloqueo: «Con {dicho} no te alcanza para {monto}. ¿Lo corriges?». Abreviado: si una cifra es > 0 y < 10.000, «¿Quisiste decir {cifra × 1000}?».
- Interruptor del formulario: «Ya venía de antes» / «Lo prestaste antes de usar la app.».
- Subir `CACHE_NAME` en `public/sw.js` (hoy `cf-v1339` → `cf-v1340`).
- Pruebas ancladas en código (JSX o expresión), no en comentarios.

## Review Focus

1. **Dos préstamos nuevos casi a la vez sin haber dicho la plata** (doble toque, dos pestañas). Debe asentarse UNA sola foto. El segundo ignora `plataDeHoy` porque `yaDijoSuPlata` ya es cierto dentro de su transacción. → Prueba en Task 3.
2. **Un cobrador manda `plataDeHoy` a mano.** El servidor lo ignora y el préstamo sale igual. → Prueba en Task 3.
3. **Una cuenta con saldo distinto de cero que la persona no declara** (por ejemplo, un cobro previo por Daviplata). El total del capital debe quedar igual a la suma declarada; lo que no cuadra va a «Capital sin repartir». → Prueba en Task 1.
4. **Volver a «Cargar cartera» después de contestar.** La pregunta tras la carga no vuelve a salir. → Prueba en Task 2.
5. **Préstamo sin señal.** La hoja no sale y el préstamo se encola sin `plataDeHoy`. El Inicio pregunta después. → Prueba en Task 4.

---

### Task 0: Desglosar al peso un negocio de los 50 (producción, solo lectura) — PUERTA

**Files:**
- Create (en el VPS, no en el repo): `/tmp/aud/desglose_capital.cjs`
- Modify: `~/.claude/projects/-home-keyce-Desktop-Control-Finanzas/memory/lectura_4dic_estancamiento.md` (añadir el resultado, sin nombres)

- [ ] **Step 1: Escribir el script.**
  - Conexión igual que `capmig.cjs`: `mysql2/promise`, `timezone: 'Z'` y `SET SESSION TRANSACTION READ ONLY`.
  - Toma el `organizationId` del caso de $22.878.100 que ya sale en `capmig.cjs`.
  - Lista en orden de `createdAt` cada `MovimientoCapital` del negocio, con `tipo`, `monto`, `descripcion`, `noMueveCapital`, `metodoPago` y `referenciaTipo`.
  - Suma las entradas (`capital_inicial`, `inyeccion`, `recaudo`) y resta las salidas (`desembolso`, `gasto`, `retiro`, ajustes de egreso). Excluye `noMueveCapital` y traslados.
  - Imprime cuatro cosas: lo declarado; la suma de los asientos de migración (desembolsos «(carga masiva)» y recaudos «Abono previo…») cargados después; el resto; y `Capital.saldo`.
- [ ] **Step 2: Correrlo.**

  Comando:
  `ssh root@69.62.87.141 'cd /tmp/aud && export $(grep -E "^DATABASE_URL=" /home/control-finanzas/.env | sed "s/\"//g") && node desglose_capital.cjs'`

  Pasa si **declarado + migración + resto = `Capital.saldo` al peso**, y la bajada de $13.500.000 coincide con la suma de migración.
- [ ] **Step 3: Revisar si hubo una inyección después de la carga** («la inflada» que vio Carlos) y anotarlo.
- [ ] **Step 4: Decidir si se sigue.**
  - Si no cuadra al peso, PARAR y reportar a Carlos antes del Task 1.
  - Si cuadra, anotar el resultado en la memoria y seguir.

---

### Task 1: La plata de hoy, repartida por cuenta

**Files:**
- Modify: `lib/dinero/plata-de-hoy.js`
- Test: `lib/__tests__/plata-de-hoy-por-cuenta.test.js`

**Interfaces:**
- Consumes:
  - `columnasDeCuenta(cuenta)` de `lib/capital.js:483`;
  - `getSaldosPorCuenta(prismaClient, organizationId)` de `lib/capital.js:633`, que devuelve filas `{ key, neto, tipoCuenta, … }`;
  - `esSinCuentaConocida(c)` de `lib/dinero/sin-repartir.js`.
- Produces:
  - `repartoDeLaPlata({ antes: number, cuentas: object[], dice: {cuenta: string, monto: number}[] }) → { cuenta: string, diferencia: number }[]`. Es pura. `cuenta` vale `'efectivo'`, el id de un `MetodoPago` o `'sin_repartir'`.
  - `anotarPlataDeHoyPorCuenta(tx, { organizationId, dice, usuarioId, fecha }) → Promise<{ antes: number, despues: number, asentado: number }>`.
  - `faltaTrasCarga({ netoDeLaCarga: number, contestoDespues: boolean }) → boolean`. Es pura.

- [ ] **Step 1: Escribir las pruebas que fallan.** Tres de `repartoDeLaPlata` y una de `faltaTrasCarga`.

```js
import { describe, it, expect } from 'vitest'
import { repartoDeLaPlata, faltaTrasCarga } from '@/lib/dinero/plata-de-hoy'

const cuentas = [
  { key: 'efectivo', neto: -300000, tipoCuenta: 'efectivo' },
  { key: 'nq1', neto: 50000, tipoCuenta: 'transferencia' },
  { key: 'dv1', neto: 20000, tipoCuenta: 'transferencia' },
  { key: 'sin_registrar', neto: -284000, tipoCuenta: 'sin_registrar' },
]
const antes = -514000

describe('repartoDeLaPlata', () => {
  it('cada cuenta dicha queda en lo dicho', () => {
    const r = repartoDeLaPlata({ antes, cuentas, dice: [{ cuenta: 'efectivo', monto: 800000 }, { cuenta: 'nq1', monto: 200000 }] })
    expect(r.find((x) => x.cuenta === 'efectivo').diferencia).toBe(1100000)
    expect(r.find((x) => x.cuenta === 'nq1').diferencia).toBe(150000)
  })
  it('el total del capital queda en la suma dicha; lo que no cuadra va sin repartir', () => {
    const r = repartoDeLaPlata({ antes, cuentas, dice: [{ cuenta: 'efectivo', monto: 800000 }, { cuenta: 'nq1', monto: 200000 }] })
    expect(antes + r.reduce((a, x) => a + x.diferencia, 0)).toBe(1000000)
    expect(r.find((x) => x.cuenta === 'sin_repartir').diferencia).toBe(1000000 - antes - 1100000 - 150000)
  })
  it('sin diferencia no devuelve filas', () => {
    expect(repartoDeLaPlata({ antes: 0, cuentas: [{ key: 'efectivo', neto: 0, tipoCuenta: 'efectivo' }], dice: [{ cuenta: 'efectivo', monto: 0 }] })).toEqual([])
  })
})

describe('faltaTrasCarga', () => {
  it('pregunta si la carga bajó la caja y aún no contestó después', () => {
    expect(faltaTrasCarga({ netoDeLaCarga: -500000, contestoDespues: false })).toBe(true)
    expect(faltaTrasCarga({ netoDeLaCarga: -500000, contestoDespues: true })).toBe(false)
    expect(faltaTrasCarga({ netoDeLaCarga: 0, contestoDespues: false })).toBe(false)
    expect(faltaTrasCarga({ netoDeLaCarga: 120000, contestoDespues: false })).toBe(false)
  })
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan.**

  `npx vitest run lib/__tests__/plata-de-hoy-por-cuenta.test.js` → FAIL (`repartoDeLaPlata is not a function`).
- [ ] **Step 3: Escribir `repartoDeLaPlata`.**
  - Por cada cuenta dicha: `monto − neto`, donde `neto` es el de la fila con esa `key` (0 si no existe).
  - Para `sin_repartir`: `Σdice − antes − Σ(diferencias de las dichas)`.
  - Se omiten las diferencias que dan 0 y se redondea al peso.
  - Escribir `faltaTrasCarga` como `netoDeLaCarga < 0 && !contestoDespues`.
- [ ] **Step 4: Escribir `anotarPlataDeHoyPorCuenta`.**
  - Bloquear la fila `Capital` con `FOR UPDATE` (igual que `anotarPlataDeHoy`) y leer `getSaldosPorCuenta(tx, organizationId)`.
  - Calcular `repartoDeLaPlata` y escribir un `registrarMovimientoCapital` por fila:
    - `diferencia > 0` → `tipo: 'capital_inicial'`;
    - `< 0` → `tipo: 'ajuste', direccion: 'egreso'`;
    - siempre con `...columnasDeCuenta(cuenta)` y `referenciaTipo: REF_PLATA_DE_HOY`.
  - Escribir primero las positivas, para que el modo estricto no rechace un egreso.
  - Descripción: la misma de `anotarPlataDeHoy` más « · {nombre de la cuenta}».
  - Rechazar con `Error('MONTO_INVALIDO')` si un monto es negativo o no es un número.
  - `anotarPlataDeHoy` queda tal cual, porque la usa el POST viejo.
- [ ] **Step 5: Agregar una prueba de integración con un `tx` simulado.** El mock de `$queryRaw` devuelve el saldo y `movimientoCapital.create` captura las filas. Afirmar que se escribe una fila por cuenta con `metodoPago`/`metodoPagoId` correctos y que suman `Σdice − antes`.
- [ ] **Step 6: Correr las pruebas y ver que pasan.** `npx vitest run lib/__tests__/plata-de-hoy-por-cuenta.test.js` → PASS.
- [ ] **Step 7: Commit.** `git commit -m "plata de hoy: repartida por cuenta y pregunta tras una carga"`.

---

### Task 2: La API pregunta también después de una carga

**Files:**
- Modify: `app/api/capital/plata-de-hoy/route.js`
- Modify: `components/cf/PreguntaPlataDeHoy.jsx`
- Modify: `app/(dashboard)/migrador/page.jsx:1151`, `components/carga-masiva/PasoConfirmar.jsx:112`, `app/(dashboard)/cargar-cartera/page.jsx:263`
- Test: `lib/__tests__/plata-de-hoy-tras-carga.test.js`

**Interfaces:**
- Consumes: `faltaTrasCarga`, `anotarPlataDeHoyPorCuenta` (Task 1); `esAsientoDeMigracion(mov)` de `lib/dinero/abono-previo.js:142`.
- Produces:
  - `GET /api/capital/plata-de-hoy[?desde=ISO]` → `{ falta: boolean, saldo: number, yaLaDijo: boolean }`.
  - `POST /api/capital/plata-de-hoy` con `{ cuentas: [{cuenta, monto}] }`, o con `{ monto }` como hoy (va al efectivo).
  - `<PreguntaPlataDeHoy desde?: string falta? onListo? pais? />`.

- [ ] **Step 1: Escribir las pruebas que fallan.** Leen el fuente, ancladas en código.

```js
const ruta = leer('app/api/capital/plata-de-hoy/route.js')
it('GET con ?desde suma solo los asientos de migración desde esa hora', () => {
  expect(ruta).toContain("searchParams.get('desde')")
  expect(ruta).toContain('esAsientoDeMigracion(')
  expect(ruta).toContain('faltaTrasCarga({ netoDeLaCarga')
})
it('no vuelve a preguntar si ya contestó después de la carga', () => {
  expect(ruta).toContain("referenciaTipo: REF_PLATA_DE_HOY, createdAt: { gte: desde }")
})
it('devuelve yaLaDijo', () => { expect(ruta).toMatch(/Response\.json\(\{ falta[^}]*yaLaDijo/) })
it('las tres pantallas de carga mandan desde', () => {
  expect(leer('app/(dashboard)/migrador/page.jsx')).toMatch(/<PreguntaPlataDeHoy[^>]*desde=/)
  expect(leer('components/carga-masiva/PasoConfirmar.jsx')).toMatch(/<PreguntaPlataDeHoy[^>]*desde=/)
  expect(leer('app/(dashboard)/cargar-cartera/page.jsx')).toContain('desde={sol.aprobadaAt}')
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan.** `npx vitest run lib/__tests__/plata-de-hoy-tras-carga.test.js` → FAIL.
- [ ] **Step 3: Cambiar el GET.**
  - Sin `desde`, la regla es la de hoy y la respuesta suma `yaLaDijo`.
  - Con `desde` válido:
    - `netoDeLaCarga` = suma con signo de los `movimientoCapital` del negocio con `createdAt >= desde`, `noMueveCapital: false` y `esAsientoDeMigracion(mov)` cierto (recaudo +, desembolso −);
    - `contestoDespues` = existe un movimiento con `referenciaTipo: REF_PLATA_DE_HOY, createdAt: { gte: desde }`;
    - `falta = faltaLaPlataDeHoy(...) || faltaTrasCarga(...)`.
  - Un cobrador sigue recibiendo `{ falta: false }`.
- [ ] **Step 4: Cambiar el POST.**
  - Si llega `cuentas` (un arreglo no vacío), usa `anotarPlataDeHoyPorCuenta`; la suma es el objetivo.
  - Si llega `monto` solo, usa `anotarPlataDeHoyPorCuenta` con `[{ cuenta: 'efectivo', monto }]`.
  - Valida que cada `cuenta` sea `'efectivo'` o un `MetodoPago` activo del negocio; si no, 400 «Esa cuenta no es de tu negocio».
- [ ] **Step 5: Cambiar `PreguntaPlataDeHoy`.**
  - El efectivo viene puesto y «+ Otra cuenta» abre las de `/api/metodos-pago`.
  - Se manda `cuentas`, y `desde` viaja al GET como `?desde=`.
  - Se aplican los avisos de Global Constraints (abreviado < 10.000).
  - Mensaje al terminar: «Listo: tu caja queda en {total}…».
- [ ] **Step 6: Pasar `desde` desde las tres pantallas de carga.**
  - Migrador y PasoConfirmar: `desde` = la hora en que se montó la pantalla, guardada en un `useRef(new Date().toISOString())`.
  - Cargar cartera: `desde={sol.aprobadaAt}`. La API de estado de la solicitud debe incluir `aprobadaAt`; verificar su `select`.
- [ ] **Step 7: Correr las pruebas y ver que pasan.** `npx vitest run lib/__tests__/plata-de-hoy-tras-carga.test.js lib/__tests__/detalles-cartera.test.js` → PASS. Si una prueba vieja anclaba en el texto anterior, actualizarla.
- [ ] **Step 8: Commit.**

---

### Task 3: El préstamo nuevo asienta la foto en su misma transacción

**Files:**
- Modify: `app/api/prestamos/route.js` (lectura de body; dentro de la transacción, antes del chequeo estricto en ~1200)
- Test: `lib/__tests__/prestamo-asienta-la-plata.test.js`

**Interfaces:**
- Consumes: `anotarPlataDeHoyPorCuenta`, `yaDijoSuPlata` (Task 1 / existente).
- Produces: el body de `POST /api/prestamos` acepta `plataDeHoy?: { cuentas: {cuenta: string, monto: number}[] }`.

- [ ] **Step 1: Escribir las pruebas que fallan.** Ancladas en código.

```js
const src = leer('app/api/prestamos/route.js')
it('solo el dueño, sin corrección, sin «ya estaba en la calle» y sin aprobación pendiente', () => {
  expect(src).toMatch(/const asentarPlata = rol === 'owner' && !esPendiente && !correccion && body\.yaEstabaEnLaCalle !== true && Array\.isArray\(body\.plataDeHoy\?\.cuentas\)/)
})
it('dentro de la transacción y solo si aún no la dijo', () => {
  const i = src.indexOf('if (asentarPlata && !(await yaDijoSuPlata(tx, organizationId)))')
  expect(i).toBeGreaterThan(src.indexOf('const prestamo = await prisma.$transaction'))
  expect(i).toBeLessThan(src.indexOf("throw new Error('CAPITAL_INSUFICIENTE')"))
})
it('el chequeo estricto usa el saldo después de la foto', () => {
  expect(src).toContain('saldoCap = foto.despues')
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan.**
- [ ] **Step 3: Implementar.**
  - Antes de la transacción, calcular `asentarPlata` (expresión de la prueba).
  - Dentro, justo después de leer `capRow`:
    - si `asentarPlata` y todavía no la dijo, `const foto = await anotarPlataDeHoyPorCuenta(tx, { organizationId, dice: body.plataDeHoy.cuentas, usuarioId: session.user.id, fecha })` y `saldoCap = foto.despues`;
    - `fecha` es el mismo «4 dic» que arma el POST de plata-de-hoy. Extraer ese formateo a `fechaCorta(country)` en `lib/dinero/plata-de-hoy.js` y usarlo en los dos sitios.
  - Si la llamada lanza `MONTO_INVALIDO`, responder 400 «Revisa cuánta plata tenías».
  - Un cobrador que mande `plataDeHoy` no recibe error: se ignora.
- [ ] **Step 4: Escribir la prueba de doble toque.**
  - Con un `tx` simulado donde `yaDijoSuPlata` devuelve cierto la segunda vez, verificar que `anotarPlataDeHoyPorCuenta` se llama una sola vez.
  - Si el mock del handler completo es inviable, cubrirlo con la prueba de fuente de arriba más la verificación en el espejo del Task 6.
- [ ] **Step 5: Correr las pruebas.** `npx vitest run lib/__tests__/prestamo-asienta-la-plata.test.js` → PASS. Después, `npx vitest run` completo → sin regresiones.
- [ ] **Step 6: Commit.**

---

### Task 4: La hoja al entregar y «Ya venía de antes»

**Files:**
- Create: `components/prestamos/HojaPlataDeHoy.jsx`
- Modify: `app/(dashboard)/prestamos/nuevo/page.jsx` (estado ~407–436, `cuerpoDelPrestamo` ~1248, `crearPrestamoRequest` 1290, `handleSubmit` 1433, interruptor 3038–3045, deslizador ~3903)
- Test: `lib/__tests__/hoja-plata-de-hoy.test.js`

**Interfaces:**
- Consumes: `GET /api/capital/plata-de-hoy` → `yaLaDijo` (Task 2); el campo `plataDeHoy` del body (Task 3).
- Produces: `<HojaPlataDeHoy monto={number} entrega={number} cuentaDesembolso={{metodoPago, metodoPagoId}} metodosPago={object[]} pais onEntregar={(cuentas) => void} onAhoraNo={() => void} onCerrar />`.

- [ ] **Step 1: Escribir las pruebas que fallan.** Ancladas en JSX y expresiones.

```js
const f = leer('app/(dashboard)/prestamos/nuevo/page.jsx')
const h = leer('components/prestamos/HojaPlataDeHoy.jsx')
it('la hoja sale solo al dueño, con señal, sin haber dicho la plata y sin préstamo viejo ni corrección', () => {
  expect(f).toContain('const pideLaPlata = esOwner && yaDijoLaPlata === false && !esEnCurso && !correccion && (typeof navigator === \'undefined\' || navigator.onLine)')
})
it('el interruptor dice «Ya venía de antes» y manda la marca', () => {
  expect(f).toContain('>Ya venía de antes</p>')
  expect(f).toContain('>Lo prestaste antes de usar la app.</p>')
  expect(f).toContain('...(esEnCurso && { yaEstabaEnLaCalle: true })')
  expect(f).toContain('junto="Ya había pagado algo antes"')
})
it('sin señal el préstamo se encola sin plataDeHoy', () => {
  expect(f).not.toMatch(/guardarPrestamoPendiente\([^)]*plataDeHoy/)
})
it('textos de la hoja', () => {
  for (const t of ['Antes de este préstamo, ¿cuánta plata tenías para prestar?', '>Tenías<', '>Te queda después de entregar<', '>Ahora no<', '+ Otra cuenta']) expect(h).toContain(t)
  expect(h).toContain('no te alcanza para')
  expect(h).toContain('¿Quisiste decir')
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan.**
- [ ] **Step 3: Escribir `HojaPlataDeHoy`.**
  - Hoja inferior con el mismo patrón de las hojas del repo (ver memorias `hoja_inferior_primer_cuadro` y `modal_sin_salida`): con salida, `role="dialog"`, `aria-modal`, y sin abrir otra hoja encima.
  - Filas: efectivo, la cuenta del desembolso si no es efectivo, y «+ Otra cuenta».
  - «Tenías» = Σ; «Te queda después de entregar» = Σ − `entrega`.
  - Aviso si Σ < `entrega`.
  - `MoneyInput` con `text-base` (16 px, por iOS). Diseño según `DESIGN.md`.
- [ ] **Step 4: Conectar la hoja en el formulario.**
  - Si es dueño, leer `yaLaDijo` del GET y guardarlo en `yaDijoLaPlata`.
  - Al confirmar (deslizador o botón), si `pideLaPlata`, abrir la hoja en vez de enviar:
    - «Entregar» → `crearPrestamoRequest` con `plataDeHoy: { cuentas }`;
    - «Ahora no» → enviar sin ella y `setYaDijoLaPlata(null)` para no volver a pedirla en esta sesión.
  - `crearPrestamoRequest(inyeccionPrevia, plataDeHoy)` suma `...(plataDeHoy && { plataDeHoy })`.
  - `entrega` = `entregaEnMano` (línea 430).
- [ ] **Step 5: Cambiar el interruptor** a los textos de Global Constraints y agregar `...(esEnCurso && { yaEstabaEnLaCalle: true })` a `cuerpoDelPrestamo`.
- [ ] **Step 6: Correr las pruebas.** `npx vitest run lib/__tests__/hoja-plata-de-hoy.test.js` y la suite completa → PASS.
- [ ] **Step 7: Commit.**

---

### Task 5: El arranque sin la pregunta del capital

**Files:**
- Modify: `components/onboarding/OnboardingWizard.jsx` (`handleWelcomeDone` 166, `handleBack` 211, `progressInfo` 238, `BackButton` 270, render del paso 1 ~342, `pasos` de `TraerCartera` ~388)
- Modify: `app/api/onboarding/progreso/route.js:103-110` (quitar la misión `registrar-capital`)
- Test: `lib/__tests__/arranque-sin-capital.test.js`; actualizar `wizard-barras`, `wizards-rediseno`, `onboarding-avanza` y `asistente-mas-liviano` si anclaban en el paso del capital.

- [ ] **Step 1: Escribir las pruebas que fallan.**

```js
const w = leer('components/onboarding/OnboardingWizard.jsx')
it('de «¿quién cobra?» se pasa directo a traer la cartera', () => {
  expect(w).toContain('persistStep(2, tipo)')
  expect(w).not.toContain('<WizardCapital')
})
it('quien quedó guardado en el paso 1 entra al 2', () => { expect(w).toMatch(/initialStep === 1 \? 2/) })
it('son 3 pasos', () => { expect(w).toContain('total: 3') })
it('«Volver» desde la cartera va a «¿quién cobra?»', () => { expect(w).toMatch(/step === 2\)[\s\S]{0,80}setStep\(0\)/) })
it('la guía ya no pide el capital', () => {
  expect(leer('app/api/onboarding/progreso/route.js')).not.toContain("id: 'registrar-capital'")
})
```

- [ ] **Step 2: Correr las pruebas y ver que fallan.**
- [ ] **Step 3: Implementar.**
  - No renumerar los pasos: el paso 1 queda sin usar, porque la numeración está guardada en la base.
  - El paso guardado 1 se trata como 2.
  - El progreso queda en `{ current: step === 0 ? 1 : 2, total: 3 }`.
  - Quitar la fila «Cuánto vas a prestar» de `pasos`.
  - Quitar el estado `capitalDone` y `capitalMonto` si queda huérfano.
  - Antes de borrar `WizardCapital.jsx`, correr `grep -rn "WizardCapital" app components lib`. Borrarlo solo si no lo usa nadie más.
  - Revisar que `OnboardingChecklist` y el contador «X de N hechos» no dependan del id `registrar-capital`: `grep -rn "registrar-capital"`.
- [ ] **Step 4: Correr la suite completa.** `npx vitest run` → PASS (actualizar las pruebas viejas que fijaban el paso del capital, anclándolas en el comportamiento nuevo).
- [ ] **Step 5: Commit.**

---

### Task 6: Verificación en el espejo y release

**Files:**
- Modify: `public/sw.js` (`CACHE_NAME` → `'cf-v1340'`)
- Scripts de verificación en `.auditoria/` (gitignored)

- [ ] **Step 1: Pasar los chequeos.** `npx vitest run` · `npx next build` · `node node_modules/eslint/bin/eslint.js app components` → todo en verde.
- [ ] **Step 2: Levantar el espejo.** Túnel a 3341 y `bash .auditoria/arrancar-espejo.sh` (puerto 3016).
- [ ] **Step 3: Probar el negocio nuevo de punta a punta en el espejo, a 412 px.**
  1. Registro → «¿quién cobra?» → traer cartera. **No aparece** la pregunta del capital.
  2. Cargar 2 préstamos viejos por el migrador. Sale la pregunta tras la carga. Contestar «Ahora no» o no contestar.
  3. Préstamo nuevo de $500.000: sale la hoja. Contestar efectivo $800.000 y Nequi $200.000.
  4. Comprobar en la base:
     - `Capital.saldo` = 500.000;
     - un `capital_inicial`/ajuste por cuenta, con `referenciaTipo = 'plata_de_hoy'`;
     - la caja del cobrador y la del dueño dicen lo mismo al peso;
     - «Dinero por cuenta»: efectivo 300.000 y Nequi 200.000, sin «faltan».
  5. Segundo préstamo nuevo: no sale la hoja.
  6. Pasar otro préstamo viejo por el migrador: sale «¿Cuánta plata tienes hoy?». Contestar y volver a la pantalla: no vuelve a salir.
  7. Un cobrador crea un préstamo en un negocio que no dijo su plata: no ve la hoja, y el dueño ve la pregunta en el Inicio.
  8. Caso del día sin movimiento: el Inicio de un negocio recién registrado sin préstamos muestra «En caja» $0, sin rojo y sin pregunta.
- [ ] **Step 4: Comprobar lo visible.** Capturas a 412 px y en escritorio, y `elementFromPoint` sobre «Entregar» y «Ahora no» (que no los tape la pill ni la promo).
- [ ] **Step 5: Mostrar las capturas a Carlos.** Desplegar solo con su visto bueno, por tanda: `git push origin HEAD:main`, el script de despliegue y las verificaciones de CLAUDE.md (git log en el VPS, `/login` 200, las dos instancias `cf`, `CACHE_NAME` público `cf-v1340`).
- [ ] **Step 6: Anotar en memoria.**
  - La regla: foto al primer préstamo nuevo, y la pregunta tras una carga aunque ya la haya dicho.
  - La medición pendiente: la cohorte a las 3 semanas, ~25 dic 2026.
