'use client'
// app/(dashboard)/whatsapp/page.jsx — Centro de Cobro WhatsApp (#10).

import { CabeceraDetalle } from '@/components/armazon/CabeceraInicio'
import CentroWhatsApp from '@/components/whatsapp/CentroWhatsApp'

export default function WhatsAppCentroPage() {
  return (
    <div>
      <CabeceraDetalle titulo="Centro de WhatsApp" />
      <CentroWhatsApp />
    </div>
  )
}
