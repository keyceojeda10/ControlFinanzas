// lib/planes.js — Fuente unica de verdad para planes y limites
// TODOS los archivos deben importar de aqui en vez de hardcodear limites

export const PLANES_CONFIG = {
  test:         { nombre: 'Test',         precio: 1500,   maxClientes: 50,    maxRutas: 1,  maxUsuarios: 1,  cobradorExtra: 0,     rutaExtra: 0,     aiMensajesDia: 0,   reportesNivel: 0 },
  starter:      { nombre: 'Inicial',      precio: 39000,  maxClientes: 100,   maxRutas: 1,  maxUsuarios: 1,  cobradorExtra: 0,     rutaExtra: 0,     aiMensajesDia: 5,   reportesNivel: 0 },
  // ── BÁSICO LLEGA A LOS REPORTES (nivel 1) ──────────────────────────────
  // Decisión de negocio del dueño: es la razón para que quien está en Inicial
  // ($39.000) suba a Básico ($59.000). Sin esto los dos planes solo se
  // diferencian en el número de clientes (100 -> 450), que a mucha gente no le
  // aprieta todavía.
  //
  // Nivel 1: el resumen, los ingresos, el reporte del día y —desde ago 2026—
  // el EXCEL EN CRUDO de toda la cuenta. Ese último estaba en nivel 3
  // (Empresarial) y lo alcanzaban cinco negocios de 457; bajarlo es lo que le
  // da a Básico algo que Inicial no tiene y que se pide de verdad.
  //
  // Lo de nivel 2 (cartera por ruta, cobradores, seguros) sigue siendo de
  // Profesional en adelante — si Básico se llevara todo, no quedaría motivo
  // para subir de ahí.
  basic:        { nombre: 'Básico',       precio: 59000,  maxClientes: 450,   maxRutas: 1,  maxUsuarios: 1,  cobradorExtra: 0,     rutaExtra: 0,     aiMensajesDia: 5,   reportesNivel: 1 },
  growth:       { nombre: 'Crecimiento',  precio: 79000,  maxClientes: 1000,  maxRutas: 3,  maxUsuarios: 2,  cobradorExtra: 19000, rutaExtra: 29000, aiMensajesDia: 20,  reportesNivel: 1 },
  standard:     { nombre: 'Profesional',  precio: 119000, maxClientes: 2000,  maxRutas: 6,  maxUsuarios: 5,  cobradorExtra: 19000, rutaExtra: 29000, aiMensajesDia: 60,  reportesNivel: 2 },
  professional: { nombre: 'Empresarial',  precio: 259000, maxClientes: 10000, maxRutas: 10, maxUsuarios: 10, cobradorExtra: 19000, rutaExtra: 29000, aiMensajesDia: 200, reportesNivel: 3 },
}

/**
 * DÍAS DE PRUEBA. Son 14, no 30.
 *
 * El handoff del rediseño dice «GRATIS 30 DÍAS» y yo lo copié tal cual a la
 * pantalla de onboarding sin comprobarlo — el mismo error que con los topes
 * 20/40/100. La verdad está en app/api/auth/registro/route.js, que pone
 * `vencimiento + 14` al crear la cuenta.
 *
 * YA SE LEE DE AQUÍ. Estaba escrito a mano dos veces en la ruta de registro —una
 * para la suscripción y otra para la fecha del correo de bienvenida— y una tercera
 * en el prompt del bot de ventas, que es la copia que HABLA CON EL CLIENTE. Las
 * tres importan esta constante.
 *
 * Y ojo con la lámina T37-02 del rediseño: dice «gratis 30 días». Son 14. Prometer
 * 30 y dar 14 no es un número mal puesto — es que al cliente se le vence la prueba
 * dos semanas antes de lo que le dijimos.
 */
export const DIAS_PRUEBA = 14

/* ── LA PRUEBA DE 7 + 7 (12 oct 2026) ──
   Sigue siendo «14 días gratis» (`DIAS_PRUEBA`, lo que se promete), pero se
   arranca con 7 y los otros 7 se regalan al registrar cobros en 3 días
   distintos. Ver lib/seguimiento/prueba.js. */
export const DIAS_PRUEBA_BASE = 7
export const DIAS_COBRO_PARA_REGALO = 3
/** Cómo se dice, en tú (la app y el bot tutean). */
export const TEXTO_PRUEBA = `${DIAS_PRUEBA_BASE} días gratis, y te regalamos ${DIAS_PRUEBA - DIAS_PRUEBA_BASE} más si registras cobros ${DIAS_COBRO_PARA_REGALO} días`

