// Plan 2026-12-04-lucas-super-empleado, Task 9: subir la cartera desde el chat.
// Por la MISMA vía que «Cargar mi cartera» (/api/carga-asesor → revisión en
// LoteFotos), que respeta todos los modos de interés. /api/carga-masiva/importar
// solo crea interés fijo (memoria carga_revisada_por_el_dueno): Lucas no lo usa.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { resumenDeCarga } from '@/lib/lucas/cartera'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const fila = (o) => ({ nombre: 'Ana Ruiz', cedula: '1033444555', telefono: '3201112233', monto: 500000, tasa: 20, frecuencia: 'diario', plazoUnidades: '30', fechaInicio: '2026-10-01', yaAbonado: 100000, _dudas: [], ...o })

describe('resumenDeCarga', () => {
  const sol = { estado: 'en_revision', archivos: [{ n: 1 }, { n: 2 }] }
  const revision = { filas: [fila({}), fila({ nombre: 'Rubén Soto', cedula: '71234567', telefono: '3124445566', monto: 300000 }), fila({ nombre: 'Elsa Mora', cedula: '52333444', telefono: '3114443322', monto: 200000, tasa: '', _dudas: [{ campo: 'tasa', texto: 'Falta la tasa' }] })], problemas: [] }
  it('cuenta clientes, plata y lo que falta completar', () => {
    expect(resumenDeCarga(revision, sol)).toMatchObject({ estado: 'en_revision', archivos: 2, clientes: 3, prestado: 1000000, paraCompletar: 1, listo: true })
  })
  it('el texto para el prompt no lleva nombres, cédulas ni teléfonos', () => {
    const { texto } = resumenDeCarga(revision, sol)
    for (const f of revision.filas) {
      expect(texto).not.toContain(f.cedula)
      expect(texto).not.toContain(f.telefono)
      expect(texto).not.toContain(f.nombre)
    }
    expect(texto).toMatch(/3 clientes/)
    expect(texto).toMatch(/tasa/)
  })
  it('dice qué archivos no dieron clientes (el CSV mal hecho)', () => {
    const r = resumenDeCarga({ filas: [fila({})], problemas: [{ n: 3, nombre: 'malo.csv', sinFilas: true, motivos: [] }, { n: 2, nombre: 'foto.png', sinFilas: false, motivos: ['borrosa'] }] }, sol)
    expect(r.sinClientes).toEqual(['malo.csv'])
    expect(r.texto).toMatch(/malo\.csv no dio clientes/)
  })
  it('mientras lee no está listo', () => {
    expect(resumenDeCarga({ filas: [] }, { estado: 'leyendo', archivos: [{ n: 1 }] })).toMatchObject({ listo: false, clientes: 0 })
  })
  it('sin carga: null', () => {
    expect(resumenDeCarga(null, null)).toBeNull()
  })
})

describe('la tarjeta y el chat', () => {
  const card = leer('components/asistente/CarteraCard.jsx')
  it('sube por /api/carga-asesor y lleva a revisar a «Cargar mi cartera»', () => {
    expect(card).toMatch(/fetch\('\/api\/carga-asesor', \{ method: 'POST'/)
    expect(card).toMatch(/href="\/cargar-cartera"/)
    expect(card).not.toMatch(/fetch\([^)]*carga-masiva/)
  })
  it('mientras lee, pregunta el estado cada 5 s y para al estar lista', () => {
    expect(card).toMatch(/\/api\/carga-asesor\?solo=estado/)
    expect(card).toMatch(/5000/)
    expect(card).toMatch(/resumen\.sinClientes/)
  })
  it('el chat adjunta fotos, Excel, CSV y PDF, varios, solo el dueño', () => {
    const chat = leer('components/asistente/AsistenteChat.jsx')
    expect(chat).toMatch(/accept="image\/\*,\.xlsx,\.xls,\.csv,\.pdf"/)
    expect(chat).toMatch(/multiple/)
    expect(chat).toMatch(/esOwner && \(/)
  })
  it('Lucas sabe de la carga en curso, en resumen', () => {
    const r = leer('app/api/asistente/route.js')
    expect(r).toMatch(/resumenDeCarga\(/)
  })
})

describe('el prompt ofrece el clip', () => {
  it('para subir la cartera, primero el clip de aquí abajo', () => {
    const src = readFileSync(resolve(__dirname, '../..', 'lib/asistente.js'), 'utf8')
    expect(src).toMatch(/con el clip de aquí abajo/)
  })
})
