// scripts/video-demo/capturar-anuncios.mjs — SOLO ESPEJO, negocio de atrezzo.
//
// Pantallas reales de la app para los anuncios de TikTok (1 dic 2026). Datos
// INVENTADOS («Créditos del Valle»): los anuncios son públicos y el espejo es
// copia de producción, así que nunca se filma otro negocio.
//
//   node scripts/video-demo/montar-demo.mjs && node scripts/video-demo/poblar-demo.mjs
//   node scripts/video-demo/capturar-anuncios.mjs <carpeta>
import { chromium } from 'playwright'
import { encode } from 'next-auth/jwt'
import { IDS } from './montar-demo.mjs'

const BASE = process.env.BASE || 'http://localhost:3016'
const SAL = process.argv[2] || '/tmp/anuncios'
const sesion = (userId, rol) => encode({
  token: {
    sub: userId, id: userId, email: `${rol}@ejemplo.invalid`, name: rol === 'owner' ? 'Sofía Restrepo' : 'Andrés Vargas',
    rol, organizationId: IDS.org, plan: 'professional', country: 'co', orgNombre: 'Créditos del Valle',
    rutaIds: rol === 'cobrador' ? [IDS.ruta] : [],
  },
  secret: 'prueba-rediseno-2026-no-usar-en-produccion-8f3a1c',
})

const nav = await chromium.launch()
async function pagina(rol) {
  const ctx = await nav.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-CO', timezoneId: 'America/Bogota' })
  await ctx.addCookies([{ name: 'next-auth.session-token', value: await sesion(rol === 'owner' ? IDS.owner : IDS.cobrador, rol), domain: 'localhost', path: '/' }])
  await ctx.addInitScript(() => { try { localStorage.setItem('cf-promo-fda-zzvideodemo000000000000org', JSON.stringify({ dia: new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10), modo: 'oculta' })) } catch {} })
  const p = await ctx.newPage()
  return p
}
const foto = async (p, nombre) => { await p.screenshot({ path: `${SAL}/${nombre}.png` }); console.log('·', nombre) }
const cerrarVentanas = async (p) => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(300) } }

// 1 · El día del cobrador: cobrar a cinco (deslizar = Enter en el asa) para que el Inicio tenga avance.
{
  const p = await pagina('cobrador')
  await p.goto(`${BASE}/cobros-hoy`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(12000)
  await cerrarVentanas(p)
  await foto(p, 'cobrar-lista-antes')
  for (let n = 0; n < 5; n++) {
    const cobrar = p.getByRole('button', { name: /^Cobrar$/ }).first()
    if (!(await cobrar.count())) { console.log('  (no quedan botones Cobrar)'); break }
    await cobrar.click(); await p.waitForTimeout(2200)
    await p.getByRole('button', { name: /Efectivo/ }).first().click(); await p.waitForTimeout(700)
    if (n === 0) await foto(p, 'cobrar-hoja')
    const asa = p.getByRole('button', { name: /^Cobrar \$/ }).first()
    await asa.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(1600)
    if (n === 0) await foto(p, 'cobrar-hecho')
    await p.waitForTimeout(2500); await cerrarVentanas(p); await p.waitForTimeout(1200)
  }
  await p.goto(`${BASE}/cobros-hoy`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(10000)
  await cerrarVentanas(p)
  await foto(p, 'cobrar-lista')
}
// 2 · El Inicio de la dueña, con lo cobrado.
{
  const p = await pagina('owner')
  await p.goto(`${BASE}/dashboard`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(12000)
  await cerrarVentanas(p)
  await foto(p, 'inicio')
  await p.mouse.wheel(0, 480); await p.waitForTimeout(1200)
  await foto(p, 'inicio-abajo')
  // 3 · WhatsApp desde la ficha del cliente.
  await p.goto(`${BASE}/clientes`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(9000)
  await cerrarVentanas(p)
  const enlace = p.locator('a[href^="/clientes/"]').first()
  if (await enlace.count()) {
    await p.goto(BASE + await enlace.getAttribute('href'), { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(9000)
    await cerrarVentanas(p)
    await p.getByRole('button', { name: /WhatsApp/i }).first().click().catch(() => console.log('  (sin botón WhatsApp)'))
    await p.waitForTimeout(4000)
    await foto(p, 'whatsapp-hoja')
  }
}
await nav.close()