export const PLANES_VALIDOS = Object.keys(PLANES_CONFIG)

/** Los que se ofrecen al registrarse, en dos grupos como el registro de julio:
 *  quien cobra solo (Inicial, Básico) y quien tiene cobradores (Crecimiento,
 *  Profesional, Empresarial). Ni `test` ni ningún plan interno. */
export const PLANES_REGISTRO_SOLO = ['starter', 'basic']
export const PLANES_REGISTRO_EQUIPO = ['growth', 'standard', 'professional']
export const PLANES_DEL_REGISTRO = [...PLANES_REGISTRO_SOLO, ...PLANES_REGISTRO_EQUIPO]

export const PLAN_NAMES = Object.fromEntries(
  Object.entries(PLANES_CONFIG).map(([k, v]) => [k, v.nombre])
)

export const LIMITES_PLAN = Object.fromEntries(
  Object.entries(PLANES_CONFIG).map(([k, v]) => [k, v.maxClientes])
)

export const LIMITES_USUARIOS = Object.fromEntries(
  Object.entries(PLANES_CONFIG).map(([k, v]) => [k, v.maxUsuarios])
)

export const LIMITES_RUTAS = Object.fromEntries(
  Object.entries(PLANES_CONFIG).map(([k, v]) => [k, v.maxRutas])
)

/* LUCAS EN TODOS LOS PLANES (Carlos, 4 dic 2026): Inicial y Básico con 5
   mensajes al día. Tiene Lucas quien tiene cupo; el cupo lo decide
   `cupoLucas` (lib/lucas/cupo.js), que además sube a 20 en la prueba. */
export function planTieneIA(plan) {
  return (PLANES_CONFIG[plan]?.aiMensajesDia ?? 0) > 0
}

export function planTieneFotos(plan) {
  return ['growth', 'standard', 'professional'].includes(plan)
}

/* El reporte de la cédula en OTROS negocios de la plataforma. Lo del propio
   negocio lo ve todo plan: son sus datos. */
export const PLANES_VEN_OTROS_NEGOCIOS = ['standard', 'professional']
export function planVeOtrosNegocios(plan) {
  return PLANES_VEN_OTROS_NEGOCIOS.includes(plan)
}

export function nivelReportes(plan) {
  return PLANES_CONFIG[plan]?.reportesNivel ?? 0
}

// Precios por pais (moneda local). Paises con USD comparten tabla.
// Derivados de COP -> USD -> moneda local, redondeados a numeros limpios.
export const PRECIOS_PAIS = {
  co: { test: 1500, starter: 39000, basic: 59000, growth: 79000, standard: 119000, professional: 259000, cobradorExtra: 19000, rutaExtra: 29000 },
  mx: { starter: 179, basic: 279, growth: 379, standard: 559, professional: 1199, cobradorExtra: 99, rutaExtra: 139 },
  pe: { starter: 35, basic: 55, growth: 75, standard: 110, professional: 240, cobradorExtra: 19, rutaExtra: 27 },
  ec: { starter: 9, basic: 14, growth: 19, standard: 28, professional: 62, cobradorExtra: 5, rutaExtra: 7 },
  do: { starter: 550, basic: 850, growth: 1150, standard: 1700, professional: 3750, cobradorExtra: 300, rutaExtra: 425 },
  ve: { starter: 9, basic: 14, growth: 19, standard: 28, professional: 62, cobradorExtra: 5, rutaExtra: 7 },
  hn: { starter: 225, basic: 350, growth: 475, standard: 700, professional: 1550, cobradorExtra: 125, rutaExtra: 175 },
  gt: { starter: 70, basic: 110, growth: 150, standard: 220, professional: 480, cobradorExtra: 39, rutaExtra: 55 },
  sv: { starter: 9, basic: 14, growth: 19, standard: 28, professional: 62, cobradorExtra: 5, rutaExtra: 7 },
  ni: { starter: 340, basic: 520, growth: 700, standard: 1050, professional: 2300, cobradorExtra: 185, rutaExtra: 260 },
  cr: { starter: 4500, basic: 7000, growth: 9500, standard: 14000, professional: 31500, cobradorExtra: 2500, rutaExtra: 3500 },
  pa: { starter: 9, basic: 14, growth: 19, standard: 28, professional: 62, cobradorExtra: 5, rutaExtra: 7 },
  us: { starter: 9, basic: 14, growth: 19, standard: 28, professional: 62, cobradorExtra: 5, rutaExtra: 7 },
  /* ── EL CONO SUR ──
     Misma base que el resto: ~9 USD el starter, ~62 el professional, y de ahí
     a moneda local redondeando a cifras limpias.

     ⚠ Argentina lleva inflación alta, así que estos números envejecen: el
     equivalente en dólares hay que revisarlo cada pocos meses. Si el peso se
     devalúa y nadie toca esta tabla, el plan se regala. */
  ar: { starter: 12000, basic: 19000, growth: 25000, standard: 37000, professional: 82000, cobradorExtra: 6500, rutaExtra: 9000 },
  cl: { starter: 8500, basic: 13500, growth: 18000, standard: 26500, professional: 59000, cobradorExtra: 4700, rutaExtra: 6600 },
  bo: { starter: 62, basic: 97, growth: 131, standard: 193, professional: 428, cobradorExtra: 35, rutaExtra: 48 },
  py: { starter: 68000, basic: 106000, growth: 144000, standard: 212000, professional: 470000, cobradorExtra: 38000, rutaExtra: 53000 },
  uy: { starter: 370, basic: 580, growth: 780, standard: 1150, professional: 2550, cobradorExtra: 205, rutaExtra: 290 },
}

