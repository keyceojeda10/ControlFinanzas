-- El seguro se descuenta de lo que se entrega, por negocio (30 nov 2026).
-- Por defecto 0: el seguro va aparte, como hasta hoy.
ALTER TABLE `Organization` ADD COLUMN `seguroSeDescuenta` BOOLEAN NOT NULL DEFAULT false;
