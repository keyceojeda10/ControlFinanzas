// lib/__tests__/lucas-soporte-autonomo-2026.test.js
//
// Pruebas de Lucas 2.0 (31 dic 2026):
//  1. Cuadre atómico de capital y cuentas al peso exacto (`planearCuadreCuentas`)
//  2. Visión con Gemini (`normalizarImagenBase64`) y respaldo resiliente
//  3. Nuevas herramientas de soporte (`cuadrar_caja_por_cuenta`, `cambiar_cuenta_pago`,
//     `eliminar_prestamo_duplicado` con candado <=48h y 0 pagos)
//  4. UI multimodal: capturas/comprobantes separados del cargador de cuaderno + audio
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { planearCuadreCuentas, calcularTrasladosDeCuadre } from '@/lib/dinero/cuadrar-cuentas'
import { normalizarImagenBase64 } from '@/lib/lucas/vision'
import { entrada, herramientasPara } from '@/lib/lucas/catalogo'
import { cuerpoDePrestamo, tarjetaDePrestamo } from '@/lib/lucas/crear-prestamo'
import { construirMensajeSoporteWhatsApp, urlSoporteWhatsApp } from '@/lib/lucas/soporte-whatsapp'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('cuadre atómico de capital y cuentas (caso real 29 dic 2026)', () => {
  const cuentasReales = [
    { key: 'efectivo', nombre: 'Efectivo', tipoCuenta: 'efectivo', neto: -67_824_500 },
    { key: 'mp_nequi', nombre: 'Nequi', tipoCuenta: 'transferencia', neto: 15_000 },
    { key: 'mp_davi', nombre: 'Daviplata', tipoCuenta: 'transferencia', neto: 2_445_000 },
    { key: 'mp_banco', nombre: 'Bancolombia', tipoCuenta: 'transferencia', neto: 40_481_800 },
    { key: 'mp_serfi', nombre: 'Serfinanza', tipoCuenta: 'transferencia', neto: 0 },
    { key: 'sin_cuenta', nombre: 'Ajustes sin cuenta', tipoCuenta: 'ajuste', neto: 4_000_000 },
  ]

  it('cuadra exactamente a $21M en Bancolombia y $0 en las demás cuentas al peso', () => {
    const plan = planearCuadreCuentas({
      saldoActual: -20_882_700,
      cuentasActuales: cuentasReales,
      objetivos: [{ cuenta: 'mp_banco', monto: 21_000_000 }],
      restoEnCero: true,
    })

    expect(plan.totalAntes).toBe(-20_882_700)
    expect(plan.totalDespues).toBe(21_000_000)
    expect(plan.deltaCapital).toBe(41_882_700)
    expect(plan.sinCuentaAbsorbido).toBe(4_000_000)
    expect(plan.cuentaPrincipal).toBe('mp_banco')

    // Simular ejecución: deltaCapital en cuentaPrincipal + traslados incluyendo sin_repartir
    const saldos = new Map([
      ...cuentasReales
        .filter((c) => c.key !== 'sin_cuenta')
        .map((c) => [c.key, c.neto + (c.key === plan.cuentaPrincipal ? plan.deltaCapital : 0)]),
      ['sin_repartir', plan.sinCuentaAbsorbido],
    ])
    for (const t of plan.traslados) {
      saldos.set(t.desde, (saldos.get(t.desde) ?? 0) - t.monto)
      saldos.set(t.hacia, (saldos.get(t.hacia) ?? 0) + t.monto)
    }

    expect(saldos.get('mp_banco')).toBe(21_000_000)
    expect(saldos.get('efectivo')).toBe(0)
    expect(saldos.get('mp_nequi')).toBe(0)
    expect(saldos.get('mp_davi')).toBe(0)
    expect(saldos.get('mp_serfi')).toBe(0)
    expect(saldos.get('sin_repartir')).toBe(0)
  })

  it('absorbe también Capital sin repartir histórico (sin_registrar + transferencia sin cuenta) dejando todas las cuentas al peso', () => {
    const cuentasConSinRegistrar = [
      { key: 'efectivo', nombre: 'Efectivo', tipoCuenta: 'efectivo', neto: -936_900 },
      { key: 'mp_banco', nombre: 'Bancolombia', tipoCuenta: 'transferencia', neto: -3_284_380 },
      { key: 'sin_registrar', nombre: 'Sin registrar', tipoCuenta: 'sin_registrar', neto: 4_221_280 },
    ]
    const plan = planearCuadreCuentas({
      saldoActual: 0,
      cuentasActuales: cuentasConSinRegistrar,
      objetivos: [{ cuenta: 'mp_banco', monto: 12_345_000 }],
      restoEnCero: true,
    })
    const saldos = new Map([
      ['efectivo', -936_900],
      ['mp_banco', -3_284_380 + plan.deltaCapital],
      ['sin_repartir', 4_221_280],
    ])
    for (const t of plan.traslados) {
      saldos.set(t.desde, (saldos.get(t.desde) ?? 0) - t.monto)
      saldos.set(t.hacia, (saldos.get(t.hacia) ?? 0) + t.monto)
    }
    expect(saldos.get('mp_banco')).toBe(12_345_000)
    expect(saldos.get('efectivo')).toBe(0)
    expect(saldos.get('sin_repartir')).toBe(0)
  })

  it('soporta reducir capital (delta negativo) y rebalancear cuentas sin tocar las no nombradas si restoEnCero=false', () => {
    const cuentas = [
      { key: 'efectivo', nombre: 'Efectivo', tipoCuenta: 'efectivo', neto: 5_000_000 },
      { key: 'mp_nequi', nombre: 'Nequi', tipoCuenta: 'transferencia', neto: 3_000_000 },
    ]
    const plan = planearCuadreCuentas({
      saldoActual: 8_000_000,
      cuentasActuales: cuentas,
      objetivos: [{ cuenta: 'efectivo', monto: 2_000_000 }],
      restoEnCero: false,
    })
    expect(plan.totalDespues).toBe(5_000_000)
    expect(plan.deltaCapital).toBe(-3_000_000)
    expect(plan.traslados).toEqual([])
  })

  it('rebalanceo puro (delta = 0) solo genera traslados internos', () => {
    const ts = calcularTrasladosDeCuadre([
      { key: 'efectivo', nombre: 'Efectivo', actual: 1_000_000, objetivo: 0 },
      { key: 'mp_nequi', nombre: 'Nequi', actual: 0, objetivo: 1_000_000 },
    ])
    expect(ts).toEqual([{ desde: 'efectivo', desdeNombre: 'Efectivo', hacia: 'mp_nequi', haciaNombre: 'Nequi', monto: 1_000_000 }])
  })

  it('rechaza montos negativos o cuentas que no pertenecen al negocio', () => {
    expect(() => planearCuadreCuentas({
      saldoActual: 0,
      cuentasActuales: cuentasReales,
      objetivos: [{ cuenta: 'efectivo', monto: -100 }],
    })).toThrow('MONTO_INVALIDO')

    expect(() => planearCuadreCuentas({
      saldoActual: 0,
      cuentasActuales: cuentasReales,
      objetivos: [{ cuenta: 'cuenta_ajena', monto: 500_000 }],
    })).toThrow('CUENTA_INVALIDA')
  })
})

