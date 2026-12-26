'use client'
// app/(dashboard)/whatsapp/page.jsx — Centro de Cobro WhatsApp (#10).

import { CabeceraDetalle } from '@/components/armazon/CabeceraInicio'
import { PastillaProfe } from '@/components/tutoriales/PiezasProfe'
import CentroWhatsApp from '@/components/whatsapp/CentroWhatsApp'

export default function WhatsAppCentroPage() {
  return (
    <div>
      <CabeceraDetalle titulo="Centro de WhatsApp" profe={<PastillaProfe />} />
      <CentroWhatsApp />
    </div>
  )
}
