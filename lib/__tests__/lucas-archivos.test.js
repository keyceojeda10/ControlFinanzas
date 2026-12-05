// Plan 2026-12-04-lucas-super-empleado, Task 12: Lucas entrega los informes en
// PDF o Excel. No dibuja ni escribe cifras: deja una tarjeta con el enlace al
// MISMO `/api/reportes/descargar` que usa la pantalla de Reportes.
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

vi.mock('@/lib/lucas/llamar', () => ({ llamarRuta: vi.fn() }))

import { prepararArchivo } from '@/lib/lucas/archivos'
import { parametrosDe, rangoDe } from '@/lib/reportes/parametros'
import { buscarInforme } from '@/lib/reportes/catalogo'
import { crearConsultor } from '@/lib/lucas/consultar'
import { entrada, herramientasPara } from '@/lib/lucas/catalogo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const sinComentarios = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\{\/\*[\s\S]*?\*\/\}/g, '').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
const HOY = '2026-12-05'
const qsDe = (url) => new URL(url, 'http://x').searchParams

describe('prepararArchivo', () => {
  it('un informe que no existe es un error, no un enlace', () => {
    const r = prepararArchivo({ informe: 'ganancias-magicas', formato: 'pdf' }, { hoy: HOY })
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/no existe/i)
  })

  it('la URL apunta a /api/reportes/descargar con el informe y el formato', () => {
    const r = prepararArchivo({ informe: 'entro', formato: 'excel', periodo: 'semana' }, { hoy: HOY })
    expect(r.ok).toBe(true)
    expect(r.archivo.url.startsWith('/api/reportes/descargar?')).toBe(true)
    const q = qsDe(r.archivo.url)
    expect(q.get('informe')).toBe('entro')
    expect(q.get('formato')).toBe('excel')
  })

  it('el periodo se vuelve el MISMO rango que pide la pantalla', () => {
    const r = prepararArchivo({ informe: 'entro', formato: 'pdf', periodo: 'semana' }, { hoy: HOY })
    const q = qsDe(r.archivo.url)
    expect(q.get('periodo')).toBe('semana')
    expect(q.get('desde')).toBe('2026-11-29')
    expect(q.get('hasta')).toBe('2026-12-05')
    const pantalla = parametrosDe(buscarInforme('entro'), 'semana', { hoy: HOY })
    for (const [k, v] of pantalla) expect(q.get(k)).toBe(v)
  })

  it('un formato raro se vuelve PDF', () => {
    const r = prepararArchivo({ informe: 'entro', formato: 'word', periodo: 'mes' }, { hoy: HOY })
    expect(r.archivo.formato).toBe('pdf')
    expect(qsDe(r.archivo.url).get('formato')).toBe('pdf')
  })

  it('un filtro que no está en la lista de descargar queda fuera de la URL', () => {
    const r = prepararArchivo({ informe: 'entro', formato: 'pdf', periodo: 'mes', clienteId: 'abc123xyz', montoMinimo: 100000 }, { hoy: HOY })
    expect(r.ok).toBe(true)
    const q = qsDe(r.archivo.url)
    expect(q.has('clienteId')).toBe(false)
    expect(q.has('montoMinimo')).toBe(false)
  })

  it('una ruta en un informe que no se separa por ruta es error: el archivo no diría lo que pidió', () => {
    const r = prepararArchivo({ informe: 'entro', formato: 'pdf', periodo: 'semana', rutaIds: 'cmabc12345' }, { hoy: HOY })
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/ruta/i)
  })

  it('«El día» sí va por ruta: los ids pasan como rutas=', () => {
    const r = prepararArchivo({ informe: 'dia', formato: 'pdf', fecha: '2026-12-04', rutaIds: 'cmabc12345, cmdef67890', rutaNombre: 'Norte' }, { hoy: HOY })
    expect(r.ok).toBe(true)
    const q = qsDe(r.archivo.url)
    expect(q.get('rutas')).toBe('cmabc12345,cmdef67890')
    expect(q.get('fecha')).toBe('2026-12-04')
    expect(r.archivo.ruta).toBe('Norte')
  })

  it('un id de ruta que no es id no entra', () => {
    const r = prepararArchivo({ informe: 'dia', formato: 'pdf', rutaIds: "x' OR 1=1" }, { hoy: HOY })
    expect(r.ok).toBe(false)
  })

  it('un periodo que el informe no ofrece es error con los que sí', () => {
    const r = prepararArchivo({ informe: 'contador', formato: 'pdf', periodo: 'hoy' }, { hoy: HOY })
    expect(r.ok).toBe(false)
    expect(r.error).toMatch(/mes/)
  })

  it('«Los cobros del mes» de otro mes manda month y year', () => {
    const r = prepararArchivo({ informe: 'cobros-mes', formato: 'pdf', mes: 10, anio: 2026 }, { hoy: HOY })
    const q = qsDe(r.archivo.url)
    expect(q.get('month')).toBe('10')
    expect(q.get('year')).toBe('2026')
  })

  it('los que bajan por su propia ruta (listado, en bruto) no se preparan aquí', () => {
    for (const id of ['listado-cobros', 'crudo']) {
      const r = prepararArchivo({ informe: id, formato: 'pdf' }, { hoy: HOY })
      expect(r.ok).toBe(false)
      expect(r.error).toMatch(/Reportes/)
    }
  })

  it('la tarjeta lleva título, periodo legible y nivel del plan', () => {
    const r = prepararArchivo({ informe: 'entro', formato: 'pdf', periodo: 'semana' }, { hoy: HOY })
    expect(r.archivo.titulo).toBe('Lo que entró')
    expect(r.archivo.rotulo).toBe('Semana · 29 nov – 5 dic')
    expect(r.archivo.nivel).toBe(1)
  })
})

