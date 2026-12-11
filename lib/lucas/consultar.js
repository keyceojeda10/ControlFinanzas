/* ══ LAS CONSULTAS DE LUCAS ═══════════════════════════════════════════════════
 * Una consulta del catálogo = su ruta GET con la cookie del usuario, y el JSON
 * compactado para el modelo (sin coordenadas, fotos ni ids de organización,
 * listas de máx. 30). `lookup_client` sigue con su búsqueda de siempre.
 * Plan 2026-12-04-lucas-super-empleado, Task 4. */
import { entrada } from '@/lib/lucas/catalogo'
import { llamarRuta } from '@/lib/lucas/llamar'
import { CAMPOS_DEL_REPARTO } from '@/lib/dinero/capital-base'
import { prepararArchivo } from '@/lib/lucas/archivos'
import { ensenar } from '@/lib/lucas/ensenar'
import { armarOpciones } from '@/lib/lucas/opciones'
import { resumirCobrosDeHoy } from '@/lib/lucas/cobros-de-hoy'

const FUERA = new Set(['latitud', 'longitud', 'fotoUrl', 'organizationId', 'createdAt', 'updatedAt', 'generatedAt', 'firmaUrl', 'logoUrl', 'avatarUrl'])
export const MAX_FILAS = 30
export const MAX_CARACTERES = 12000

function limpiar(v, max) {
  if (Array.isArray(v)) {
    const filas = v.slice(0, max).map((x) => limpiar(x, max))
    return v.length > max ? [...filas, `… y ${v.length - max} más`] : filas
  }
  if (v && typeof v === 'object') {
    const o = {}
    for (const [k, x] of Object.entries(v)) {
      if (FUERA.has(k) || x === null || x === undefined || x === '') continue
      o[k] = limpiar(x, max)
    }
    return o
  }
  return v
}

/* ══ LAS FECHAS, EN LA HORA DEL NEGOCIO ════════════════════════════════════════
 * Examen del 6 dic 2026: «su último pago fue ayer (5 de diciembre)»; fue el 4 a
 * las 10:08 p. m. en Bogotá. Las rutas devuelven ISO en UTC y nada se lo decía
 * al modelo: todo pago de después de las 7 p. m. caía al día siguiente.
 * Una fecha a medianoche UTC exacta es una fecha pura (un festivo, un día de
 * calendario): se deja como fecha, sin correrla al día anterior. */
const ISO = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?Z$/
const dos = (x) => String(x).padStart(2, '0')

