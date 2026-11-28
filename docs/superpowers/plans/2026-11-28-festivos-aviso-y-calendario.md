# Festivos: aviso, víspera, calendario y botón a mano — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que la app avise cuando hoy o mañana es festivo en Colombia («Hoy no se cobra» / «Sí cobro hoy»), que los festivos se vean y se decidan desde el Calendario, y que «No cobro hoy» esté a mano en Cobros de hoy.

**Architecture:** La lista de festivos de Colombia 2026-2028 va escrita en un módulo puro que usan el navegador y el servidor. Decidir «no cobro» crea el `Festivo` de siempre (los cálculos ya lo descuentan); decidir «sí cobro» queda en una tabla nueva `FestivoRespuesta` para no volver a preguntar. El aviso se decide en el navegador (fecha de Bogotá del teléfono + la lista + lo que el negocio ya contestó), así se puede probar con un reloj falso.

**Tech Stack:** Next.js 15 App Router, JavaScript/JSX (sin TypeScript), Prisma 7 + MariaDB, Vitest, Playwright para la verificación visual.

**Spec:** `docs/superpowers/specs/2026-11-28-festivos-aviso-y-calendario-design.md`

## Global Constraints

- Sin TypeScript: después de cada tarea `npx vitest run` · `npx next build` · `npx eslint` de lo tocado.
- Pruebas que leen código: quitar comentarios antes de buscar (patrón `sinNotas` de `lib/__tests__`).
- ⚠ Roles reales: `owner`, `cobrador`, `superadmin` (no existe «administrador»). **Solo el `owner` contesta el aviso, marca o quita festivos** (como hoy `POST/DELETE /api/festivos`). El cobrador ve el aviso informativo si el día está marcado. (Corrige el diseño, que decía «dueño y administradores».)
- Si nadie contesta, se cobra normal: nunca se crea un `Festivo` sin un toque del dueño.
- Aviso y marcas de festivo de Colombia solo con `country === 'co'`; «No cobro hoy» y marcar un día en el Calendario, para todos los países.
- Fechas: «hoy» y «mañana» en hora de Bogotá (`getLocalDateStr` de `lib/i18n.js`). Un `Festivo` se guarda igual que `POST /api/festivos` hoy: `Date.UTC(año, mes, día)` (los cálculos lo normalizan con `inicioDiaColombiaFestivo`). Reutilizar esa normalización, no inventar otra.
- Multi-tenant: todo por `session.user.organizationId`.
- DESIGN.md: tokens (`--cf-gold-tint` para el aviso ámbar), radios 8/10/12/16/20, botones de 44 px, sin emojis (SVG), teléfono = fichas; no tocar la pill. Subir `CACHE_NAME` en `public/sw.js`.
- Columna/tabla nueva ⇒ SQL en `prisma/migraciones-manuales/`, aplicado a mano antes del código; `npx prisma generate`.
- Boceto aprobado: `.superpowers/brainstorm/38555-1795874820/content/festivos-v1.html`.

## Review Focus

1. **Festivo que cae en un día que el negocio ya no cobra** (domingo en `diasSinCobro`): no se pregunta ni se avisa (no hay nada que saltar). Prueba en Task 1 (`avisoDeFestivo`).
2. **Dueño contesta en un teléfono y abre otro:** no vuelve a preguntar. Prueba en Task 2 (GET devuelve la respuesta) y Task 3 (el aviso no sale con respuesta).
3. **Doble toque o dos teléfonos a la vez en «Hoy no se cobra»:** un solo `Festivo` (único por negocio y fecha) y 200 las dos veces. Prueba en Task 2.
4. **«Deshacer» después de marcar:** borra el festivo, guarda «sí cobra» y el aviso no reaparece. Prueba en Task 2.
5. **Año fuera de la lista (2029):** el aviso no sale y una prueba avisa desde el 1 oct 2028 que hay que añadir años. Prueba en Task 1.

---

### Task 1: La lista de festivos y la decisión del aviso (puro)

**Files:**
- Create: `lib/festivos-colombia.js`
- Test: `lib/__tests__/festivos-colombia.test.js`

