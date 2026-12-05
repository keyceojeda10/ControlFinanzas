-- Las conversaciones con Lucas, por persona (Carlos, 5 dic 2026).
-- Solo crea una tabla nueva: no toca ninguna existente. Aplicar ANTES del código.
CREATE TABLE `LucasConversacion` (
    `id` VARCHAR(191) NOT NULL,
    `organizationId` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `titulo` VARCHAR(120) NOT NULL,
    `mensajes` LONGTEXT NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `LucasConversacion_organizationId_userId_updatedAt_idx`(`organizationId`, `userId`, `updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