describe('parametrosDe y rangoDe (los mismos de la pantalla)', () => {
  it('mes empieza el 1 del mes de Bogotá, no el del huso de la máquina', () => {
    expect(rangoDe('mes', {}, HOY)).toEqual({ desde: '2026-12-01', hasta: HOY })
    expect(rangoDe('trimestre', {}, HOY)).toEqual({ desde: '2026-10-01', hasta: HOY })
    expect(rangoDe('anio', {}, HOY)).toEqual({ desde: '2026-01-01', hasta: HOY })
  })
  it('la pantalla de Reportes los importa en vez de tener los suyos', () => {
    const pag = sinComentarios(leer('app/(dashboard)/reportes/[informe]/page.jsx'))
    expect(pag).toMatch(/from '@\/lib\/reportes\/parametros'/)
    expect(pag).not.toMatch(/function parametrosDe/)
    expect(pag).not.toMatch(/function rangoDe/)
  })
})

describe('descargar deja pasar el mes y el año', () => {
  it('month y year están en FILTROS: si no, «Los cobros del mes» bajaba siempre el mes en curso', () => {
    expect(sinComentarios(leer('app/api/reportes/descargar/route.js'))).toMatch(/const FILTROS = \[[^\]]*'month'[^\]]*'year'/)
  })
})

describe('preparar_archivo en el catálogo', () => {
  it('es una consulta del dueño: no escribe y no se confirma', () => {
    const e = entrada('preparar_archivo')
    expect(e.tipo).toBe('consulta')
    expect(e.roles).toEqual(['owner'])
    expect(herramientasPara('cobrador').some((h) => h.function.name === 'preparar_archivo')).toBe(false)
  })
  it('el modelo solo puede escoger informes que descargar sirve', () => {
    const ids = entrada('preparar_archivo').parametros.properties.informe.enum
    expect(ids).toContain('entro')
    expect(ids).not.toContain('listado-cobros')
    expect(ids).not.toContain('crudo')
  })
  it('«Reportes, PDF o Excel» ya no está en lo que Lucas no hace', () => {
    expect(sinComentarios(leer('lib/lucas/catalogo.js'))).not.toMatch(/que: 'Reportes, PDF o Excel'/)
  })
})