**Interfaces:**
- Produces:
  - `FESTIVOS_COLOMBIA: { fecha: 'YYYY-MM-DD', nombre: string }[]` (54 entradas, 2026-2028, ordenadas).
  - `ANIOS_CON_FESTIVOS: number[]` = `[2026, 2027, 2028]`.
  - `festivoColombiaEn(fechaIso: string) → { fecha, nombre } | null`.
  - `avisoDeFestivo({ hoy: 'YYYY-MM-DD', pais: string, diasSinCobro: number[], marcados: string[], respondidos: string[] }) → { cuando: 'hoy'|'manana', fecha, nombre } | null`. `marcados` = fechas con `Festivo`; `respondidos` = fechas con `FestivoRespuesta`. Devuelve `hoy` si hoy es festivo de Colombia, el día se cobra (no está en `diasSinCobro` por día de la semana), no está marcado ni respondido; si no, lo mismo para mañana con `cuando: 'manana'`; si no, `null`. Solo `pais === 'co'`.
  - `proximoDiaDeCobro({ desde: 'YYYY-MM-DD', diasSinCobro: number[], festivos: string[] }) → 'YYYY-MM-DD'`: el primer día después de `desde` que no está en `diasSinCobro` ni en `festivos` (máximo 14 días de búsqueda).

- [ ] **Step 1: Pruebas que fallan**

```js
const L2026 = ['2026-01-01','2026-01-12','2026-03-23','2026-04-02','2026-04-03','2026-05-01','2026-05-18','2026-06-08','2026-06-15','2026-06-29','2026-07-20','2026-08-07','2026-08-17','2026-10-12','2026-11-02','2026-11-16','2026-12-08','2026-12-25']
const L2027 = ['2027-01-01','2027-01-11','2027-03-22','2027-03-25','2027-03-26','2027-05-01','2027-05-10','2027-05-31','2027-06-07','2027-07-05','2027-07-20','2027-08-07','2027-08-16','2027-10-18','2027-11-01','2027-11-15','2027-12-08','2027-12-25']
const L2028 = ['2028-01-01','2028-01-10','2028-03-20','2028-04-13','2028-04-14','2028-05-01','2028-05-29','2028-06-19','2028-06-26','2028-07-03','2028-07-20','2028-08-07','2028-08-21','2028-10-16','2028-11-06','2028-11-13','2028-12-08','2028-12-25']
it('los 18 de cada año, exactos', () => { for (const [y, l] of [[2026, L2026], [2027, L2027], [2028, L2028]]) expect(FESTIVOS_COLOMBIA.filter((f) => f.fecha.startsWith(String(y))).map((f) => f.fecha)).toEqual(l) })
it('cada uno tiene nombre', () => expect(festivoColombiaEn('2026-12-08')).toEqual({ fecha: '2026-12-08', nombre: 'Inmaculada Concepción' }))
it('un día normal no es festivo', () => expect(festivoColombiaEn('2026-12-09')).toBeNull())
it('aviso del mismo día', () => expect(avisoDeFestivo({ hoy: '2026-12-08', pais: 'co', diasSinCobro: [0], marcados: [], respondidos: [] })).toMatchObject({ cuando: 'hoy', fecha: '2026-12-08' }))
it('aviso la víspera', () => expect(avisoDeFestivo({ hoy: '2026-12-07', pais: 'co', diasSinCobro: [0], marcados: [], respondidos: [] })).toMatchObject({ cuando: 'manana', fecha: '2026-12-08' }))
it('ya marcado o ya respondido: no avisa', () => { expect(avisoDeFestivo({ hoy: '2026-12-08', pais: 'co', diasSinCobro: [], marcados: ['2026-12-08'], respondidos: [] })).toBeNull(); expect(avisoDeFestivo({ hoy: '2026-12-08', pais: 'co', diasSinCobro: [], marcados: [], respondidos: ['2026-12-08'] })).toBeNull() })
it('otro país: no avisa', () => expect(avisoDeFestivo({ hoy: '2026-12-08', pais: 'pa', diasSinCobro: [], marcados: [], respondidos: [] })).toBeNull())
it('festivo en un día que no se cobra: no avisa', () => expect(avisoDeFestivo({ hoy: '2027-05-01', pais: 'co', diasSinCobro: [6], marcados: [], respondidos: [] })).toBeNull()) // 1 may 2027 es sábado
it('fuera de la lista: no avisa', () => expect(avisoDeFestivo({ hoy: '2029-01-01', pais: 'co', diasSinCobro: [], marcados: [], respondidos: [] })).toBeNull())
it('⚠ avisa a tiempo de añadir años', () => { const ultimo = Math.max(...ANIOS_CON_FESTIVOS); expect(new Date() < new Date(`${ultimo}-10-01T00:00:00-05:00`), `Añade los festivos de ${ultimo + 1} a lib/festivos-colombia.js`).toBe(true) })
it('próximo día de cobro salta domingo y festivo', () => expect(proximoDiaDeCobro({ desde: '2026-12-05', diasSinCobro: [0], festivos: ['2026-12-07'] })).toBe('2026-12-08'))
```