describe('normalizarImagenBase64 (visión Gemini)', () => {
  it('acepta dataUrl y objetos { mimeType, data } y descarta entradas inválidas', () => {
    expect(normalizarImagenBase64('data:image/jpeg;base64,abc123')).toEqual({ mimeType: 'image/jpeg', data: 'abc123' })
    expect(normalizarImagenBase64({ dataUrl: 'data:image/png;base64,zzz' })).toEqual({ mimeType: 'image/png', data: 'zzz' })
    expect(normalizarImagenBase64({ mimeType: 'image/webp', data: 'qqq' })).toEqual({ mimeType: 'image/webp', data: 'qqq' })
    expect(normalizarImagenBase64('data:application/pdf;base64,xxx')).toBeNull()
    expect(normalizarImagenBase64(null)).toBeNull()
  })
})

describe('catálogo, candados y UI multimodal de Lucas 2.0', () => {
  it('expone las herramientas de soporte solo al dueño y hace opcionales cédula/teléfono en create_client', () => {
    for (const nombre of ['cuadrar_caja_por_cuenta', 'cambiar_cuenta_pago', 'eliminar_prestamo_duplicado']) {
      const e = entrada(nombre)
      expect(e, nombre).toBeTruthy()
      expect(e.roles).toEqual(['owner'])
    }
    const cobradorTools = herramientasPara('cobrador').map((t) => t.function.name)
    expect(cobradorTools).not.toContain('cuadrar_caja_por_cuenta')
    expect(cobradorTools).not.toContain('eliminar_prestamo_duplicado')

    const cc = entrada('create_client')
    expect(cc.parametros.required).toEqual(['nombre'])
    const ac = entrada('adjust_capital')
    expect(ac.parametros.properties.cuentaId).toBeTruthy()
    expect(ac.parametros.properties.tipo.enum).toContain('capital_inicial')
  })

  it('el route de Lucas blinda eliminar_prestamo_duplicado (<=48h y 0 pagos), usa Gemini Vision y respaldo resiliente', () => {
    const r = leer('app/api/asistente/route.js')
    expect(r).toContain('analizarImagenesParaLucas')
    expect(r).toContain('fallbackResiliente')
    expect(r).toContain('tarjetaDeCuadreCuentas')
    expect(r).toMatch(/horas > 48/)
    expect(r).toMatch(/\(p\.pagos\?\.length \?\? 0\) > 0/)
  })

  it('el chat separa capturas/comprobantes del cargador de cuaderno y la hoja ofrece soporte directo', () => {
    const chat = leer('components/asistente/AsistenteChat.jsx')
    expect(chat).toContain('data-btn-captura-lucas="1"')
    expect(chat).toContain('data-menu-adjuntar-lucas="1"')
    expect(chat).toContain('Mostrar captura o comprobante')
    expect(chat).toContain('Subir cuaderno o Excel')
    expect(chat).toContain('imagenesAdjuntas')

    const lucas = leer('components/pantallas/Lucas.jsx')
    expect(lucas).toContain('data-lucas-soporte="1"')
    expect(lucas).toContain('Arreglar o cuadrar')

    const piezas = leer('components/asistente/PiezasTarjeta.jsx')
    expect(piezas).toContain('data-cuadre-total="1"')
    expect(piezas).toContain('data-cuadre-seguro="1"')
  })

  it('puente opcional Soporte ↔ Lucas: WhatsApp siempre primero + Lucas alternativo + diagnóstico prellenado', () => {
    const msg = construirMensajeSoporteWhatsApp({
      desdeLucas: true,
      email: 'dueno@ejemplo.com',
      orgNombre: 'Inversiones Prueba',
      orgPlan: 'empresarial',
      rol: 'owner',
      motivo: 'bug',
      resumen: 'No me deja guardar una cuota',
      disponible: 21_000_000,
      enLaCalle: 43_427_777,
    })
    expect(msg).toContain('vengo desde Lucas')
    expect(msg).toContain('dueno@ejemplo.com')
    expect(msg).toContain('Inversiones Prueba')
    expect(msg).toContain('Falla o error en la aplicación')
    expect(msg).toContain('No me deja guardar una cuota')
    expect(msg).toContain('21.000.000')
    expect(msg).toContain('43.427.777')

    const url = urlSoporteWhatsApp({ email: 'dueno@ejemplo.com' })
    expect(url).toMatch(/^https:\/\/wa\.me\/573011993001\?text=/)
    expect(decodeURIComponent(url)).toContain('dueno@ejemplo.com')

    const soporte = leer('app/(dashboard)/soporte/page.jsx')
    expect(soporte).toContain('data-soporte-lucas="1"')
    expect(soporte).toContain('href="/asistente?soporte=1"')
    expect(soporte.indexOf('titulo="Escríbenos por WhatsApp"')).toBeLessThan(soporte.indexOf('titulo="Arréglalo al instante con Lucas"'))

    const chat = leer('components/asistente/AsistenteChat.jsx')
    expect(chat).toContain('data-lucas-bienvenida-soporte="1"')
    expect(chat).toContain('data-lucas-escape-whatsapp="1"')

    const route = leer('app/api/asistente/route.js')
    expect(route).toContain('urlSoporteWhatsApp')
    const legadas = leer('lib/lucas/acciones-legadas.js')
    expect(legadas).toContain('urlSoporteWhatsApp')
  })

  it('cobradores, socios y correcciones de días anteriores están disponibles solo para el dueño', () => {
    const duenoTools = herramientasPara('owner').map((t) => t.function.name)
    const cobradorTools = herramientasPara('cobrador').map((t) => t.function.name)

    for (const nombre of ['ver_socios', 'crear_socio', 'asignar_socio_prestamo', 'asignar_cobrador_a_ruta', 'editar_cobrador']) {
      expect(duenoTools, nombre).toContain(nombre)
      expect(cobradorTools, nombre).not.toContain(nombre)
    }

    // editar_cobrador arma { activo, permisos } sin aceptar password ni email
    const ec = entrada('editar_cobrador')
    expect(ec.parametros.properties.password).toBeUndefined()
    expect(ec.parametros.properties.email).toBeUndefined()
    expect(ec.llamada({ cobradorId: 'cmcob12345', cobradorNombre: 'Luis', activo: false, puedeCrearPrestamos: true })).toEqual({
      method: 'PATCH',
      path: '/api/cobradores/cmcob12345',
      body: { activo: false, permisos: { crearPrestamos: true } },
    })

    // asignar_cobrador_a_ruta
    const ar = entrada('asignar_cobrador_a_ruta')
    expect(ar.llamada({ rutaId: 'cmrut12345', rutaNombre: 'Norte', cobradorId: 'cmcob12345', cobradorNombre: 'Luis' })).toEqual({
      method: 'PATCH',
      path: '/api/rutas/cmrut12345',
      body: { cobradorId: 'cmcob12345' },
    })

    // crear_prestamo propaga socioId y socioPorcentaje al cuerpo y la tarjeta
    const cuerpo = cuerpoDePrestamo({
      clienteId: 'cmcli12345',
      clienteNombre: 'Ana',
      montoPrestado: 1_000_000,
      modoInteres: 'fijo',
      tasaInteres: 20,
      frecuencia: 'diario',
      diasPlazo: 30,
      socioId: 'cmsoc12345',
      socioNombre: 'Mateo',
      socioPorcentaje: 25,
    }, '2026-12-31')
    expect(cuerpo.socioId).toBe('cmsoc12345')
    expect(cuerpo.socioPorcentaje).toBe(25)

    const tarj = tarjetaDePrestamo({
      clienteNombre: 'Ana',
      montoPrestado: 1_000_000,
      modoInteres: 'fijo',
      tasaInteres: 20,
      frecuencia: 'diario',
      diasPlazo: 30,
      socioId: 'cmsoc12345',
      socioNombre: 'Mateo',
      socioPorcentaje: 25,
    }, null, '2026-12-31')
    expect(tarj.fields.find((f) => f.label === 'Socio')?.value).toBe('Mateo (25 %)')

    // cambiar_cuenta_prestamo soporta permitirDiaAnterior=true
    const ccp = entrada('cambiar_cuenta_prestamo')
    expect(ccp.llamada({ prestamoId: 'cmpre12345', clienteNombre: 'Ana', cuentaId: 'cmban12345', permitirDiaAnterior: true })).toEqual({
      method: 'PATCH',
      path: '/api/prestamos/cmpre12345/cuenta',
      body: { cuenta: 'cmban12345', permitirDiaAnterior: true },
    })
  })
})
