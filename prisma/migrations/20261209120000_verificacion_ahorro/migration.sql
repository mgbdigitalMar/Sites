-- Módulo «Verificación de Ahorro Energético»
-- Sustituye las tablas que copiaban las listas de SharePoint (seguimiento_verificacion,
-- seguimiento_preacuerdo) por el modelo normalizado: cliente, preacuerdo, expediente,
-- usuario, sesion, historial_estado y notificacion.
--
-- Datos existentes:
--   * persona  -> usuario (mismos ids; rol «verificador», sin contraseña: no pueden
--     iniciar sesión hasta que un administrador les ponga correo y contraseña).
--   * festivo  -> se conserva.
--   * Las tablas de las listas solo contenían datos de demostración: se eliminan junto
--     con sus comentarios y adjuntos. Los datos reales se cargan con
--     `npm run importar` (scripts/importar-sharepoint.mjs).

-- CreateEnum
CREATE TYPE "Rol" AS ENUM ('admin', 'coordinacion', 'verificador', 'revisor', 'cliente');

-- CreateEnum
CREATE TYPE "EstadoPreacuerdo" AS ENUM ('no_iniciado', 'en_curso', 'pend_subsanar', 'parado', 'no_continua', 'finalizado');

-- CreateEnum
CREATE TYPE "OfertaCrm" AS ENUM ('pendiente', 'enviada', 'firmada', 'rechazada');

-- CreateEnum
CREATE TYPE "AcuerdoEstado" AS ENUM ('pendiente', 'enviado', 'firmado');

-- CreateEnum
CREATE TYPE "Confirmacion" AS ENUM ('pendiente', 'confirmado');

-- CreateEnum
CREATE TYPE "Equipo" AS ENUM ('pais_vasco', 'alicante', 'madrid');

-- CreateEnum
CREATE TYPE "EstadoExpediente" AS ENUM ('pend_inicio', 'planificacion_tecnica', 'en_verificacion', 'pend_subsanar', 'parado', 'finalizado', 'dictamen_enviado', 'no_dictamen_posible', 'desestimado');

-- CreateEnum
CREATE TYPE "ResultadoDictamen" AS ENUM ('favorable', 'desfavorable', 'fav_inexistente_no_imp', 'no_dictamen');

-- CreateEnum
CREATE TYPE "Entidad" AS ENUM ('preacuerdo', 'expediente');

-- CreateEnum
CREATE TYPE "AmbitoSesion" AS ENUM ('panel', 'portal');

-- CreateEnum
CREATE TYPE "EstadoCorreo" AS ENUM ('no_aplica', 'pendiente', 'enviado', 'error', 'sin_smtp');

-- DropForeignKey
ALTER TABLE "_PreacuerdoAsignadoA" DROP CONSTRAINT "_PreacuerdoAsignadoA_A_fkey";

-- DropForeignKey
ALTER TABLE "_PreacuerdoAsignadoA" DROP CONSTRAINT "_PreacuerdoAsignadoA_B_fkey";

-- DropForeignKey
ALTER TABLE "_VerificacionVerificadores" DROP CONSTRAINT "_VerificacionVerificadores_A_fkey";

-- DropForeignKey
ALTER TABLE "_VerificacionVerificadores" DROP CONSTRAINT "_VerificacionVerificadores_B_fkey";

-- DropForeignKey
ALTER TABLE "adjunto" DROP CONSTRAINT "adjunto_preacuerdo_id_fkey";

-- DropForeignKey
ALTER TABLE "adjunto" DROP CONSTRAINT "adjunto_verificacion_id_fkey";

-- DropForeignKey
ALTER TABLE "comentario" DROP CONSTRAINT "comentario_preacuerdo_id_fkey";

-- DropForeignKey
ALTER TABLE "comentario" DROP CONSTRAINT "comentario_verificacion_id_fkey";

-- DropForeignKey
ALTER TABLE "seguimiento_verificacion" DROP CONSTRAINT "seguimiento_verificacion_revisor_tecnico_id_fkey";

-- Comentarios y adjuntos de las listas de demostración (apuntan a tablas que desaparecen)
DELETE FROM "comentario";
DELETE FROM "adjunto";