- [ ] **Step 2:** `npx vitest run lib/__tests__/festivos-colombia.test.js` → FAIL (módulo no existe).
- [ ] **Step 3: Implementar `lib/festivos-colombia.js`.** Las fechas de arriba ya salen de la regla de la Ley 51 de 1983 (fijos; trasladables al lunes: Reyes, San José, San Pedro, Asunción, Raza, Todos los Santos, Cartagena; de Pascua: Jueves y Viernes Santo, Ascensión +39→lunes, Corpus +60→lunes, Sagrado Corazón +68→lunes). **Compararlas una a una con un calendario oficial publicado** de 2026, 2027 y 2028 (citar la fuente en el comentario de cabecera); si alguna difiere, gana el oficial y se avisa en el informe. Nombres: Año Nuevo, Día de los Reyes Magos, Día de San José, Jueves Santo, Viernes Santo, Día del Trabajo, Ascensión del Señor, Corpus Christi, Sagrado Corazón de Jesús, San Pedro y San Pablo, Día de la Independencia, Batalla de Boyacá, La Asunción de la Virgen, Día de la Raza, Todos los Santos, Independencia de Cartagena, Inmaculada Concepción, Navidad. Sin imports de servidor (lo usa el navegador). Día de la semana de una fecha ISO con `new Date(fecha + 'T12:00:00Z').getUTCDay()`.
- [ ] **Step 4:** la prueba pasa.
- [ ] **Step 5: Commit** `festivos: la lista de Colombia 2026-2028 y cuándo avisar`.

---

### Task 2: Guardar la respuesta (servidor)

**Files:**
- Modify: `prisma/schema.prisma` (modelo `FestivoRespuesta`, relación en `Organization`)
- Create: `prisma/migraciones-manuales/2026-11-28-festivo-respuesta.sql`
- Create: `lib/festivos/normalizar.js` (sacar la normalización de fecha que hoy está en `app/api/festivos/route.js` ~50-60 a una función compartida)
- Modify: `app/api/festivos/route.js` (usar la función compartida; el GET devuelve también `respuestas`)
- Create: `app/api/festivos/respuesta/route.js`
- Modify: `app/api/festivos/[id]/route.js` (al borrar, dejar respuesta «sí cobra»)
- Test: `lib/__tests__/festivos-respuesta.test.js`

**Interfaces:**
- Consumes: Task 1 `festivoColombiaEn`.
- Produces:
  - Modelo `FestivoRespuesta { id String @id @default(cuid()); organizationId String; fecha DateTime; cobra Boolean; usuarioId String?; createdAt DateTime @default(now()); @@unique([organizationId, fecha]) }`.
  - `fechaDeFestivo(fechaIso: string) → Date` en `lib/festivos/normalizar.js` (la misma `Date.UTC` de hoy).
  - `GET /api/festivos` → `{ festivos: [...como hoy], respuestas: [{ fecha: 'YYYY-MM-DD', cobra }] }` (cualquier rol del negocio).
  - `POST /api/festivos/respuesta` body `{ fecha: 'YYYY-MM-DD', cobra: boolean }`, solo `owner`: con `cobra: false` hace upsert del `Festivo` (nombre de `festivoColombiaEn` o «Día sin cobro») y de la respuesta; con `cobra: true` borra el `Festivo` de esa fecha si existe y hace upsert de la respuesta. Responde `{ ok: true, festivo: {id, fecha, nombre} | null }`. Idempotente.
  - `DELETE /api/festivos/[id]` (Deshacer) además hace upsert de `FestivoRespuesta { cobra: true }` para esa fecha.

