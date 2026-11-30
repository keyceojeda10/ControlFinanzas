-- Ruta.cuentaTransferencia (30 nov 2026).
-- PRESTA MIL: cada ruta cobra a una cuenta distinta (Nequi, llave…), y la cuenta
-- va en los mensajes de cobro y atraso de WhatsApp (lib/whatsapp-plantillas.js,
-- `conCuentaDeLaRuta`). Texto libre, opcional: sin valor el mensaje queda igual.
--
-- Generado con:
--   npx prisma migrate diff --from-schema <schema.prisma anterior> --to-schema prisma/schema.prisma --script
--
-- Columna nueva y nula: no toca datos. Aplicar ANTES del código y comprobar:
--   SHOW COLUMNS FROM `Ruta` LIKE 'cuentaTransferencia';   -- varchar(191), YES (nula)
-- Sin la columna, `prisma generate` del código nuevo la pide en cada consulta a
-- Ruta y la pantalla de rutas (y todo lo que lee una ruta) da 500.

ALTER TABLE `Ruta` ADD COLUMN `cuentaTransferencia` VARCHAR(191) NULL;