export function getPrecioPlan(plan, country = 'co') {
  const precios = PRECIOS_PAIS[country] || PRECIOS_PAIS.co
  return precios[plan] ?? PRECIOS_PAIS.co[plan] ?? 0
}

export function getPrecioCobradorExtra(country = 'co') {
  return (PRECIOS_PAIS[country] || PRECIOS_PAIS.co).cobradorExtra
}

export function getPrecioRutaExtra(country = 'co') {
  return (PRECIOS_PAIS[country] || PRECIOS_PAIS.co).rutaExtra
}

/* ══ LOS CUPOS: PLAN + REGALADOS + ADICIONALES ══════════════════════════════
 *
 * El cupo de usuarios y rutas se calculaba en SIETE sitios con la misma suma
 * escrita a mano (`maxUsuarios + cobradoresExtra`). Al añadir los adicionales
 * pagados, un sitio que se quedara sin sumarlos le cobraría al negocio un
 * cobrador que la pantalla de «Nuevo cobrador» no le deja crear. Por eso la
 * suma vive aquí y los siete la importan.
 *
 * · `cobradoresExtra` / `rutasExtra` / `clientesExtra`: los REGALA el panel.
 * · `cobradoresAdicionales` / `rutasAdicionales`: los PAGA el negocio con su
 *   plan. Solo cuentan en un plan que los admite (Crecimiento en adelante): es
 *   la misma regla que decide si se cobran (`precioAdicionales`), así que nunca
 *   se cobra uno que no se pueda usar ni se usa uno que no se cobre. */

/** ¿El plan admite cobradores y rutas adicionales pagados? */
export function admiteAdicionales(plan) {
  return (PLANES_CONFIG[plan]?.cobradorExtra ?? 0) > 0
}

/** Los campos de `Organization` que necesita `cuposDe`. */
export const selectCupos = {
  plan: true,
  cobradoresExtra: true,
  rutasExtra: true,
  clientesExtra: true,
  cobradoresAdicionales: true,
  rutasAdicionales: true,
}

/**
 * El cupo de un negocio. `plan` es el que manda los límites (el de la
 * suscripción o `org.plan`); si no se da, `org.plan`.
 *
 * @returns {{ usuarios: number, rutas: number, clientes: number }}
 */
export function cuposDe(org, plan = org?.plan) {
  const config = PLANES_CONFIG[plan] || PLANES_CONFIG.starter
  const pagados = admiteAdicionales(plan)
  return {
    usuarios: config.maxUsuarios + (org?.cobradoresExtra ?? 0) + (pagados ? (org?.cobradoresAdicionales ?? 0) : 0),
    rutas:    config.maxRutas    + (org?.rutasExtra ?? 0)      + (pagados ? (org?.rutasAdicionales ?? 0) : 0),
    clientes: config.maxClientes + (org?.clientesExtra ?? 0),
  }
}

/**
 * Lo que va en cada escritura que CAMBIA el plan de un negocio: pasar a uno
 * que no admite adicionales los pone en cero. Si no, quedaban en la columna y
 * volver a subir de plan meses después los traía al cobro sin que nadie los
 * pidiera (revisión del 24 sep 2026). Se extiende en el `data` del update.
 */
export function adicionalesAlCambiarA(plan) {
  return admiteAdicionales(plan) ? {} : { cobradoresAdicionales: 0, rutasAdicionales: 0 }
}
