// scripts/video-demo/capturar-cuenta-ruta.mjs — SOLO ESPEJO, negocio de atrezzo.
//
// Los pasos para PRESTA MIL (2 dic 2026): «¿cómo hago para colocar el número de
// cada cuenta a cada ruta? Si me puede explicar en un videito». Y comprueba de
// paso el ajuste nuevo: «Pedir comprobante» primero en «Cobro».
//   node scripts/video-demo/capturar-cuenta-ruta.mjs <carpeta>
import { chromium } from 'playwright'
import { encode } from 'next-auth/jwt'
import { IDS } from './montar-demo.mjs'
import { db } from '../../.auditoria/_t6-comun.mjs'

const BASE = process.env.BASE || 'http://localhost:3016'
const SAL = process.argv[2] || '/tmp/cuenta-ruta'
const CUENTA = 'Nequi 300 555 0101 a nombre de Sofía Restrepo'
const tok = await encode({
  token: { sub: IDS.owner, id: IDS.owner, email: 'owner@ejemplo.invalid', name: 'Sofía Restrepo', rol: 'owner', organizationId: IDS.org, plan: 'professional', country: 'co', orgNombre: 'Créditos del Valle', rutaIds: [] },
  secret: 'prueba-rediseno-2026-no-usar-en-produccion-8f3a1c',
})
const nav = await chromium.launch()
const ctx = await nav.newContext({ viewport: { width: 412, height: 915 }, deviceScaleFactor: 2.5, isMobile: true, hasTouch: true, serviceWorkers: 'block', locale: 'es-CO', timezoneId: 'America/Bogota' })
await ctx.addCookies([{ name: 'next-auth.session-token', value: tok, domain: 'localhost', path: '/' }])
await ctx.addInitScript((org) => { try { localStorage.setItem(`cf-promo-fda-${org}`, JSON.stringify({ dia: new Date(Date.now() - 5 * 3600000).toISOString().slice(0, 10), modo: 'oculta' })) } catch {} }, IDS.org)
const p = await ctx.newPage(); const errores = []; p.on('pageerror', (e) => errores.push(e.message.slice(0, 120)))
const foto = async (n) => { await p.screenshot({ path: `${SAL}/${n}.png` }); console.log('·', n) }
const cerrar = async () => { for (let i = 0; i < 3; i++) { await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(250) } }

// 1 · Rutas → la ruta → el lápiz → «Cuenta para transferencias».
await p.goto(`${BASE}/rutas`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(9000); await cerrar()
await foto('01-rutas')
await p.goto(`${BASE}/rutas/${IDS.ruta}`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(10000); await cerrar()
await foto('02-ruta')
await p.locator('[aria-label="Editar la ruta"]').first().click(); await p.waitForTimeout(1200)
await foto('03-lapiz')
await p.locator('#ruta-cuenta').fill(''); await p.locator('#ruta-cuenta').type(CUENTA, { delay: 15 }); await p.waitForTimeout(400)
await p.locator('#ruta-cuenta').evaluate((el) => el.blur()); await p.waitForTimeout(300)
await foto('04-cuenta-escrita')
await p.getByRole('button', { name: 'Guardar', exact: true }).last().click(); await p.waitForTimeout(2500)
await foto('05-guardado')

// 2 · Configuración › Mensajes de WhatsApp › «Pedir comprobante» primero.
await p.goto(`${BASE}/configuracion?s=whatsapp`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(8000); await cerrar()
const op = p.locator('[aria-label="Mensaje que sale primero en Cobro"] [role="radio"]', { hasText: 'Pedir comprobante' })
await op.scrollIntoViewIfNeeded(); await op.click(); await p.waitForTimeout(2500)
await p.locator('[aria-label="Mensaje que sale primero en Cobro"]').scrollIntoViewIfNeeded()
await foto('06-config-primero')

// 3 · El WhatsApp de un cliente de esa ruta.
const c = await db()
const [[cli]] = await c.query("SELECT id FROM Cliente WHERE organizationId=? AND rutaId=? AND estado='activo' ORDER BY createdAt LIMIT 1", [IDS.org, IDS.ruta])
const [[org]] = await c.query('SELECT waPrimeraCobro FROM Organization WHERE id=?', [IDS.org])
const [[ruta]] = await c.query('SELECT cuentaTransferencia FROM Ruta WHERE id=?', [IDS.ruta])
await c.end()
console.log('guardado:', JSON.stringify({ primera: org.waPrimeraCobro, cuenta: ruta.cuentaTransferencia }))
await p.goto(`${BASE}/clientes/${cli.id}`, { waitUntil: 'load', timeout: 90000 }); await p.waitForTimeout(9000); await cerrar()
await p.getByRole('button', { name: /Escribir por WhatsApp|^WhatsApp$/i }).first().click(); await p.waitForTimeout(4000)
const marcada = await p.locator('[role="radio"][aria-checked="true"], [aria-pressed="true"]').first().innerText().catch(() => '?')
const cuerpo = await p.locator('body').innerText()
console.log('marcada al abrir:', marcada.split('\n')[0], '· lleva la cuenta:', cuerpo.includes(CUENTA))
await foto('07-whatsapp')
console.log('errores', JSON.stringify(errores))
await nav.close()