-- DropIndex
DROP INDEX "adjunto_verificacion_id_idx";

-- DropIndex
DROP INDEX "comentario_verificacion_id_idx";

-- AlterTable
ALTER TABLE "adjunto" DROP COLUMN "verificacion_id",
ADD COLUMN     "expediente_id" INTEGER,
ADD COLUMN     "subido_por_id" INTEGER,
ADD COLUMN     "visible_cliente" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "comentario" DROP COLUMN "verificacion_id",
ADD COLUMN     "autor_id" INTEGER,
ADD COLUMN     "expediente_id" INTEGER;

-- DropTable
DROP TABLE "_PreacuerdoAsignadoA";

-- DropTable
DROP TABLE "_VerificacionVerificadores";

-- DropTable
DROP TABLE "seguimiento_preacuerdo";

-- DropTable
DROP TABLE "seguimiento_verificacion";

-- CreateTable
CREATE TABLE "cliente" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(255) NOT NULL,
    "alias" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cliente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usuario" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255),
    "hash_contrasena" VARCHAR(255),
    "rol" "Rol" NOT NULL DEFAULT 'verificador',
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "cliente_id" INTEGER,
    "intentos_fallidos" INTEGER NOT NULL DEFAULT 0,
    "bloqueado_hasta" TIMESTAMP(3),
    "ultimo_acceso" TIMESTAMP(3),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "usuario_pkey" PRIMARY KEY ("id")
);

-- persona -> usuario (mismos ids)
INSERT INTO "usuario" ("id", "nombre", "email", "rol")
SELECT "id", "nombre", NULLIF(lower(trim("email")), ''), 'verificador' FROM "persona";
SELECT setval(pg_get_serial_sequence('usuario', 'id'), GREATEST((SELECT COALESCE(MAX("id"), 0) FROM "usuario"), 1), (SELECT COUNT(*) > 0 FROM "usuario"));
DROP TABLE "persona";

