# Capital correcto desde el arranque — diseño

Fecha: 4 dic 2026 · Pedido por: Carlos (dueño) · Estado: borrador para aprobar

## Por qué

La caja de un negocio nuevo miente desde el primer día, y la gente deja de
confiar justo cuando vamos a meterle más plata a la publicidad. Carlos:
«hay que hacerlo de manera simple, correcta… que quede correcto sobre la cuenta
de los usuarios». Es el primero de dos trabajos. El segundo es que Lucas pase la
cuenta, y Lucas va a cargar justo los préstamos viejos que hoy descuadran la
caja, así que esta regla tiene que quedar bien antes.

## Lo que pasa hoy (medido en producción, solo lectura, 4 dic 2026)

1. **El asistente pregunta el capital al principio:** «¿Con cuánto dinero
   arrancas?». Es el paso 2 de 4, ANTES de «Trae tus préstamos»
   (`components/onboarding/wizard/WizardCapital.jsx`). La guía de inicio tiene
   además la misión «Registra tu capital».
2. **Por decisión de Carlos del 18 oct (opción A), un préstamo que se pasa del
   cuaderno sí mueve el capital.**
   - Lo prestado sale y lo abonado entra.
   - Se decidió así porque volverlo neutro obligaba a revisar todas las vías
     que deshacen un desembolso (borrar, cancelar, editar, renovar), con riesgo
     de inventar plata.
   - Para que la caja cuadre ya existe **«¿Cuánta plata tienes hoy para
     prestar?»** (`lib/dinero/plata-de-hoy.js`, `anotarPlataDeHoy`). Asienta lo
     que falta para que la caja diga exactamente esa cifra, absorbiendo lo que
     está en la calle.
   - Sale en el Inicio, al final del migrador, del Excel y de «Cargar cartera».
   - **Solo se pregunta si la caja está en negativo y el negocio nunca anotó
     capital inicial ni una entrada de plata.**
3. **Por eso falla.** Quien contestó el capital al principio ya «lo dijo». Si
   después pasa el cuaderno, la caja le baja y la pregunta ya no le sale.
   - De 222 negocios que declararon capital desde el 1 oct, **48 cargaron
     después préstamos que habían empezado antes de declarar**, y a todos la
     caja les bajó. Desglosado al peso (Task 0 del plan): declaró $8.000.000 al
     abrir la cuenta, pasó 22 préstamos de septiembre en dos días y la caja le
     bajó $6.710.000 ($10.750.000 prestados − $4.040.000 de abonos previos).
     9 de esos 22 entraron por el formulario sin ninguna marca de «viejo».
   - ⚠ Una primera medición (50 negocios, ejemplo de $13.500.000) contaba
     préstamos NUEVOS anotados con días de atraso. Ese negocio estaba bien.
   - Un negocio declaró **$500**, seguramente queriendo decir $500.000.
4. **El capital no tiene cuenta.**
   - `/api/capital` guarda `capital_inicial` sin cuenta a propósito, y
     `anotarPlataDeHoy` tampoco la pone.
   - Los 98 registrados desde el 1 nov quedaron en «Capital sin repartir».
   - Al prestar por Nequi, la app puede decir «faltan» en esa cuenta.

## ¿Hace falta pedirla? ¿Se puede deducir?

Carlos preguntó si se puede intuir sola. Una parte sí y otra no.

- **Lo que está en la calle** se saca de los préstamos y ya se calcula.
- **Lo que tiene en la mano y en el banco** no lo ve ninguna pantalla: un
  préstamo dice cuánto le deben, no cuántos billetes guarda.

Casi nada del día a día usa esa cifra. El fajo, lo cobrado, la entrega de la
noche, los cierres y la ganancia salen de lo que pasa en el día. La cifra solo
alimenta:

- «Para prestar / En caja»;
- el freno de capital insuficiente (`Organization.capitalEstricto`, apagado
  salvo en quien lo activó).

## La regla

> **La cifra que dices es la foto de hoy: lo que pasó antes ya está dentro.**

Se construye sobre lo que ya existe (`anotarPlataDeHoy`), sin cambiar el modelo
de las cuentas:

