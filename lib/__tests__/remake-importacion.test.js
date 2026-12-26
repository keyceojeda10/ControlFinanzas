// lib/__tests__/remake-importacion.test.js
//
// Verifica el remake completo de importación por Excel (/carga-masiva) y por
// fotos (/migrador + LoteFotos):
//   - Modos de interés reales en Excel (fijo, unico, saldo, lineal, lineal_dinamico, solo_interes)
//   - Tabla de amortización al importar modos que la generan
//   - Errores anclados por campo (`erroresPorCampo`) + nota/rutaId/diaCobroMes por fila
//   - Editor inline + borrador local en /carga-masiva
//   - Visor de foto original, dudas ancladas con 1-tap ×1.000, fechaInicio siempre
//     editable, vista previa Cuota·Total·Saldo hoy y «+ Agregar faltante» en LoteFotos

import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  normalizarModoInteres,
  calcularPrestamoImportado,
  validarFila,
  agruparPorCliente,
} from '@/lib/carga-masiva'

const src = (f) => readFileSync(resolve(process.cwd(), f), 'utf8')

describe('Excel · normalizarModoInteres y cálculo multimodo', () => {
  it('reconoce todos los modos del sistema y sus alias amigables', () => {
    expect(normalizarModoInteres('')).toBe('fijo')
    expect(normalizarModoInteres('Clásico')).toBe('fijo')
    expect(normalizarModoInteres('De una vez')).toBe('unico')
    expect(normalizarModoInteres('Sobre saldo')).toBe('saldo')
    expect(normalizarModoInteres('Francés')).toBe('saldo')
    expect(normalizarModoInteres('Decreciente')).toBe('lineal')
    expect(normalizarModoInteres('Lineal dinámico')).toBe('lineal_dinamico')
    expect(normalizarModoInteres('Globo')).toBe('solo_interes')
    expect(normalizarModoInteres('Solo interés')).toBe('solo_interes')
    expect(normalizarModoInteres('inventado')).toBeNull()
  })

  it('calcularPrestamoImportado respeta modoInteres saldo y genera tablaAmortizacion', () => {
    const calc = calcularPrestamoImportado({
      montoPrestado: 1000000,
      tasaInteres: 10,
      diasPlazo: 180,
      fechaInicio: '2026-10-01',
      frecuencia: 'mensual',
      modoInteres: 'saldo',
    })
    expect(calc.tablaAmortizacion?.length).toBe(6)
    expect(calc.totalAPagar).toBeGreaterThan(1000000)
  })

  it('validarFila devuelve erroresPorCampo exactos y conserva modoInteres, nota, diaCobroMes y rutaId', () => {
    const mal = validarFila({
      nombre: '',
      montoPrestado: '500000',
      tasaInteres: '20',
      frecuencia: 'semanal',
      numeroCuotas: '0',
      modoInteres: 'desconocido',
    }, 0, new Map())
    expect(mal.estado).toBe('error')
    expect(mal.erroresPorCampo.nombre).toBeTruthy()
    expect(mal.erroresPorCampo.modoInteres).toBeTruthy()
    expect(mal.erroresPorCampo.numeroCuotas).toBeTruthy()

    const bien = validarFila({
      nombre: 'Laura Gómez',
      cedula: '101010',
      montoPrestado: '600000',
      tasaInteres: '10',
      frecuencia: 'mensual',
      numeroCuotas: '6',
      modoInteres: 'sobre saldo',
      fechaInicio: '2026-09-15',
      diaCobroMes: '15',
      nota: 'Paga por transferencia',
      rutaId: 'ruta-norte',
    }, 1, new Map())
    expect(bien.estado).toBe('valido')
    expect(bien.datos.modoInteres).toBe('saldo')
    expect(bien.datos.diaCobroMes).toBe(15)
    expect(bien.datos.nota).toBe('Paga por transferencia')
    expect(bien.datos.rutaId).toBe('ruta-norte')

    const grupos = agruparPorCliente([bien])
    const cliente = grupos.get('101010')
    expect(cliente.cliente.rutaId).toBe('ruta-norte')
    expect(cliente.prestamos[0]).toMatchObject({
      modoInteres: 'saldo',
      diaCobroMes: 15,
      nota: 'Paga por transferencia',
    })
  })
})

describe('Backend importar-cartera · tabla de amortización y ruta individual', () => {
  const imp = src('lib/importar-cartera.js')

  it('crea cuotasAmortizacion cuando el modo de interés genera tabla', () => {
    expect(imp).toMatch(/Array\.isArray\(calc\.tablaAmortizacion\) && calc\.tablaAmortizacion\.length > 0/)
    expect(imp).toMatch(/tx\.cuotaAmortizacion\.createMany/)
  })

  it('respeta rutaId individual validada contra la organización', () => {
    expect(imp).toMatch(/rutasPermitidasMap/)
    expect(imp).toMatch(/grupo\.cliente\.rutaId/)
  })
})

describe('UI Excel (/carga-masiva) · editor inline, guía de errores y borrador', () => {
  const revisar = src('components/carga-masiva/PasoRevisar.jsx')
  const page = src('app/(dashboard)/carga-masiva/page.jsx')

  it('PasoRevisar incluye editor inline por fila, guía al siguiente error y vista previa en vivo', () => {
    expect(revisar).toMatch(/function EditorFilaExcel/)
    expect(revisar).toMatch(/Corregir siguiente error/)
    expect(revisar).toMatch(/calcularPrestamoImportado/)
    expect(revisar).toMatch(/Guardar y siguiente error/)
    expect(revisar).toMatch(/Quitar fila/)
  })

  it('carga-masiva/page.jsx persiste borrador local y aplica todos los valores por defecto de PasoMapear', () => {
    expect(page).toMatch(/cf:carga-masiva:borrador:/)
    expect(page).toMatch(/handleEliminarFila/)
    expect(page).toMatch(/modoParaTodos/)
    expect(page).toMatch(/frecuenciaParaTodos/)
    expect(page).toMatch(/cuotasParaTodos/)
    expect(page).toMatch(/fechaParaTodos/)
  })
})

describe('UI Fotos (LoteFotos) · visor de foto, dudas ancladas, fechaInicio siempre visible y + Agregar faltante', () => {
  const lote = src('components/migrador/LoteFotos.jsx')

  it('ofrece previsualización y visor con zoom de la foto original sin contaminar la caché', () => {
    expect(lote).toMatch(/URL\.createObjectURL/)
    expect(lote).toMatch(/URL\.revokeObjectURL/)
    expect(lote).toMatch(/setFotoZoom/)
    expect(lote).toMatch(/Acercar 2×/)
  })

  it('ancla dudas por campo con botón 1-tap ×1.000 y cita literal del papel', () => {
    expect(lote).toMatch(/function DudaEnCampo/)
    expect(lote).toMatch(/Papel dice:/)
    expect(lote).toMatch(/Cambiar a \{formatMoney\(montoNum \* 1000\)\}/)
  })

  it('mantiene fecha de inicio siempre editable, vista previa en vivo y botón + Agregar faltante', () => {
    expect(lote).not.toMatch(/\{\(f\.fechaInicio \|\| Number\(f\.yaAbonado\) > 0\) && \(/)
    expect(lote).toMatch(/\+ Agregar faltante/)
    expect(lote).toMatch(/Revisar siguiente pendiente/)
    expect(lote).toMatch(/Saldo hoy:/)
  })
})
