// lib/__tests__/reiniciar-borra-festivo-respuesta.test.js
//
// Plan «Festivos: aviso, víspera, calendario y botón a mano», tarea 2: reiniciar la
// cuenta borra los festivos del negocio; las respuestas del aviso (`FestivoRespuesta`)
// son lo mismo que esos festivos («no cobro» / «sí cobro» de cada día), así que se
// van con ellos. Si se quedaran, la cuenta reiniciada no volvería a preguntar por
// días que el dueño ya había contestado antes de empezar de cero.
//
// La ruta se prueba de verdad (se llama su handler); lo que se simula es la sesión y
// la base: un `tx` que apunta cada `deleteMany` con su `where`, en el orden en que
// la ruta los pide.

import { describe, it, expect, vi, beforeEach } from 'vitest'

const m = vi.hoisted(() => {
  const llamadas = []
  // Cada `tx.<modelo>.<método>` se apunta y devuelve algo inocuo.
  const tx = new Proxy({}, {
    get: (_o, modelo) => new Proxy({}, {
      get: (_m, metodo) => async (arg) => {
        llamadas.push({ modelo, metodo, arg })
        if (metodo === 'findMany') return []
        if (metodo === 'findFirst' || metodo === 'findUnique') return null
        return { count: 0 }
      },
    }),
  })
  return {
    llamadas,
    getServerSession: vi.fn(),
    prisma: {
      adminLog: { create: vi.fn(async () => ({})) },
      $transaction: vi.fn(async (fn) => fn(tx)),
    },
  }
})

vi.mock('next-auth', () => ({ getServerSession: (...a) => m.getServerSession(...a) }))
vi.mock('@/lib/auth', () => ({ authOptions: {} }))
vi.mock('@/lib/prisma', () => ({ prisma: m.prisma }))

const { POST } = await import('@/app/api/cuenta/reiniciar/route')

const DUENO = { user: { id: 'u1', organizationId: 'o1', rol: 'owner' } }
const reiniciar = () =>
  POST(new Request('http://localhost/api/cuenta/reiniciar', { method: 'POST', body: JSON.stringify({ confirmacion: 'REINICIAR' }) }))

beforeEach(() => {
  m.llamadas.length = 0
  vi.clearAllMocks()
  m.getServerSession.mockResolvedValue(DUENO)
})

describe('POST /api/cuenta/reiniciar y las respuestas de festivos', () => {
  it('borra las respuestas del negocio, en la misma transacción y junto a los festivos', async () => {
    const r = await reiniciar()
    expect(r.status).toBe(200)
    expect(m.prisma.$transaction).toHaveBeenCalledTimes(1)

    const borrados = m.llamadas.filter((c) => c.metodo === 'deleteMany').map((c) => c.modelo)
    const iFestivo = borrados.indexOf('festivo')
    const iRespuesta = borrados.indexOf('festivoRespuesta')
    expect(iFestivo).toBeGreaterThanOrEqual(0)
    expect(iRespuesta).toBeGreaterThanOrEqual(0)
    // Pegadas: la respuesta se borra justo con el festivo, no en otra ola.
    expect(Math.abs(iRespuesta - iFestivo)).toBe(1)

    const respuesta = m.llamadas.find((c) => c.modelo === 'festivoRespuesta')
    expect(respuesta.arg).toEqual({ where: { organizationId: 'o1' } })
  })

  it('un cobrador no reinicia nada: 403 y no se borra ninguna respuesta', async () => {
    m.getServerSession.mockResolvedValue({ user: { id: 'u2', organizationId: 'o1', rol: 'cobrador' } })
    const r = await reiniciar()
    expect(r.status).toBe(403)
    expect(m.llamadas).toHaveLength(0)
  })
})
