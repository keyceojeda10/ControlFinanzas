/* ══ MEDIR A LUCAS ════════════════════════════════════════════════════════════
 * Qué se le pide (`lucas_mensaje`), qué hace de verdad (`lucas_accion`) y qué
 * no sabe hacer (`lucas_no_puede`). Lo lee `.auditoria/lucas-uso.mjs`.
 * Plan 2026-12-04-lucas-super-empleado, Task 8. */
import { esDelCuaderno } from '@/lib/lucas/crear-prestamo'

/** La metadata de un mensaje, al terminar el bucle. Tokens null = no se supo. */
export function metaDelMensaje({ rol, plan, enPrueba, meta, modelo }) {
  const usage = meta?.usage
  return {
    rol, plan, enPrueba: !!enPrueba,
    vueltas: meta?.vueltas ?? 0,
    herramientas: meta?.herramientas ?? [],
    tokensEntrada: usage ? usage.entrada ?? null : null,
    tokensSalida: usage ? usage.salida ?? null : null,
    rechazos: meta?.rechazos?.length ?? 0,
    modelo,
  }
}

/** La metadata de una acción o plan confirmado. `cuaderno` = préstamos que ya venían de antes. */
export function metaDeLaAccion({ pasos = [], resultados = [], hoy }) {
  const malo = resultados.find((r) => !r.ok && !r.pendiente)
  return {
    pasos: pasos.map((p) => p.tool),
    ok: resultados.length > 0 && resultados.every((r) => r.ok),
    falloEn: malo ? malo.paso : null,
    cuaderno: pasos.filter((p) => p.tool === 'crear_prestamo' && esDelCuaderno(p.input ?? {}, hoy)).length,
  }
}
