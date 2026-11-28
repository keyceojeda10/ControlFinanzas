# Festivos: el aviso, el calendario y el botón a mano

28 nov 2026 · Control Finanzas (Next.js 15 App Router, JS/JSX, Prisma 7, MariaDB)

## Por qué

Carlos: *«ubicar bien un botón para que sea fácil marcar cuando es festivo; sería
genial que saltara como recomendación para saltar los cobros cuando es festivo…
primero solo en Colombia».*

Hoy la app ya sabe de festivos (`Festivo`, por negocio) y todos los cálculos los
descuentan (lo que toca, mora, caja, próximo cobro: `lib/dias-sin-cobro.js`,
`lib/calendario-cobros.js`, `lib/caja/stats-dia.js`…). Pero solo se marcan a mano,
escondidos en Configuración (`components/ui/FestivosManager.jsx`): 18 negocios en
toda la historia, 25 festivos.

Medido (solo lectura, 28 nov): en los festivos del 2 y 16 nov se cobró menos de la
mitad (363 y 316 pagos frente a ~765 un lunes normal), pero 32-33 de ~45 negocios
salieron a cobrar. El 16 nov solo UNO lo marcó: para los demás, quien no pagó ese
día quedó como atrasado.

## Qué se quiere

1. **El aviso el mismo día.** Si hoy es festivo en Colombia y nadie ha contestado,
   arriba del Inicio: «Hoy es festivo · <nombre>. ¿Tus cobradores salen hoy?» con
   **«Hoy no se cobra»** y **«Sí cobro hoy»**, y la línea «Si no se cobra, a nadie
   se le cuenta atraso por hoy y sus cuotas pasan al próximo día de cobro».
2. **El aviso la víspera** (pedido por Carlos): el día anterior, en el Inicio,
   «Mañana <día> es festivo · <nombre>. ¿Cobras?» con los mismos dos botones.
3. **Cobros de hoy:** con el festivo marcado, arriba «Hoy es festivo: no se cobra.
   Las cuotas de hoy pasan al <próximo día>» con **«Deshacer»**. En un día
   cualquiera, el botón manual **«No cobro hoy»**, sin ir a Configuración.
4. **Calendario** (`/calendario`, `components/pantallas/CalendarioCobros.jsx`): los
   festivos de Colombia salen marcados en la cuadrícula del mes con su nombre; al
   tocar uno, «No cobro este día» / «Sí cobro». Cualquier otro día se puede marcar
   como día sin cobro desde ahí.
5. **Los festivos van escritos en la app** para 2026, 2027 y 2028 (decisión de
   Carlos: nada de servicios externos), con su nombre.

Boceto aprobado: `.superpowers/brainstorm/38555-1795874820/content/festivos-v1.html`
(tres teléfonos: Inicio, Cobros de hoy, Calendario).

### No objetivos
- Festivos de otros países (siguen a mano en Configuración, como hoy).
- Cambiar cómo los cálculos tratan un `Festivo` (ya funcionan).
- Tocar la barra de navegación (la pill).

### Anti-objetivos
- **Si nadie contesta, se cobra normal** (decisión de Carlos, opción a): la app
  nunca salta un día de cobro sin que alguien lo diga.
- Que el aviso vuelva a preguntar algo ya contestado (en otro teléfono o al recargar).
- Que un cobrador decida por todo el negocio.

## Cómo queda

- **La lista:** `lib/festivos-colombia.js` exporta los festivos de 2026-2028
  (`{ fecha: 'YYYY-MM-DD', nombre }`) y `festivoColombiaEn(fechaISO) → { fecha, nombre } | null`.
  Se generan con la regla de la Ley 51 de 1983 (fijos, trasladables al lunes y los
  de Pascua) y **se comparan uno a uno con un calendario oficial publicado**; la lista
  queda escrita (no se calcula en tiempo de ejecución). Una prueba fija los 18 de cada
  año y avisa si se pide un año fuera de la lista.
- **Responder:** «No cobro» crea el `Festivo` de siempre (mismo formato de fecha que
  `POST /api/festivos`, con el nombre). «Sí cobro» se guarda en el servidor
  (tabla nueva `FestivoRespuesta { organizationId, fecha, cobra, usuarioId, createdAt }`,
  única por negocio y fecha) para no volver a preguntar. «Deshacer» borra el festivo.
  Columna nueva ⇒ SQL a mano antes del código.
- **Quién:** contestan el dueño y los administradores (hoy `POST /api/festivos` solo
  deja al dueño: se amplía a admin). El cobrador no ve los botones; ve el aviso de
  «Hoy es festivo: no se cobra» si se marcó.
- **Solo Colombia:** el aviso y las marcas del calendario salen solo si
  `session.user.country === 'co'`. El botón «No cobro hoy» y marcar un día en el
  calendario sirven para todos los países.
- **Día de hoy y víspera en hora de Bogotá** (`getLocalDateStr`, ver
  `fechas_un_solo_calendario`).
- Diseño: tokens de `DESIGN.md`, el aviso en ámbar (`--cf-gold-tint`), sin emojis
  (icono de calendario en SVG), botones de 44 px, teléfono = fichas.
- Subir `CACHE_NAME`.

## Enfoques considerados

1. **Lista escrita en la app (ELEGIDO por Carlos):** sin dependencias; hay que
   añadir años nuevos antes de 2029 (la prueba avisa).
2. Calcularlos en tiempo de ejecución con la regla: sirve para siempre, pero un
   error en la regla mueve cobros reales sin que nadie lo vea; la lista escrita y
   comparada contra el calendario oficial es más fácil de revisar.
3. Pedirlos a un servicio de internet: descartado por Carlos.

## Lo que queda al constructor
- Dónde exactamente va el aviso en el Inicio (arriba de la hoja) y su orden frente
  a otros avisos (`PreguntaPlataDeHoy`, etc.).
- La forma de la API para la respuesta (puede ser una ruta nueva
  `POST /api/festivos/respuesta`).
- Cómo se ve la marca del festivo en la cuadrícula del calendario dentro de las
  escalas de `DESIGN.md`.
