// PRESTA MIL (30 nov 2026): «cada ruta tiene un número de cuenta diferente». La
// cuenta se edita en «Editar la ruta», se guarda con el PATCH y llega a la hoja de
// WhatsApp por app/api/clientes/[id]/cuenta-transferencia.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')

describe('la cuenta de la ruta', () => {
  const api = leer('app/api/rutas/[id]/route.js')
  const pantalla = leer('app/(dashboard)/rutas/[id]/page.jsx')
  const porCliente = leer('app/api/clientes/[id]/cuenta-transferencia/route.js')
  const esquema = leer('prisma/schema.prisma')

  it('existe en el esquema y tiene su SQL', () => {
    expect(esquema).toMatch(/cuentaTransferencia String\? @db\.VarChar\(191\)/)
    expect(leer('prisma/migraciones-manuales/2026-11-30-ruta-cuenta-transferencia.sql'))
      .toMatch(/ALTER TABLE `Ruta` ADD COLUMN `cuentaTransferencia` VARCHAR\(191\) NULL;/)
  })

  it('el PATCH la guarda, vacía la quita, y deja rastro', () => {
    expect(api).toMatch(/const \{ nombre, cobradorId, diasSinCobro, capitalHabilitado, cuentaTransferencia \} = await request\.json\(\)/)
    expect(api).toMatch(/\.\.\.\(cuentaVal !== undefined && \{ cuentaTransferencia: cuentaVal \}\)/)
    expect(api).toMatch(/\|\| null/)
    expect(api).toMatch(/accion: 'cuenta_ruta'/)
  })

  it('el GET la devuelve', () => {
    expect(api).toMatch(/cuentaTransferencia: ruta\.cuentaTransferencia \?\? null,/)
  })

  it('«Editar la ruta» tiene el campo y solo la manda si cambió', () => {
    expect(pantalla).toMatch(/>Cuenta para transferencias</)
    expect(pantalla).toMatch(/value=\{nuevaCuenta\}/)
    expect(pantalla).toMatch(/\.\.\.\(cambiaCuenta \? \{ cuentaTransferencia: cuenta \} : \{\}\)/)
    expect(pantalla).toMatch(/setNuevaCuenta\(ruta\.cuentaTransferencia \?\? ''\)/)
  })

  it('por cliente: dentro del negocio y de SU ruta', () => {
    expect(porCliente).toMatch(/where: \{ id, organizationId: session\.user\.organizationId \}/)
    expect(porCliente).toMatch(/select: \{ ruta: \{ select: \{ cuentaTransferencia: true \} \} \}/)
  })
})
