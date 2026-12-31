'use client'

// El botón que abre la HOJA de plantillas, en vez de disparar el mensaje.
//
// `BotonWhatsApp` genera el texto y salta a WhatsApp de una vez: el cobrador
// no ve lo que va a mandar hasta que ya está en el chat del cliente. Es el
// defecto que la hoja arregla —leerlo antes de mandarlo, y poder retocarlo—,
// y en el recibo de pago importa más que en ningún otro sitio: ahí el mensaje
// lleva cifras.
//
// Se queda con la misma pinta que el viejo a propósito: quien lleva meses
// cobrando busca el botón verde donde siempre estuvo. Lo que cambia es a dónde
// lleva, no dónde está.

import IconoWhatsApp from '@/components/ui/IconoWhatsApp'

const WA_ICON = <IconoWhatsApp size={17} />

export default function BotonAbrirHojaWA({ onClick, texto = 'Enviar confirmación por WhatsApp' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center justify-center gap-2 px-4 h-10 rounded-[12px] text-sm font-medium transition-all duration-150 cursor-pointer w-full bg-[#25d366] hover:bg-[#1da855] text-white"
    >
      {WA_ICON}
      {texto}
    </button>
  )
}