- [ ] **Step 1: Pruebas que fallan** (prisma y sesión simulados, como `lib/__tests__/carga-asesor-api-dueno.test.js`): cobrador ⇒ 403; otra organización no se toca; `cobra:false` dos veces ⇒ un solo `Festivo` y 200 las dos; `cobra:true` sobre un día marcado ⇒ borra el festivo; DELETE ⇒ respuesta `cobra:true`; el GET devuelve `respuestas`; el nombre sale de la lista (`Inmaculada Concepción`) o «Día sin cobro»; la fecha guardada es `Date.UTC(2026, 11, 8)` (igual que el POST de siempre).
- [ ] **Step 2:** fallan.
- [ ] **Step 3:** implementar. SQL con `npx prisma migrate diff --from-schema <schema de HEAD> --to-schema prisma/schema.prisma --script` (solo leer; guardar únicamente el CREATE TABLE de `FestivoRespuesta`); `npx prisma generate`. No aplicar a ninguna base.
- [ ] **Step 4:** pasan; `npx vitest run`; `npx next build`.
- [ ] **Step 5: Commit** `festivos: la respuesta del dueño queda guardada`.

---

### Task 3: El aviso en el Inicio (mismo día y víspera)

**Files:**
- Create: `components/cf/AvisoFestivo.jsx`
- Modify: `app/(dashboard)/dashboard/page.jsx` (montarlo arriba de la hoja, antes de `PreguntaPlataDeHoy` ~1855; solo `esOwner`)
- Test: `lib/__tests__/aviso-festivo.test.js`

**Interfaces:**
- Consumes: Task 1 `avisoDeFestivo`, `getLocalDateStr`; Task 2 `GET /api/festivos`, `POST /api/festivos/respuesta`.
- Produces: `AvisoFestivo({ pais: string, diasSinCobro: number[] })`.

- [ ] **Step 1: Pruebas que fallan** (anclas en JSX y expresiones sin comentarios):
  - Textos exactos: `Hoy es festivo`, `Mañana es festivo`, `¿Tus cobradores salen hoy?`, `¿Cobras?`, botones `>Hoy no se cobra<` y `>Sí cobro hoy<` (mismo día) / `>No cobro<` y `>Sí cobro<` (víspera), y `Si no se cobra, a nadie se le cuenta atraso por hoy y sus cuotas pasan al próximo día de cobro.`
  - Decide con `avisoDeFestivo(` y `getLocalDateStr(`; se monta en el dashboard solo con `esOwner`.
  - Tras contestar, recarga el dashboard (`onListo`) y el aviso desaparece (estado local `contestado`).
  - Sin emojis; botones de 44 px.
- [ ] **Step 2:** fallan.
- [ ] **Step 3:** implementar con el estilo del boceto (tarjeta ámbar `--cf-gold-tint`, icono de calendario SVG). `diasSinCobro` del negocio sale de lo que ya carga el dashboard (buscar dónde está `org.diasSinCobro`; si no llega, añadirlo al endpoint del resumen y anotarlo en el informe).
- [ ] **Step 4:** pasan; `npx next build`.
- [ ] **Step 5: Commit** `festivos: el aviso en el Inicio, el día y la víspera`.

---

### Task 4: Cobros de hoy — «Hoy es festivo» y «No cobro hoy»

**Files:**
- Modify: `app/(dashboard)/cobros-hoy/page.jsx`
- Create: `components/cf/HoyNoSeCobra.jsx`
- Test: `lib/__tests__/cobros-hoy-festivo.test.js`

**Interfaces:**
- Consumes: Task 1 `proximoDiaDeCobro`, `festivoColombiaEn`; Task 2 `GET /api/festivos`, `POST /api/festivos/respuesta`, `DELETE /api/festivos/[id]`.
- Produces: `HoyNoSeCobra({ esOwner: boolean, diasSinCobro: number[], onCambio })`.

