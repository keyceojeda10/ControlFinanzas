// «Mi plan» rehecha (2 dic 2026). El dueño: «se cobra solo, no vuelves a entrar
// está raro… la distribución está extraña… los planes enredados… y está
// escondida». Lo que se fija aquí es lo que decidió, anclado en el código.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { resolve } from 'path'

const leer = (f) => readFileSync(resolve(__dirname, '../..', f), 'utf8')
const p = leer('app/(dashboard)/configuracion/plan/page.jsx')

describe('Mi plan', () => {
  it('arriba, el estado en el bloque oscuro: al día hasta cuándo y cuánto', () => {
    expect(p).toMatch(/: <>Al día hasta el <span style=\{\{ color: '#F5B824' \}\}>\{formatFecha\(fechaVenc\)\}<\/span><\/>/)
    // Sin «el 9 de dic se cobran… a tu Nequi»: el cobro automático se dice una vez, abajo.
    expect(p).toMatch(/\{esTrial \? 'Después, cada mes' : 'Próximo pago'\}/)
    expect(p).not.toMatch(/`El \$\{fechaCorta\(fechaVenc\)\} se cobran`/)
  })
  it('una sola pregunta con las dos formas explicadas', () => {
    expect(p).toMatch(/gateway === 'wompi' \? '¿Cómo quieres pagar\?' : '¿Cuánto tiempo pagas\?'/)
    expect(p).not.toMatch(/No vuelves a entrar/)
    expect(p).not.toMatch(/Cada vez que venza/)
  })
  it('la oferta va en el bloque de arriba y el botón dice lo que se cobrará', () => {
    expect(p).not.toMatch(/<SegundoMesMitad/)
    expect(p).toMatch(/const ofertaPrecio = gateway === 'wompi' && estado\?\.ofertaNequi > 0 \? precioDeLaOferta\(estado\?\.proximoCobro, estado\.ofertaNequi\) : null/)
    expect(p).toMatch(/\{formatMoney\(ofertaPrecio\.conOferta\)\} el próximo mes<\/span>/)
  })
  it('con cobro automático: UNA línea discreta y sin pregunta (2 dic 2026, «no dar dedo en la llaga»)', () => {
    expect(p).toMatch(/const automatico = !!estado\?\.cobroAutomatico\?\.conFuente \|\| \(tieneRecurrente && !subCancelada\)/)
    expect(p).not.toMatch(/No tienes que hacer nada/)
    expect(p.match(/<MedioDePagoGuardado /g)).toHaveLength(1)
    expect(p).toMatch(/\{automatico \? null : \(/)
    expect(leer('components/pagos/MedioDePagoGuardado.jsx')).toMatch(/Cobro automático activado · <strong>\{f\.rotulo\}<\/strong>/)
    expect(p).toMatch(/\{!automatico && \(/)
    expect(p).toMatch(/\{automatico && vencido && \(/)
  })
  it('cambiar de plan: primero cada cuánto, luego el plan, un solo botón con el total', () => {
    expect(p).toMatch(/aria-label="Cada cuánto pagas"/)
    expect(p).toMatch(/\{ titulo: 'Cobras solo', keys: \['test', 'starter', 'basic'\] \}/)
    expect(p).toMatch(/\{ titulo: 'Con cobradores', keys: \['growth', 'standard', 'professional'\] \}/)
    expect(p).toMatch(/onClick=\{\(\) => accionPagar\(elegido\)\}/)
    // Pegado abajo, encima de la pastilla y del «+».
    expect(p).toMatch(/bottom: 'calc\(96px \+ env\(safe-area-inset-bottom, 0px\)\)'/)
  })
  it('lo que hacía antes sigue: avisos de Wompi, adicionales, uso, cancelar y soporte', () => {
    for (const x of ["'no-autorizado'", 'Pago procesado', '<AdicionalesPlan', 'label="Lucas IA (hoy)"', 'onClick={cancelarPlanWA}', '>¿Necesitas ayuda?</p>', '<HojaSuscripcion', "searchParams.get('suscribir') !== '1'"]) {
      expect(p, x).toContain(x)
    }
  })
  it('y se encuentra: «Mi plan» arriba en «Más»', () => {
    expect(leer('components/pantallas/PantallaMas.jsx')).toMatch(/<Fila icono="plan"\s+nombre="Mi plan"\s+alto=\{54\} primera onIr=\{ir\('\/configuracion\/plan'\)\} \/>/)
  })
})
