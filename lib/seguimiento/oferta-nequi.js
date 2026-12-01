/* ── EL 35 % POR DEJAR EL NEQUI GUARDADO ─────────────────────────────────────
 *
 * Decisión de Carlos (12 oct 2026): 35 %, no 50 %. Medido ese día: de 8
 * negocios con Nequi guardado siguen pagando los 8; de 68 que pagan a mano,
 * 46. Se paga solo si 1 de cada 3 renueva un mes más.
 *
 * ⚠ UNA VEZ Y AL PRIMER COBRO AUTOMÁTICO. Se monta como precio preferencial
 *   temporal «por 1 cobro» (el mismo camino del superadmin, `leerPreferencial`)
 *   que empieza en el próximo periodo: si guarda el Nequi estando vencido, el
 *   cobro de ese momento ya sale con descuento; si está al día, el siguiente.
 *   Así nadie guarda el Nequi, cobra el descuento y lo borra antes de pagar.
 *
 * ⚠ NO PISA UN PRECIO PREFERENCIAL VIGENTE. Uno definitivo se perdería al
 *   vencer el temporal. Si ya tiene uno, se marca `sin_aplicar` y se le avisa a
 *   Carlos para que lo decida él.
 *
 * Se llama desde las TRES vías que guardan el medio de pago: `fuente`, `token`
 * y `nequi` (app/api/pagos/wompi/*). Arreglar una y dejar las otras es el error
 * que este repo ya pagó dos veces.
 */

import { prisma } from '@/lib/prisma'
import { selectPrecio, inicioDelPeriodo, precioMensual, estadoPreferencial, leerPreferencial } from '@/lib/precio-plan'
import { sendMessage } from '@/lib/telegram'
import { ultimoPago } from '@/lib/cobro-intento'
import { planDelCobro } from '@/lib/plan-del-cobro'
import { precioConDescuento, DESCUENTO_NEQUI } from './reglas'
import { enSegundoMes, DESCUENTO_SEGUNDO_MES } from './segundo-mes'
import { promoFinDeAnoVigente, entraEnPromoFinDeAno } from './promo-fin-de-ano'

export async function aplicarOfertaNequi(organizationId, { ahora = new Date(), planElegido = null } = {}) {
  try {
    const seg = await prisma.seguimientoOrg.findUnique({ where: { organizationId } })
    /* ⚠ EL 50 % DEL SEGUNDO MES (segundo-mes.js) es esta misma oferta, más
       grande, y no necesita la campaña: le toca a quien va en su primer mes
       pagado y guarda el medio a tiempo. `ignorarFuente` porque las tres rutas
       guardan el medio ANTES de llamar aquí. Una sola vez por negocio: si ya
       se aplicó alguna oferta, no hay otra. */
    const segundoMes = seg?.ofertaNequi !== 'aplicada'
      && await enSegundoMes(prisma, organizationId, { ahora, gateway: 'wompi', ignorarFuente: true })
    /* La promo de fin de año (promo-fin-de-ano.js) es esta misma oferta para
       quien no la tenía disponible: se confirma abajo, con su vencimiento. */
    const porPromo = !segundoMes && seg?.ofertaNequi !== 'disponible'
      && promoFinDeAnoVigente(ahora) && seg?.ofertaNequi !== 'aplicada' && seg?.ofertaNequi !== 'sin_aplicar'
    if (!segundoMes && seg?.ofertaNequi !== 'disponible' && !porPromo) return { aplicada: false, motivo: 'sin_oferta' }
    const descuento = segundoMes ? DESCUENTO_SEGUNDO_MES : DESCUENTO_NEQUI

    const org = await prisma.organization.findUnique({
      where: { id: organizationId },
      select: {
        nombre: true, plan: true, planOriginal: true, ...selectPrecio,
        suscripciones: { orderBy: { fechaVencimiento: 'desc' }, take: 1, select: { estado: true, fechaVencimiento: true } },
      },
    })
    if (!org) return { aplicada: false, motivo: 'sin_org' }
    /* Vencido hace más de 30 días, o sin plan: fuera de la promo. El precio
       preferencial lo decide el bloque de abajo, como siempre (sin_aplicar). */
    if (porPromo && !entraEnPromoFinDeAno({ ahora, ofertaNequi: seg?.ofertaNequi ?? null, fechaVencimiento: org.suscripciones[0]?.fechaVencimiento ?? null })) {
      return { aplicada: false, motivo: 'sin_oferta' }
    }

    const estado = estadoPreferencial(org, ahora)
    if (estado === 'definitivo' || estado === 'temporal') {
      await prisma.seguimientoOrg.upsert({ where: { organizationId }, create: { organizationId, ofertaNequi: 'sin_aplicar', ofertaNequiAt: ahora }, update: { ofertaNequi: 'sin_aplicar', ofertaNequiAt: ahora } })
      await sendMessage(`<b>${org.nombre}</b> guardó su Nequi con la oferta del ${descuento * 100} %, pero ya tiene un precio preferencial (${estado}). No se aplicó: decídelo en el superadmin.`, null, 'escalamiento').catch(() => null)
      return { aplicada: false, motivo: 'ya_tiene_preferencial' }
    }

    /* ⚠ EL PLAN QUE SE VA A COBRAR, con la MISMA regla del cobro. Con
       `org.plan` a secas, a quien está en prueba (tiene `planOriginal`) o elige
       otro plan en la hoja el preferencial le quedaba en otro plan y el 35 % no
       se aplicaba: `preferencialVigente` compara el plan. */
    const plan = planDelCobro({ org, pagada: await ultimoPago(organizationId), planElegido })
    if (!plan) return { aplicada: false, motivo: 'sin_plan' }
    const inicio = inicioDelPeriodo(org.suscripciones[0] ?? null, ahora)
    const { lista } = precioMensual(org, plan, inicio)
    const leido = leerPreferencial(
      { plan, precio: precioConDescuento(lista, descuento), cobros: 1, nota: segundoMes ? `Segundo mes ${descuento * 100} % por cobro automático` : porPromo ? `Promo de fin de año ${descuento * 100} % por Nequi guardado` : `Oferta ${descuento * 100} % por Nequi guardado (seguimiento)` },
      { inicio, country: org.country ?? 'co' },
    )
    if (leido.error) return { aplicada: false, motivo: leido.error }

    await prisma.$transaction([
      prisma.organization.update({ where: { id: organizationId }, data: leido.data }),
      prisma.seguimientoOrg.upsert({ where: { organizationId }, create: { organizationId, ofertaNequi: 'aplicada', ofertaNequiAt: ahora }, update: { ofertaNequi: 'aplicada', ofertaNequiAt: ahora } }),
    ])
    return { aplicada: true, precio: leido.data.precioPreferencial, lista, segundoMes }
  } catch (e) {
    /* Nunca tumba el guardado del medio de pago: el descuento se puede poner a
       mano; un Nequi que no se guarda por esto, no. */
    console.error('[oferta-nequi]', organizationId, e?.message)
    return { aplicada: false, motivo: 'error' }
  }
}
