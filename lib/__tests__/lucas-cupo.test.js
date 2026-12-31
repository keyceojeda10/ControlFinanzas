// Plan 2026-12-04-lucas-super-empleado, Task 2: el cupo de Lucas es por DÍA y
// por NEGOCIO, contado en la base. Carlos, 4 dic: Lucas en todos los planes;
// en la prueba, 20 al día; después Inicial y Básico 5.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { cupoLucas, inicioDelDia, usadosHoy } from '@/lib/lucas/cupo'
import { planTieneIA } from '@/lib/planes'
// Fuera del regalo (extendido hasta 31 enero 2027): el cupo de cada plan.
const ENERO = new Date('2027-02-15T15:00:00.000Z')

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('cupoLucas', () => {
  it('Inicial y Básico: 5 al día', () => {
    expect(cupoLucas({ plan: 'starter', enPrueba: false, ahora: ENERO })).toBe(5)
    expect(cupoLucas({ plan: 'basic', enPrueba: false, ahora: ENERO })).toBe(5)
  })
  it('en la prueba nadie baja de 20', () => {
    expect(cupoLucas({ plan: 'starter', enPrueba: true, ahora: ENERO })).toBe(20)
    expect(cupoLucas({ plan: 'professional', enPrueba: true, ahora: ENERO })).toBe(200)
  })
  it('Crecimiento, Profesional y Empresarial siguen igual', () => {
    expect(['growth', 'standard', 'professional'].map((plan) => cupoLucas({ plan, enPrueba: false, ahora: ENERO }))).toEqual([20, 60, 200])
  })
  it('un plan desconocido no regala nada fuera de la prueba', () => {
    expect(cupoLucas({ plan: 'raro', enPrueba: false, ahora: ENERO })).toBe(0)
  })
  it('todos los planes del registro tienen Lucas', () => {
    for (const p of ['starter', 'basic', 'growth', 'standard', 'professional']) expect(planTieneIA(p)).toBe(true)
  })
})

describe('el día es el del país, no el del servidor', () => {
  it('00:01 del 5 dic en Bogotá ya es otro día que las 23:59 del 4', () => {
    expect(inicioDelDia('co', new Date('2026-12-05T05:01:00Z')).toISOString()).toBe('2026-12-05T05:00:00.000Z')
    expect(inicioDelDia('co', new Date('2026-12-05T04:59:00Z')).toISOString()).toBe('2026-12-04T05:00:00.000Z')
  })
  it('usadosHoy cuenta los lucas_mensaje del negocio desde la medianoche del país', async () => {
    let where
    const db = { evento: { count: async (q) => { where = q.where; return 3 } } }
    const n = await usadosHoy(db, 'org1', 'co', new Date('2026-12-05T04:59:00Z'))
    expect(n).toBe(3)
    expect(where).toEqual({ organizationId: 'org1', evento: 'lucas_mensaje', createdAt: { gte: new Date('2026-12-04T05:00:00.000Z') } })
  })
})

describe('la ruta usa el cupo del día', () => {
  const r = leer('app/api/asistente/route.js')
  it('cuenta con usadosHoy y anota el mensaje', () => {
    expect(r).toMatch(/await usadosHoy\(prisma, orgId/)
    expect(r).toMatch(/await anotarMensaje\(prisma, \{/)
  })
  it('al dueño ya no le responde plan_upgrade_required', () => {
    expect(r).not.toMatch(/error: 'plan_upgrade_required'/)
  })
  it('al agotarse responde cupo_dia', () => {
    expect(r).toMatch(/error: 'cupo_dia'/)
  })
  it('/uso lee el mismo conteo', () => {
    expect(leer('app/api/asistente/uso/route.js')).toMatch(/usadosHoy\(prisma/)
  })
  it('la pantalla dice cuántos quedan mañana', () => {
    const c = leer('components/asistente/AsistenteChat.jsx')
    expect(c).toMatch(/data\.error === 'cupo_dia'/)
    expect(c).toMatch(/Ya usaste tus \$\{/)
    expect(c).toMatch(/En Crecimiento son 20 al día/)
  })
})