-- CreateTable
CREATE TABLE "sesion" (
    "id" VARCHAR(64) NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "ambito" "AmbitoSesion" NOT NULL,
    "expira" TIMESTAMP(3) NOT NULL,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "preacuerdo" (
    "id" SERIAL NOT NULL,
    "codigo" VARCHAR(255) NOT NULL,
    "cliente_id" INTEGER,
    "descripcion" TEXT,
    "notas" TEXT,
    "estado" "EstadoPreacuerdo" NOT NULL DEFAULT 'no_iniciado',
    "estado_desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prioridad" SMALLINT,
    "etiquetas" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "fecha_entrada" DATE DEFAULT CURRENT_DATE,
    "fecha_inicio" DATE,
    "fecha_vencimiento" DATE,
    "fecha_envio_pre" DATE,
    "oferta_crm" "OfertaCrm" NOT NULL DEFAULT 'pendiente',
    "fecha_oferta_firmada" DATE,
    "acuerdo_estado" "AcuerdoEstado",
    "acuerdo_ref" VARCHAR(255),
    "confirmacion_verificacion" "Confirmacion" NOT NULL DEFAULT 'pendiente',
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modificado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "preacuerdo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expediente" (
    "id" SERIAL NOT NULL,
    "numero_expediente" VARCHAR(255) NOT NULL,
    "preacuerdo_id" INTEGER,
    "cliente_id" INTEGER,
    "equipo" "Equipo",
    "tipo_ficha" VARCHAR(32),
    "revisor_tecnico_id" INTEGER,
    "revision_tecnica" BOOLEAN NOT NULL DEFAULT false,
    "estado" "EstadoExpediente" NOT NULL DEFAULT 'pend_inicio',
    "estado_desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prioridad" SMALLINT,
    "fecha_entrada" DATE DEFAULT CURRENT_DATE,
    "fecha_inicio" DATE,
    "fecha_vencimiento" DATE,
    "horas_previstas" DECIMAL(8,2),
    "horas_realizadas" DECIMAL(8,2),
    "n_dictamen" INTEGER,
    "fecha_envio_dictamen" DATE,
    "resultado" "ResultadoDictamen",
    "fecha_finalizado" DATE,
    "importe" DECIMAL(12,2),
    "descuento_pct" DECIMAL(5,2),
    "n_factura" VARCHAR(255),
    "no_facturable" BOOLEAN NOT NULL DEFAULT false,
    "notas_verificador" TEXT,
    "dias_trabajo" INTEGER,
    "dias_pausados" INTEGER NOT NULL DEFAULT 0,
    "fecha_pausa" DATE,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modificado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expediente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "historial_estado" (
    "id" SERIAL NOT NULL,
    "entidad" "Entidad" NOT NULL,
    "entidad_id" INTEGER NOT NULL,
    "estado_anterior" VARCHAR(64),
    "estado_nuevo" VARCHAR(64) NOT NULL,
    "usuario_id" INTEGER,
    "usuario_nombre" VARCHAR(255) NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "historial_estado_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notificacion" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "tipo" VARCHAR(32) NOT NULL,
    "clave" VARCHAR(255) NOT NULL,
    "entidad" "Entidad" NOT NULL,
    "entidad_id" INTEGER NOT NULL,
    "titulo" VARCHAR(255) NOT NULL,
    "texto" TEXT NOT NULL,
    "leida" BOOLEAN NOT NULL DEFAULT false,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "correo" "EstadoCorreo" NOT NULL DEFAULT 'pendiente',
    "correo_error" TEXT,
    "correo_fecha" TIMESTAMP(3),

    CONSTRAINT "notificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_PreacuerdoAsignados" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_PreacuerdoAsignados_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_ExpedienteVerificadores" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_ExpedienteVerificadores_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "cliente_nombre_key" ON "cliente"("nombre");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_email_key" ON "usuario"("email");

-- CreateIndex
CREATE INDEX "sesion_usuario_id_idx" ON "sesion"("usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "preacuerdo_codigo_key" ON "preacuerdo"("codigo");

-- CreateIndex
CREATE INDEX "preacuerdo_cliente_id_idx" ON "preacuerdo"("cliente_id");

-- CreateIndex
CREATE INDEX "preacuerdo_estado_idx" ON "preacuerdo"("estado");

-- CreateIndex
CREATE UNIQUE INDEX "expediente_numero_expediente_key" ON "expediente"("numero_expediente");

-- CreateIndex
CREATE UNIQUE INDEX "expediente_preacuerdo_id_key" ON "expediente"("preacuerdo_id");

-- CreateIndex
CREATE INDEX "expediente_cliente_id_idx" ON "expediente"("cliente_id");

-- CreateIndex
CREATE INDEX "expediente_estado_idx" ON "expediente"("estado");

-- CreateIndex
CREATE INDEX "expediente_revisor_tecnico_id_idx" ON "expediente"("revisor_tecnico_id");

-- CreateIndex
CREATE INDEX "historial_estado_entidad_entidad_id_idx" ON "historial_estado"("entidad", "entidad_id");

-- CreateIndex
CREATE INDEX "notificacion_usuario_id_leida_idx" ON "notificacion"("usuario_id", "leida");

-- CreateIndex
CREATE INDEX "notificacion_correo_idx" ON "notificacion"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "notificacion_usuario_id_clave_key" ON "notificacion"("usuario_id", "clave");

-- CreateIndex
CREATE INDEX "_PreacuerdoAsignados_B_index" ON "_PreacuerdoAsignados"("B");

-- CreateIndex
CREATE INDEX "_ExpedienteVerificadores_B_index" ON "_ExpedienteVerificadores"("B");

-- CreateIndex
CREATE INDEX "adjunto_expediente_id_idx" ON "adjunto"("expediente_id");

-- CreateIndex
CREATE INDEX "comentario_expediente_id_idx" ON "comentario"("expediente_id");

-- AddForeignKey
ALTER TABLE "usuario" ADD CONSTRAINT "usuario_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesion" ADD CONSTRAINT "sesion_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "preacuerdo" ADD CONSTRAINT "preacuerdo_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente" ADD CONSTRAINT "expediente_preacuerdo_id_fkey" FOREIGN KEY ("preacuerdo_id") REFERENCES "preacuerdo"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente" ADD CONSTRAINT "expediente_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "cliente"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "expediente" ADD CONSTRAINT "expediente_revisor_tecnico_id_fkey" FOREIGN KEY ("revisor_tecnico_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "historial_estado" ADD CONSTRAINT "historial_estado_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_autor_id_fkey" FOREIGN KEY ("autor_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_expediente_id_fkey" FOREIGN KEY ("expediente_id") REFERENCES "expediente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_preacuerdo_id_fkey" FOREIGN KEY ("preacuerdo_id") REFERENCES "preacuerdo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_subido_por_id_fkey" FOREIGN KEY ("subido_por_id") REFERENCES "usuario"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_expediente_id_fkey" FOREIGN KEY ("expediente_id") REFERENCES "expediente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_preacuerdo_id_fkey" FOREIGN KEY ("preacuerdo_id") REFERENCES "preacuerdo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notificacion" ADD CONSTRAINT "notificacion_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PreacuerdoAsignados" ADD CONSTRAINT "_PreacuerdoAsignados_A_fkey" FOREIGN KEY ("A") REFERENCES "preacuerdo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PreacuerdoAsignados" ADD CONSTRAINT "_PreacuerdoAsignados_B_fkey" FOREIGN KEY ("B") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ExpedienteVerificadores" ADD CONSTRAINT "_ExpedienteVerificadores_A_fkey" FOREIGN KEY ("A") REFERENCES "expediente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_ExpedienteVerificadores" ADD CONSTRAINT "_ExpedienteVerificadores_B_fkey" FOREIGN KEY ("B") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Catálogo de clientes (semilla). `alias` recoge otras grafías usadas en SharePoint.
INSERT INTO "cliente" ("nombre", "alias") VALUES
  ('Enerlyeco', ARRAY[]::TEXT[]),
  ('Dyneff', ARRAY[]::TEXT[]),
  ('Delcae', ARRAY[]::TEXT[]),
  ('Inmarepro (CAEconsultores)', ARRAY['inmarepro (CAE consultores)', 'Inmarepro']),
  ('Stratenergy', ARRAY[]::TEXT[]),
  ('Greenflex', ARRAY[]::TEXT[]),
  ('Effic', ARRAY['EFFIC']),
  ('Dosfer', ARRAY[]::TEXT[]),
  ('Elio', ARRAY[]::TEXT[]),
  ('MCcuadrado', ARRAY[]::TEXT[]),
  ('Fenie', ARRAY[]::TEXT[]),
  ('Eprogram', ARRAY[]::TEXT[]),
  ('Global', ARRAY[]::TEXT[]),
  ('SYLTEC', ARRAY[]::TEXT[]),
  ('STX', ARRAY[]::TEXT[]),
  ('Vivendio', ARRAY[]::TEXT[]),
  ('ACT COMMODITIES', ARRAY[]::TEXT[]),
  ('Nexus', ARRAY['NEXUS ENERGÍA', 'NEXUS ENERGIA']),
  ('Leyton', ARRAY[]::TEXT[]),
  ('CAEX', ARRAY[]::TEXT[]),
  ('CAEX (NATURGY)', ARRAY[]::TEXT[]),
  ('I2SER', ARRAY[]::TEXT[]),
  ('SINCEO2', ARRAY[]::TEXT[]),
  ('CAES DIGITAL (TRADEA)', ARRAY['CAES DIGITAL']),
  ('NATURGY Retail', ARRAY['NATURGY Retaill']),
  ('NATURGY Industrial', ARRAY[]::TEXT[]),
  ('EDISON', ARRAY[]::TEXT[]),
  ('ALIOENERGIA', ARRAY['ALIONERGIA']),
  ('DISA', ARRAY[]::TEXT[]),
  ('AXOIL-NIEVES ENERGIA', ARRAY['NIEVES ENERGIA-AXOIL']),
  ('AYLUZ', ARRAY[]::TEXT[]),
  ('AAACAE (antes Mancae)', ARRAY['MANCAE', 'AAACAE']),
  ('URIA INGENIERIA', ARRAY[]::TEXT[]),
  ('GRECERT', ARRAY[]::TEXT[]),
  ('SOCOTEC', ARRAY[]::TEXT[]),
  ('ALFACAE', ARRAY[]::TEXT[]),
  ('BALANTIA', ARRAY['BALANTIA (IBERDROLA)']);