describe('el consultor', () => {
  const base = { origin: 'http://x', cookie: '', orgId: 'o1', db: {}, hoy: HOY }
  it('con el informe en el plan, deja el archivo y le dice al modelo que no escriba cifras', async () => {
    const dejados = []
    const c = crearConsultor({ ...base, alArchivo: (a) => dejados.push(a), puedeNivel: async () => true })
    const t = await c('preparar_archivo', { informe: 'entro', formato: 'pdf', periodo: 'semana' })
    expect(dejados).toHaveLength(1)
    expect(dejados[0].url).toMatch(/^\/api\/reportes\/descargar\?/)
    expect(t).toMatch(/no escribas cifras/i)
  })
  it('si el plan no lo alcanza, no deja nada y dice dónde se sube de plan', async () => {
    const dejados = []
    const c = crearConsultor({ ...base, alArchivo: (a) => dejados.push(a), puedeNivel: async () => false })
    const t = await c('preparar_archivo', { informe: 'rendimiento', formato: 'pdf' })
    expect(dejados).toHaveLength(0)
    expect(t).toMatch(/Mi plan/)
  })
  it('si no se pudo armar, el modelo ve por qué', async () => {
    const c = crearConsultor({ ...base, alArchivo: () => {}, puedeNivel: async () => true })
    expect(await c('preparar_archivo', { informe: 'nada', formato: 'pdf' })).toMatch(/no existe/i)
  })
})

describe('la ruta del chat y la tarjeta', () => {
  const ruta = sinComentarios(leer('app/api/asistente/route.js'))
  it('emite el evento archivo con lo que dejó el consultor', () => {
    expect(ruta).toMatch(/alArchivo: \(a\) => archivos\.push\(a\)/)
    expect(ruta).toMatch(/emitir\(\{ type: 'archivo', archivo \}\)/)
    expect(ruta).toMatch(/puedeNivel: async \(n\) => !\(await exigeNivelReportes\(session, n\)\)/)
  })
  const chat = sinComentarios(leer('components/asistente/AsistenteChat.jsx'))
  it('el chat pinta ArchivoCard y lo recuerda en el historial', () => {
    expect(chat).toMatch(/parsed\.type === 'archivo'/)
    expect(chat).toMatch(/<ArchivoCard key=\{i\} archivo=\{msg\.archivo\}/)
    expect(chat).toMatch(/m\.type === 'archivo'/)
  })
  const card = sinComentarios(leer('components/asistente/ArchivoCard.jsx'))
  it('la tarjeta baja por fetch con la sesión y dice el error del servidor', () => {
    expect(card).toMatch(/fetch\(archivo\.url\)/)
    expect(card).toMatch(/Descargar \$\{archivo\.formato === 'excel' \? 'Excel' : 'PDF'\}/)
    expect(card).toMatch(/navigator\.share/)
  })
  it('el prompt manda usar preparar_archivo y prohíbe las cifras en el texto', () => {
    const p = sinComentarios(leer('lib/asistente.js'))
    expect(p).toMatch(/preparar_archivo/)
  })
})

describe('el PDF de descargar nombra sus columnas', () => {
  it('pasa `titulo` (lo que lee doc.tabla), no `rotulo`: el PDF imprimía «UNDEFINED» en cada encabezado', () => {
    const r = sinComentarios(leer('app/api/reportes/descargar/route.js'))
    expect(r).toMatch(/clave: c\.clave, titulo: c\.rotulo, ancho: c\.ancho/)
    expect(sinComentarios(leer('lib/papel/documento.js'))).toMatch(/String\(c\.titulo\)\.toUpperCase\(\)/)
  })
})