- Al contestar, la caja queda exactamente en lo que la persona dijo. Lo
  cargado, cobrado o gastado antes queda absorbido.
- De ahí en adelante todo se mueve como siempre: un préstamo nuevo resta, un
  cobro entra y un gasto sale.
- Los préstamos viejos que se carguen DESPUÉS de la foto siguen moviendo la
  caja (opción A del 18 oct). Al terminar esa carga se vuelve a preguntar la
  plata de hoy (decisión de Carlos, 4 dic: opción 1, abajo).

## Cuándo se pregunta (decisión del 4 dic 2026)

**Al entregar el primer préstamo nuevo**, no al registrarse. Carlos pidió «lo
correcto y lógico»; razones:

1. Es el único momento en que la cifra hace falta: va a salir plata.
2. Es cuando la persona la sabe, porque está a punto de sacarla.
3. Lo que cargó antes (casi siempre el cuaderno entero) queda absorbido sin
   preguntarle qué es viejo.
4. Es un paso menos al empezar, que es donde se va la gente.

Cambios que esto trae:

- El paso «¿Con cuánto dinero arrancas?» sale del asistente, que queda en:
  ¿Quién cobra? · Trae tus préstamos · Listo.
- La misión «Registra tu capital» sale de la guía.

Riesgo conocido: quien puso capital se activó más (45 % contra 11 %). Se cree
que es correlación; se mide con la misma cohorte tres semanas después del
cambio.

### La hoja (boceto)

Sale al deslizar «Entregar» cuando se cumplen tres cosas:

- es el primer préstamo que NO viene de antes;
- quien lo entrega es el dueño;
- el negocio nunca dijo su plata (`yaDijoSuPlata` es falso).

```
  Vas a entregar $500.000

  Antes de este préstamo, ¿cuánta plata tenías
  para prestar?

  Efectivo                         $ 800.000
  Nequi                            $ 200.000
  + Otra cuenta

  Tenías                           $ 1.000.000
  Te queda después de entregar     $   500.000

  [         Entregar $500.000         ]
            Ahora no
```

- **Orden:** la foto se asienta primero y el préstamo después, en la misma
  operación. El préstamo resta de la cifra declarada.
- **Cuentas:**
  - El efectivo viene puesto.
  - La cuenta de la que sale el préstamo viene abierta.
  - Las demás salen con «+ Otra cuenta» (las que ya tiene el negocio en
    `MetodoPago`).
  - Cada cuenta queda con su monto, no en «Capital sin repartir».
- **Cifras que no cuadran:**
  - Si lo que dice es menor a lo que va a entregar, se avisa: «Con $300.000 no
    te alcanza para $500.000. ¿Lo corriges?». No se bloquea.
  - Si una cifra es menor a $10.000, se pregunta «¿Quisiste decir $500.000?».
  - Se usan los mismos atajos y el modo rápido del negocio.
- **«Ahora no»:** el préstamo se entrega igual y la hoja no vuelve a salir en
  cada préstamo. Queda la pregunta que ya existe en el Inicio
  (`PreguntaPlataDeHoy`), que pide la plata **de hoy**, no la de antes del
  primer préstamo. Así lo prestado entre medias queda absorbido igual que todo
  lo anterior.
- **Si el préstamo lo entrega un cobrador,** no ve la hoja. El préstamo sale y
  el dueño ve la pregunta en su Inicio.
- **Quien ya dijo su plata** (todos los negocios de hoy que la anotaron) no la
  ve nunca.

### En el formulario del préstamo

El interruptor «Ya había pagado algo antes / Migrar un préstamo con abonos
previos» pasa a decir:

```
  Ya venía de antes                                  [ ]
  Lo prestaste antes de usar la app.
     (al marcarlo, igual que hoy: fecha real y lo que ya te abonó)
```

Manda la marca que ya existe, `yaEstabaEnLaCalle`:

- hoy la mandan «Pasar el cuaderno» y el lote de fotos;
- el desembolso queda como «(carga masiva)»;
- `prestamosMigrados` y `esAsientoDeMigracion` ya lo leen y lo sacan de lo
  prestado del día.

Un préstamo marcado así no abre la hoja.

## Préstamos viejos cargados DESPUÉS de la foto — Carlos eligió la 1 (4 dic 2026)

