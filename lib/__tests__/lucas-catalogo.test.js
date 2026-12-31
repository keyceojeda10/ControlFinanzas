// Plan 2026-12-04-lucas-super-empleado, Task 3: cada herramienta de Lucas es una
// ruta API de la app (Carlos: «que sirva para literalmente todo lo que se quiera
// hacer en el sistema»), y lo irreversible o de plata del plan queda fuera.
import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'fs'
import { resolve } from 'path'
import { CATALOGO, herramientasPara, entrada } from '@/lib/lucas/catalogo'

const raiz = resolve(__dirname, '../..')
const leer = (f) => readFileSync(resolve(raiz, f), 'utf8')

// Ids de mentira para armar la ruta de cada herramienta.
const ejemploDe = (e) => ({
  ...Object.fromEntries(Object.entries(e.parametros?.properties ?? {}).map(([k, d]) => [k, d.enum ? d.enum[0] : /Id$|^id$/.test(k) ? 'cx9abc' : k === 'clienteIds' ? ['cx9abc'] : /monto|tasa|dias/i.test(k) ? 1000 : /^diaCobro/.test(k) ? 1 : /^fecha/.test(k) ? '2026-12-01' : 'x'])),
  // Lo que se escribe en la tarjeta (la contraseña de un cobrador) llega al confirmar.
  ...Object.fromEntries((e.pideEnTarjeta ?? []).map((c) => [c.campo, 'x'.repeat(c.minimo ?? 1)])),
})
/** /api/prestamos/cx9abc/pagos → app/api/prestamos/[id]/pagos/route.js */
function archivoDeRuta(path) {
  const partes = path.split('?')[0].replace(/^\/api\//, '').split('/')
  const dir = partes.map((p) => (p === 'cx9abc' ? '[id]' : p)).join('/')
  return `app/api/${dir}/route.js`
}

describe('el catálogo', () => {
  const conLlamada = CATALOGO.filter((e) => e.llamada)

  it('cada herramienta con llamada apunta a una ruta que existe y exporta su método', () => {
    for (const e of conLlamada) {
      const { method, path } = e.llamada(ejemploDe(e))
      const f = archivoDeRuta(path)
      expect(existsSync(resolve(raiz, f)), `${e.nombre}: ${f}`).toBe(true)
      expect(leer(f), `${e.nombre} ${method} ${path}`).toMatch(new RegExp(`export async function ${method}\\b`))
    }
  })

  it('las consultas solo leen y las acciones solo escriben', () => {
    for (const e of conLlamada) {
      const { method } = e.llamada(ejemploDe(e))
      if (e.tipo === 'consulta') expect(method, e.nombre).toBe('GET')
      else expect(method, e.nombre).not.toBe('GET')
    }
  })

  it('nada de lo prohibido: borrar entidades, el plan y su pago, cobradores, socios, reabrir cajas, configuración', () => {
    for (const e of conLlamada) {
      const { method, path } = e.llamada(ejemploDe(e))
      const firma = `${method} ${path.split('?')[0]}`
      /* Eliminar préstamo duplicado entró el 31 dic 2026 SOLO por
         eliminar_prestamo_duplicado (blindado en ensayar: <=48h y 0 pagos). */
      if (e.nombre !== 'eliminar_prestamo_duplicado') {
        expect(firma, e.nombre).not.toMatch(/^DELETE \/api\/(clientes|prestamos|rutas|cobradores)\/[^/]+$/)
      }
      expect(firma, e.nombre).not.toMatch(/\/api\/pagos\/(wompi|crear|cancelar|cobrador-extra|ruta-extra|webhook)/)
      /* Socios: ver_socios y crear_socio entraron el 31 dic 2026 (autorización del dueño).
         Siguen fuera: reparto/aportes/eliminar socios, configuración, plan, reabrir cajas y borrar capital. */
      if (!['ver_socios', 'crear_socio'].includes(e.nombre)) {
        expect(firma, e.nombre).not.toMatch(/\/api\/socios\b/)
      }
      expect(firma, e.nombre).not.toMatch(/\/api\/(configuracion|plan)\b|\/api\/caja\/reabrir|^DELETE \/api\/capital\/movimientos|^DELETE \/api\/socios|\/api\/socios\/repartir/)
      /* Crear cobradores entró el 11 dic 2026 (contraseña solo en tarjeta).
         editar_cobrador entró el 31 dic 2026 SOLO para activo y permisos básicos (sin clave ni correo). */
      if (e.nombre !== 'crear_cobrador') expect(firma, e.nombre).not.toMatch(/^POST \/api\/cobradores/)
      if (e.nombre !== 'editar_cobrador') expect(firma, e.nombre).not.toMatch(/^(PATCH|PUT) \/api\/cobradores/)
      expect(firma, e.nombre).not.toMatch(/^DELETE \/api\/cobradores/)
    }
  })

  it('un id que no es un id no se mete en la ruta', () => {
    const e = entrada('ficha_cliente')
    expect(() => e.llamada({ clienteId: '../../admin' })).toThrow()
  })

  it('el cobrador solo tiene consultas y pago/gasto', () => {
    const n = herramientasPara('cobrador').map((t) => t.function.name)
    expect(n).toContain('register_payment')
    expect(n).toContain('register_expense')
    expect(n).toContain('cobros_de_hoy')
    for (const x of ['create_loan', 'adjust_capital', 'create_client', 'anular_pago', 'pasar_entre_cuentas']) expect(n).not.toContain(x)
    for (const t of herramientasPara('cobrador')) {
      const e = entrada(t.function.name)
      expect(e.tipo === 'consulta' || ['register_payment', 'register_expense'].includes(e.nombre), e.nombre).toBe(true)
    }
  })

  it('el dueño tiene al menos 15 consultas y 20 acciones', () => {
    expect(CATALOGO.filter((e) => e.tipo === 'consulta' && e.roles.includes('owner')).length).toBeGreaterThanOrEqual(15)
    expect(CATALOGO.filter((e) => e.tipo === 'accion' && e.roles.includes('owner')).length).toBeGreaterThanOrEqual(20)
  })

  it('las herramientas salen en el formato de DeepSeek, con nombre único', () => {
    const t = herramientasPara('owner')
    expect(t[0]).toMatchObject({ type: 'function', function: { name: expect.any(String), description: expect.any(String), parameters: expect.any(Object) } })
    expect(new Set(t.map((x) => x.function.name)).size).toBe(t.length)
  })

  it('las 10 de antes siguen, con su nombre (create_loan oculta: la reemplaza crear_prestamo)', () => {
    const n = herramientasPara('owner').map((t) => t.function.name)
    for (const x of ['lookup_client', 'create_client', 'create_route', 'assign_clients_to_route', 'adjust_capital', 'edit_loan', 'escalate_support', 'register_payment', 'register_expense']) expect(n).toContain(x)
    // Sigue ejecutándose para las tarjetas viejas del historial, pero el modelo no la ve.
    expect(entrada('create_loan')).toMatchObject({ legada: true, oculta: true })
    expect(n).not.toContain('create_loan')
  })

  it('no_puedo existe para decir dónde se hace lo que Lucas no hace', () => {
    expect(entrada('no_puedo')).toMatchObject({ tipo: 'consulta' })
    expect(herramientasPara('cobrador').map((t) => t.function.name)).toContain('no_puedo')
  })
})
