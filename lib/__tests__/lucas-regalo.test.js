// Spec 2026-12-05-lucas-identidad-design, «El regalo de diciembre»: Lucas sin
// límite hasta el 31 a las 23:59 de Bogotá; en enero, el cupo del plan. Task 15.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'
import { regaloActivo, cupoLucas, CUPO_REGALO, REGALO_HASTA } from '@/lib/lucas/cupo'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const bog = (s) => new Date(`${s}-05:00`)

describe('regaloActivo', () => {
  it('el 31 de enero a las 23:59:59 de Bogotá sí; el 1 de febrero a las 00:00:01 no', () => {
    expect(regaloActivo(bog('2027-01-31T23:59:59'))).toBe(true)
    expect(regaloActivo(bog('2027-02-01T00:00:01'))).toBe(false)
  })
  it('vale desde diciembre y durante todo enero', () => {
    expect(regaloActivo(bog('2026-12-05T08:00:00'))).toBe(true)
    expect(regaloActivo(bog('2027-01-15T10:00:00'))).toBe(true)
  })
  it('una sola fecha: el 1 de febrero a medianoche de Bogotá', () => {
    expect(REGALO_HASTA.toISOString()).toBe('2027-02-01T05:00:00.000Z')
  })
})

describe('cupoLucas en el regalo y después', () => {
  it('en diciembre y enero, 500 para todos (el tope de protección)', () => {
    expect(CUPO_REGALO).toBe(500)
    expect(cupoLucas({ plan: 'starter', enPrueba: false, ahora: bog('2027-01-10T10:00:00') })).toBe(500)
    expect(cupoLucas({ plan: 'professional', enPrueba: false, ahora: bog('2027-01-10T10:00:00') })).toBe(500)
  })
  it('el 2 de febrero vuelve el del plan', () => {
    expect(cupoLucas({ plan: 'starter', enPrueba: false, ahora: bog('2027-02-02T10:00:00') })).toBe(5)
    expect(cupoLucas({ plan: 'starter', enPrueba: true, ahora: bog('2027-02-02T10:00:00') })).toBe(20)
  })
})

describe('las rutas dicen el regalo', () => {
  it('uso y estado devuelven regalo', () => {
    expect(leer('app/api/asistente/uso/route.js')).toMatch(/regalo: regaloActivo\(\) \? \{ hasta: '2027-01-31' \} : null/)
    expect(leer('app/api/asistente/estado/route.js')).toMatch(/regalo: regaloActivo\(\) \? \{ hasta: '2027-01-31' \} : null/)
  })
  it('el tope de diciembre no dice «mañana tienes 500 más»', () => {
    const chat = leer('components/asistente/AsistenteChat.jsx')
    expect(chat).toMatch(/usageInfo\?\.regalo/)
    expect(chat).toMatch(/tope de protección/)
  })
  it('el chip de la banda cambia el contador por «Sin límite hasta el 31»', () => {
    // Task 10: el contador pasó del chat a la banda negra (BandaLucas).
    expect(leer('components/lucas/BandaLucas.jsx')).toMatch(/Sin límite hasta el 31/)
    expect(leer('components/asistente/AsistenteChat.jsx')).toMatch(/regalo: !!usageInfo\?\.regalo/)
  })
})

describe('RegaloLucas', () => {
  const src = leer('components/lucas/RegaloLucas.jsx')
  it('sale una vez, mientras dure el regalo', () => {
    expect(src).toMatch(/regaloActivo\(\)/)
    expect(src).toMatch(/cf-lucas-regalo-2026/)
    expect(src).toMatch(/try \{/)
  })
  it('sus dos botones y lo que anotan', () => {
    // Rehecho el 5 dic (Carlos: «muy soso»): el botón lleva a probarlo con su negocio.
    expect(src).toMatch(/>\s*Probar con mi negocio\s*</)
    expect(src).toMatch(/>\s*Después\s*</)
    expect(src).toMatch(/'acepto'/)
    expect(src).toMatch(/'despues'/)
    expect(src).toMatch(/'visto'/)
  })
  it('los textos de la spec', () => {
    expect(src).toMatch(/Regalo extendido hasta enero/)
    expect(src).toMatch(/Este mes te regalamos a tu empleado/)
    expect(src).toMatch(/Sin límite hasta el 31 de enero/)
  })
  it('las barras se levantan con la marca y se quietan con movimiento reducido', () => {
    expect(leer('app/globals.css')).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.cf-regalo-[a-z]+/)
  })
  it('lo monta el armazón', () => {
    expect(leer('components/armazon/Armazon.jsx')).toMatch(/<RegaloLucas/)
  })
})

describe('POST /api/asistente/regalo', () => {
  const r = leer('app/api/asistente/regalo/route.js')
  it('pide sesión y acepta solo visto | acepto | despues', () => {
    expect(r).toMatch(/getServerSession/)
    expect(r).toMatch(/\['visto', 'acepto', 'despues'\]/)
    expect(r).toMatch(/evento: 'lucas_regalo'/)
  })
})

describe('«Mi plan» en diciembre', () => {
  it('la API marca el regalo y la pantalla dice «sin límite hasta el 31», sin barra contra 500', () => {
    expect(leer('app/api/plan/uso/route.js')).toMatch(/lucasMensajes: \{ usado: lucasUsados, limite: lucasCupo, regalo: regaloActivo\(\) \}/)
    const pag = leer('app/(dashboard)/configuracion/plan/page.jsx')
    expect(pag).toMatch(/u\.lucasMensajes\.regalo \?/)
    expect(pag).toMatch(/Sin límite hasta el 31/)
  })
})