/** Copia del JSON con las fechas-hora ISO (UTC) en la hora local «AAAA-MM-DD HH:mm». */
export function aHoraLocal(v, offsetHoras = -5) {
  if (Array.isArray(v)) return v.map((x) => aHoraLocal(x, offsetHoras))
  if (v && typeof v === 'object') {
    const o = {}
    for (const [k, x] of Object.entries(v)) o[k] = aHoraLocal(x, offsetHoras)
    return o
  }
  if (typeof v !== 'string') return v
  const m = ISO.exec(v)
  if (!m) return v
  if (m[2] === '00' && m[3] === '00' && m[4] === '00') return m[1]
  const d = new Date(Date.parse(v) + offsetHoras * 3600_000)
  if (Number.isNaN(d.getTime())) return v
  return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())} ${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}`
}

const POR = {
  buscar_prestamos: { saldo: (x) => x.saldoPendiente, mora: (x) => x.diasMora, monto: (x) => x.montoPrestado, recientes: (x) => Date.parse(x.createdAt) || 0 },
  buscar_clientes: { saldo: (x) => x.saldoPendienteTotal, mora: (x) => x.diasMoraMax },
}

/** Ordena TODA la lista (de más a menos; «nombre» alfabético) y dice cuántos hay. */
export function ordenarLista(nombre, filas, orden) {
  const criterios = POR[nombre] ?? {}
  const por = orden === 'nombre' || criterios[orden] ? orden : 'saldo'
  const ordenadas = por === 'nombre'
    ? [...filas].sort((a, b) => String(a.nombre ?? '').localeCompare(String(b.nombre ?? ''), 'es'))
    : [...filas].sort((a, b) => (Number(criterios[por]?.(b)) || 0) - (Number(criterios[por]?.(a)) || 0))
  return { total: filas.length, ordenadoPor: por, filas: ordenadas }
}

/** El JSON de una ruta, listo para el modelo. Nunca más de 12.000 caracteres. */
export function compactar(json) {
  for (const max of [MAX_FILAS, 15, 8, 4]) {
    const t = JSON.stringify(limpiar(json, max))
    if (t.length <= MAX_CARACTERES) return t
  }
  return JSON.stringify(limpiar(json, 4)).slice(0, MAX_CARACTERES)
}

/** La búsqueda de cliente de siempre (lookup_client), mudada de la ruta del chat. */
export async function buscarClienteLegado(db, orgId, buscar = '') {
  const palabras = String(buscar).trim().split(/\s+/).filter(Boolean)
  const condiciones = palabras.length > 1
    ? palabras.flatMap((p) => [{ nombre: { contains: p } }, { cedula: { contains: p } }])
    : [{ nombre: { contains: buscar } }, { cedula: { contains: buscar } }]
  const encontrados = await db.cliente.findMany({
    where: { organizationId: orgId, estado: { notIn: ['eliminado'] }, OR: condiciones },
    select: {
      id: true, nombre: true, cedula: true, telefono: true,
      prestamos: {
        where: { estado: 'activo' },
        select: { id: true, totalAPagar: true, cuotaDiaria: true, montoPrestado: true, ...CAMPOS_DEL_REPARTO, fechaInicio: true },
        orderBy: { fechaInicio: 'asc' },
      },
    },
    take: 5,
  })
  /* Con varias palabras la base busca cada una suelta: «Juan Pérez» traía
     también a Juan Camilo Rojas y Lucas preguntaba cuál. Si alguno tiene
     TODAS las palabras, solo esos. */
  const sinTilde = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const completos = palabras.length > 1
    ? encontrados.filter((c) => palabras.every((p) => sinTilde(c.nombre).includes(sinTilde(p)) || String(c.cedula ?? '').includes(p)))
    : []
  const clientes = completos.length ? completos : encontrados
  const fmt = (n) => `$${Math.round(n).toLocaleString('es-CO')}`
  if (!clientes.length) {
    const sugeridos = await db.cliente.findMany({
      where: { organizationId: orgId, estado: { notIn: ['eliminado', 'inactivo'] }, prestamos: { some: { estado: 'activo' } } },
      select: { nombre: true, cedula: true }, orderBy: { createdAt: 'desc' }, take: 3,
    })
    return `No encontré a nadie con "${buscar}". Clientes activos recientes: ${sugeridos.map((c) => `${c.nombre} (cédula: ${c.cedula})`).join(', ') || 'ninguno'}.`
  }
  return clientes.map((c) => {
    const ps = c.prestamos ?? []
    if (!ps.length) return `${c.nombre} (cédula: ${c.cedula}, sin préstamo activo) [id:${c.id}]`
    if (ps.length === 1) return `${c.nombre} (cédula: ${c.cedula}, cuota: ${fmt(ps[0].cuotaDiaria)}, saldo: ${fmt(ps[0].totalAPagar)} [pid:${ps[0].id}]) [id:${c.id}]`
    const lista = ps.map((p, i) => `(${i + 1}) cuota ${fmt(p.cuotaDiaria)}, saldo ${fmt(p.totalAPagar)} [pid:${p.id}]`).join(', ')
    return `${c.nombre} (cédula: ${c.cedula}) tiene ${ps.length} préstamos activos: ${lista} [id:${c.id}]`
  }).join(' | ')
}

/**
 * El ejecutor de consultas para el bucle.
 * @param {{ origin: string, cookie: string, orgId: string, db: object, hoy?: string, offsetHoras?: number, alNoPoder?: (input:object) => any, alArchivo?: (archivo:object) => any, puedeNivel?: (nivel:number) => Promise<boolean>, rol?: 'owner'|'cobrador', alAyuda?: (ayuda:object) => any, comoPresta?: object, alOpciones?: (o:object) => any }} ctx
 * @returns {(nombre: string, input: object) => Promise<string>}
 */
export function crearConsultor({ origin, cookie, orgId, db, hoy, alNoPoder = () => {}, alArchivo = () => {}, puedeNivel = async () => true, rol = 'owner', alAyuda = () => {}, comoPresta = null, alOpciones = () => {}, offsetHoras = -5 }) {
  return async (nombre, input) => {
    if (nombre === 'lookup_client') return buscarClienteLegado(db, orgId, input?.buscar)
    if (nombre === 'no_puedo') {
      await Promise.resolve(alNoPoder(input)).catch(() => {})
      return `Anotado. Dile en una frase que eso no lo haces tú y dónde se hace: ${input?.pantalla ?? 'en la app'}.`
    }
    if (nombre === 'ofrecer_opciones') {
      let cuentas = []
      if (input?.tipo === 'cuenta') {
        const r = await llamarRuta({ origin, cookie }, { method: 'GET', path: '/api/metodos-pago' })
        cuentas = r.status < 400 && Array.isArray(r.json) ? r.json : []
      }
      const o = armarOpciones(input ?? {}, { comoPresta, cuentas })
      if (!o.ok) return `Sin botones: ${o.error} Pregunta en texto.`
      alOpciones({ pregunta: o.pregunta, opciones: o.opciones })
      return `Listo: salen ${o.opciones.length} botones bajo tu pregunta (${o.opciones.map((x) => x.texto).join(' · ')}). Escribe SOLO la pregunta, en una frase, sin repetir las opciones.`
    }
    if (nombre === 'ensenar') {
      const r = ensenar(input ?? {}, { rol })
      if (!r.ok) return `No lo encontré: ${r.error}`
      alAyuda(r.ayuda)
      return r.texto
    }
    if (nombre === 'preparar_archivo') {
      const r = prepararArchivo(input ?? {}, { hoy })
      if (!r.ok) return `No lo armé: ${r.error}`
      // El plan lo mira la base, no el JWT (quien acaba de pagar seguiría sin poder). Misma regla que descargar.
      if (!(await puedeNivel(r.archivo.nivel))) return `«${r.archivo.titulo}» no entra en el plan del negocio. Dile en una frase que se abre subiendo de plan en Más → Mi plan.`
      alArchivo(r.archivo)
      return `Listo: dejé en el chat la tarjeta para bajar «${r.archivo.titulo}» (${r.archivo.rotulo}${r.archivo.ruta ? `, ruta ${r.archivo.ruta}` : ''}) en ${r.archivo.formato === 'excel' ? 'Excel' : 'PDF'}. Dile en una frase qué le dejaste. No escribas cifras: las trae el archivo.`
    }
    const e = entrada(nombre)
    if (!e?.llamada) return `La herramienta ${nombre} no existe.`
    const { status, json: crudo } = await llamarRuta({ origin, cookie }, e.llamada(input ?? {}, { hoy }))
    const json = aHoraLocal(crudo, offsetHoras)
    /* El plan del negocio no trae Reportes (Inicial): no es un «no puedo» suelto.
       La barrera la puso el dueño a propósito; Lucas no se la salta. */
    if (status === 403 && json?.motivo === 'plan') {
      return 'Eso sale de los Reportes, y el plan de este negocio no los trae (empiezan en el plan Básico). Dile en una frase que se abren subiendo de plan en Más → Mi plan. Si preguntó por la ganancia, dale la de ESTE MES con resumen_del_negocio y aclara que es la del mes.'
    }
    if (status >= 400) return `La consulta falló (${status}): ${json?.error ?? 'sin detalle'}`
    /* Tres listas que no se mezclan (6 dic 2026, «5 clientes» y «40 clientes»
       para la misma pregunta). Ver lib/lucas/cobros-de-hoy. */
    if (nombre === 'cobros_de_hoy') return compactar(resumirCobrosDeHoy(json))
    /* LAS LISTAS SE ORDENAN ANTES DE RECORTAR (revisión del 5 dic 2026): llegaban por
       ruta o por fecha y el modelo veía 30; «¿quién me debe más?» dijo $1.250.000
       habiendo uno de $2.364.159. */
    if ((nombre === 'buscar_prestamos' || nombre === 'buscar_clientes') && Array.isArray(json)) {
      return compactar(ordenarLista(nombre, json, input?.orden))
    }
    /* Liquidación sin forma del negocio (Task 19, medido el 5 dic): sin esta nota el
       modelo decía «el negocio cobra mes completo» por su cuenta. */
    if (nombre === 'liquidacion' && json && !json.porDefecto && json.mesCompleto && json.proporcional) {
      return `${compactar(json)}\nNOTA: este negocio no tiene una forma por defecto para liquidar: di las dos («mes completo» y «por días») y que él escoge al liquidar. No digas cuál cobra el negocio.`
    }
    return compactar(json)
  }
}
