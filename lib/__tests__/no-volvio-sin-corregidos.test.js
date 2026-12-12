import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { TEXTO_REEMPLAZADO } from '@/lib/dinero/corregir-prestamo'

/* 11 dic 2026, soporte de Prestamos juan. Andres David tovar: su préstamo se
 * arregló con «Corregir el préstamo» el 5 dic, que cuenta la plata UNA vez (el
 * desembolso del nuevo no mueve el capital). Pero «Salió y no volvió» lo
 * listaba igual: el viejo ya no existe y su desembolso queda solo. Lo único
 * que une el viejo con el nuevo es el registro de actividad de la corrección. */
const leer = (p) => readFileSync(p, 'utf8')

describe('«Salió y no volvió» no lista un préstamo corregido', () => {
  it('la corrección anota el reemplazo con el texto compartido', () => {
    expect(TEXTO_REEMPLAZADO).toBe('corregido: lo reemplaza')
    expect(leer('app/api/prestamos/route.js')).toMatch(/detalle: `Préstamo de \$\{cliente\.nombre\} \$\{TEXTO_REEMPLAZADO\} \$\{prestamo\.id\}/)
  })
  it('la lista salta los préstamos que la corrección reemplazó', () => {
    const src = leer('app/api/capital/resumen/route.js')
    expect(src).toMatch(/AND NOT EXISTS \(SELECT 1 FROM ActividadLog a\s+WHERE a\.organizationId = m\.organizationId\s+AND a\.entidadId = m\.referenciaId\s+AND a\.accion = 'eliminar_prestamo'\s+AND a\.detalle LIKE \$\{`%\$\{TEXTO_REEMPLAZADO\}%`\}\)/)
  })
})
