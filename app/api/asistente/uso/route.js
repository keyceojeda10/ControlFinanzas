import { NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/prisma'
import { cupoLucas, usadosHoy, regaloActivo } from '@/lib/lucas/cupo'
import { enPrueba } from '@/lib/adicionales'
import { getCachedContexto } from '@/lib/asistente-cache'
import { getUtcOffset } from '@/lib/i18n'

export const dynamic = 'force-dynamic'

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: 'No autorizado' }, { status: 401 })

  const { organizationId: orgId, plan } = session.user

  // El cupo del día, contado en la base (lib/lucas/cupo.js, Task 2).
  const org = await prisma.organization.findUnique({ where: { id: orgId }, select: { planDemoHasta: true } })
  const limite = cupoLucas({ plan, enPrueba: enPrueba(org) })
  const used = await usadosHoy(prisma, orgId, session.user.country ?? 'co')
  const restantes = Math.max(0, limite - used)

  // Alertas del contexto cacheado — costo ~0 si ya está en cache, null si no
  let alertas = null
  try {
    const ctx = getCachedContexto(orgId)
    if (ctx) {
      /* Contra lo que TOCA cobrar hoy (la cifra del Inicio), no contra la suma de
         todas las cuotas de la cartera: con aquello este porcentaje no pasaba del
         5 % ningún día y la sugerencia «solo llevo X % de mi meta» salía siempre.
         Un día sin cobro no tiene meta: 100, y la sugerencia no sale. */
      const pctCobroHoy = ctx.kpis.esperadoHoy > 0
        ? Math.round((ctx.kpis.cobroHoy / ctx.kpis.esperadoHoy) * 100)
        : 100
      alertas = {
        clientesMora: ctx.kpis.clientesMora,
        clientesSinRuta: ctx.alertas.clientesSinRuta,
        prestamosSinPagos: ctx.alertas.prestamosSinPagos,
        pctCobroHoy,
        diaSemana: new Date(Date.now() - Math.abs(getUtcOffset(session.user.country ?? 'co')) * 60 * 60 * 1000).getDay(),
      }
    }
  } catch {}

  // Regalo activo (extendido hasta 31 de enero 2027): la pantalla dice «Sin límite hasta el 31».
  return NextResponse.json({ success: true, data: { limite, usado: used, restantes, alertas, plan, regalo: regaloActivo() ? { hasta: '2027-01-31' } : null } })
}