`faltaLaPlataDeHoy` deja de exigir «nunca la dijo» al terminar una carga: la
pregunta sale si esa carga bajó la caja, aunque ya la hubiera dicho. En el
Inicio sigue la condición de hoy (negativo y nunca la dijo).

Pasa cuando alguien ya dijo su plata y luego pasa otro cuaderno. Es el caso de
los 48 negocios. Con la opción A del 18 oct, esos préstamos bajan la caja.

| | Cómo | Trae |
|---|---|---|
| **1 (recomendada)** | Sigue la opción A. Al terminar una carga que bajó la caja (migrador, Excel, cargar cartera, Lucas), se vuelve a preguntar «¿Cuánta plata tienes hoy?», aunque ya la haya dicho antes | No toca borrar, cancelar, editar ni renovar. Le pregunta de nuevo solo a quien acaba de cargar. |
| 2 | El préstamo viejo cargado después de la foto no mueve la caja (`noMueveCapital`) | Más «automático», pero deshace la decisión del 18 oct y obliga a revisar todas las vías que deshacen un desembolso. Riesgo de inventar plata. |

## Metas

- La caja de un negocio nuevo dice lo que la persona tiene, al peso, en
  cualquier orden de carga.
- La plata queda repartida en las cuentas que la persona dijo.
- Un paso menos al empezar; la pregunta solo le llega a quien presta plata
  nueva.

## Fuera de alcance

- Lucas: segundo trabajo, con diseño aparte. Usará la misma regla.
- Reescribir la historia. **Ninguna cifra cambia sola.** A los 48 negocios
  medidos se les puede ofrecer la pregunta de hoy o «Cuadrar con lo que
  tengo»; Carlos decide si se les escribe.
- Cambiar «capital en la calle» o «falta por cobrar».
- Las rutas con capital propio: tienen su propio arranque (`/api/capital`,
  `empiezaSuCapital`, `absorberActivos`). La foto es del negocio entero y no
  toca esas bolsas.

## Lo que NO puede pasar

- Que las dos cajas (cobrador y dueño) dejen de decir lo mismo al peso.
- Que un préstamo nuevo entregado DESPUÉS de la foto deje de restar.
- Que un cobro de hoy de un préstamo viejo deje de entrar.
- Que se rompan las rutas con capital propio.
- Que la persona tenga que entender «capital», «desembolso» o «migrado».

## Enfoques considerados

| | Cómo | Resultado |
|---|---|---|
| A (elegido) | Foto «cuánto tienes hoy y dónde» sobre `anotarPlataDeHoy` | Simple, ya probada en producción, no cambia el modelo |
| B | Pedir «todo tu capital, incluido lo de la calle» | Nadie sabe esa cifra |
| C | Corregir por debajo con ajustes ocultos | Nadie entendería de dónde salen los números |
| D | No pedirla nunca | «Para prestar» saldría negativo al primer préstamo nuevo |

Carlos aprobó la dirección el 4 dic 2026 («dale»). El momento (al entregar el
primer préstamo nuevo) fue mi recomendación cuando preguntó «cuál crees que
sea lo correcto y lógico».

## Decisiones mías (para que Carlos las revise)

- Al contestar tarde, se pregunta la plata **de hoy**.
- Un cobrador no contesta por el negocio.
- La foto es del negocio, no de cada ruta.
- Aviso sin bloqueo cuando lo declarado no alcanza para el préstamo.
- Umbral de $10.000 para «¿Quisiste decir…?».

## Lo que queda para quien lo construya

- `anotarPlataDeHoy` por cuenta: un movimiento por cuenta con
  `metodoPago`/`metodoPagoId`, sin romper «Cuadrar con lo que tengo»
  (`lib/dinero/sin-repartir.js`).
- La hoja en `prestamos/nuevo/page.jsx`, antes del deslizador, y la foto más el
  préstamo en una sola transacción en `/api/prestamos`.
- Quitar `WizardCapital` del asistente y la misión `registrar-capital` de
  `/api/onboarding/progreso`, revisando qué más los usa.
- Desglosar en el espejo, al peso, un negocio real de los 48 antes de tocar
  código, y otro después.
