-- Tabla FestivoRespuesta (28 nov 2026).
-- Plan «Festivos: aviso, víspera, calendario y botón a mano», tarea 2: lo que el
-- dueño contesta al aviso de un festivo. «No cobro» crea además el `Festivo`;
-- «sí cobro» solo queda aquí, para que el aviso no vuelva a preguntar ese día.
-- Una fila por negocio y día (la llave única), y se borra con el negocio.
--
-- Generado con (schema contra el schema anterior, sin tocar ninguna base):
--   npx prisma migrate diff --from-schema <schema.prisma anterior> --to-schema prisma/schema.prisma --script
--
-- Tabla nueva: no toca datos. Aplicar ANTES del código y comprobar el resultado:
--   SHOW CREATE TABLE `FestivoRespuesta`;   -- UNIQUE (organizationId, fecha) y la FK con ON DELETE CASCADE
-- Sin esta tabla, GET /api/festivos sigue dando los festivos (las respuestas salen
-- vacías y queda el error en el log), pero el aviso volvería a preguntar y
-- POST /api/festivos/respuesta daría 500: no desplegar antes.

CREATE TABLE `FestivoRespuesta` (
    `id` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `fecha` DATETIME(3) NOT NULL,
    `cobra` BOOLEAN NOT NULL,
    `usuarioId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `FestivoRespuesta_organizationId_fecha_key`(`organizationId`, `fecha`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `FestivoRespuesta` ADD CONSTRAINT `FestivoRespuesta_organizationId_fkey` FOREIGN KEY (`organizationId`) REFERENCES `Organization`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