- [ ] **Step 1: Pruebas que fallan:**
  - Con hoy marcado: `Hoy es festivo: no se cobra` (o `Hoy no se cobra` si el día no es festivo de Colombia), `Las cuotas de hoy pasan al ` + el día de `proximoDiaDeCobro(` en palabras, y `>Deshacer<` solo con `esOwner`.
  - Sin marcar y `esOwner`: botón `>No cobro hoy<` que llama a `POST /api/festivos/respuesta` con `cobra: false`.
  - El cobrador ve el aviso pero no los botones.
- [ ] **Step 2:** fallan.
- [ ] **Step 3:** implementar arriba de la lista de cobros; tras cambiar, recargar la lista (`onCambio`).
- [ ] **Step 4:** pasan; `npx next build`.
- [ ] **Step 5: Commit** `festivos: Cobros de hoy dice si hoy no se cobra y deja marcarlo`.

---

### Task 5: Calendario — festivos marcados y decidir desde ahí

**Files:**
- Modify: `app/api/calendario/route.js` (~77-151: cada día del mes lleva `festivo: { nombre, marcado: boolean, deColombia: boolean, respuesta: boolean|null } | null`)
- Modify: `components/pantallas/CalendarioCobros.jsx` (marca en la cuadrícula ~83-110; acciones en el detalle del día)
- Modify: `public/sw.js` (`CACHE_NAME` +1)
- Test: `lib/__tests__/calendario-festivos.test.js`

**Interfaces:**
- Consumes: Task 1 `festivoColombiaEn`; Task 2 rutas.

- [ ] **Step 1: Pruebas que fallan:**
  - El API pone `festivo` en el 8 dic 2026 con `nombre: 'Inmaculada Concepción'`, `deColombia: true` solo con país `co`; un día marcado a mano lleva `marcado: true`, `deColombia: false`.
  - La celda de un festivo muestra la palabra `festivo` bajo el número; el encabezado del mes dice `N festivos`.
  - En el detalle de un festivo de Colombia sin marcar: `>No cobro este día<` y `>Sí cobro<` (solo `owner`); de un día marcado: `>Quitar día sin cobro<`; de un día normal: `>No cobro este día<` (solo `owner`). El cobrador no ve botones.
- [ ] **Step 2:** fallan.
- [ ] **Step 3:** implementar; tras cada acción, recargar el mes.
- [ ] **Step 4:** pasan; `npx vitest run`; `npx eslint` de lo tocado; `npx next build`.
- [ ] **Step 5: Commit** `festivos: el Calendario los marca y deja decidir desde ahí`.

---

### Task 6: Verificación en el espejo

**Files:** ninguno de producto (scripts en `.auditoria/`, ignorado por git).

- [ ] **Step 1:** Aplicar el SQL de Task 2 **solo en el espejo** (`prestamos_espejo`), comprobar con `SHOW CREATE TABLE FestivoRespuesta`; `npx next build`; levantar con `.auditoria/arrancar-espejo.sh`.
- [ ] **Step 2:** Playwright con JWT de mentira de un dueño `co` (solo espejo) y `serviceWorkers: 'block'`; reloj del navegador fijo con `page.clock.setFixedTime`: 7 dic 2026 10:00 (víspera) y 8 dic 2026 10:00 (mismo día). Capturas a 412 px y en PC del Inicio (aviso), Cobros de hoy (antes y después de «Hoy no se cobra», y «Deshacer»), y Calendario de diciembre (8 y 25 marcados; detalle del 8). `elementFromPoint` sobre los botones: no tapados por la pill.
- [ ] **Step 3:** Con «Hoy no se cobra» el 8 dic, comprobar en el espejo que `GET /api/cobros-hoy` de ese día ya no lo cuenta como día de cobro y que un préstamo diario no suma atraso por el 8 (contra el mismo préstamo sin festivo).
- [ ] **Step 4:** Repetir con un dueño de otro país: sin aviso y sin marcas de Colombia, pero «No cobro hoy» funciona.
- [ ] **Step 5:** Informe con capturas; arreglos solo con commits pequeños y su prueba.
