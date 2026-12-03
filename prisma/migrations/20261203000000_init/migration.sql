-- CreateTable
CREATE TABLE "persona" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255),

    CONSTRAINT "persona_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguimiento_verificacion" (
    "id" SERIAL NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "clientes" VARCHAR(255),
    "numero_expediente" VARCHAR(255),
    "fecha_entrada" DATE,
    "fecha_vencimiento" DATE,
    "horas_previstas" DOUBLE PRECISION,
    "progreso" VARCHAR(255),
    "horas_realizadas" DOUBLE PRECISION,
    "numero_dictamen" DOUBLE PRECISION,
    "revisor_tecnico_id" INTEGER,
    "revision_tecnica" BOOLEAN NOT NULL DEFAULT false,
    "fecha_envio" DATE,
    "resultado" VARCHAR(255),
    "equipo" VARCHAR(255),
    "importe" VARCHAR(255),
    "numero_factura" VARCHAR(255),
    "prioridad" VARCHAR(255),
    "fecha_inicio" DATE,
    "tipo_ficha" VARCHAR(255),
    "fecha_finalizado_verificacion" DATE,
    "dias_trabajo" DOUBLE PRECISION,
    "fecha_fin_prevista" DATE,
    "dias_pausados" DOUBLE PRECISION DEFAULT 0,
    "fecha_pausa" DATE,
    "asignado_notificado" VARCHAR(255),
    "progreso_notificado" VARCHAR(255),
    "cliente_compartido_id" VARCHAR(255),
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modificado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seguimiento_verificacion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seguimiento_preacuerdo" (
    "id" SERIAL NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "descripcion" TEXT,
    "progreso" VARCHAR(255) DEFAULT 'No iniciado',
    "fecha_entrada" DATE DEFAULT CURRENT_DATE,
    "fecha_vencimiento" DATE,
    "notas" TEXT,
    "acuerdo_texto" VARCHAR(255),
    "acuerdo_opcion" VARCHAR(255),
    "cliente" VARCHAR(255),
    "prioridad" VARCHAR(255),
    "presupuesto_crm_expediente" VARCHAR(255),
    "fecha_envio_pre" DATE,
    "fecha_oferta_firmada" DATE,
    "confirmacion_paso_verificacion" VARCHAR(255),
    "fecha_inicio" DATE,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modificado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seguimiento_preacuerdo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "adjunto" (
    "id" SERIAL NOT NULL,
    "nombre" VARCHAR(255) NOT NULL,
    "tipo_mime" VARCHAR(255) NOT NULL,
    "tamano" INTEGER NOT NULL,
    "contenido" BYTEA NOT NULL,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verificacion_id" INTEGER,
    "preacuerdo_id" INTEGER,

    CONSTRAINT "adjunto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comentario" (
    "id" SERIAL NOT NULL,
    "texto" TEXT NOT NULL,
    "autor" VARCHAR(255) NOT NULL,
    "creado" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verificacion_id" INTEGER,
    "preacuerdo_id" INTEGER,

    CONSTRAINT "comentario_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "_VerificacionVerificadores" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_VerificacionVerificadores_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateTable
CREATE TABLE "_PreacuerdoAsignadoA" (
    "A" INTEGER NOT NULL,
    "B" INTEGER NOT NULL,

    CONSTRAINT "_PreacuerdoAsignadoA_AB_pkey" PRIMARY KEY ("A","B")
);

-- CreateIndex
CREATE UNIQUE INDEX "persona_email_key" ON "persona"("email");

-- CreateIndex
CREATE INDEX "adjunto_verificacion_id_idx" ON "adjunto"("verificacion_id");

-- CreateIndex
CREATE INDEX "adjunto_preacuerdo_id_idx" ON "adjunto"("preacuerdo_id");

-- CreateIndex
CREATE INDEX "comentario_verificacion_id_idx" ON "comentario"("verificacion_id");

-- CreateIndex
CREATE INDEX "comentario_preacuerdo_id_idx" ON "comentario"("preacuerdo_id");

-- CreateIndex
CREATE INDEX "_VerificacionVerificadores_B_index" ON "_VerificacionVerificadores"("B");

-- CreateIndex
CREATE INDEX "_PreacuerdoAsignadoA_B_index" ON "_PreacuerdoAsignadoA"("B");

-- AddForeignKey
ALTER TABLE "seguimiento_verificacion" ADD CONSTRAINT "seguimiento_verificacion_revisor_tecnico_id_fkey" FOREIGN KEY ("revisor_tecnico_id") REFERENCES "persona"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_verificacion_id_fkey" FOREIGN KEY ("verificacion_id") REFERENCES "seguimiento_verificacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_preacuerdo_id_fkey" FOREIGN KEY ("preacuerdo_id") REFERENCES "seguimiento_preacuerdo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_verificacion_id_fkey" FOREIGN KEY ("verificacion_id") REFERENCES "seguimiento_verificacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_preacuerdo_id_fkey" FOREIGN KEY ("preacuerdo_id") REFERENCES "seguimiento_preacuerdo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_VerificacionVerificadores" ADD CONSTRAINT "_VerificacionVerificadores_A_fkey" FOREIGN KEY ("A") REFERENCES "persona"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_VerificacionVerificadores" ADD CONSTRAINT "_VerificacionVerificadores_B_fkey" FOREIGN KEY ("B") REFERENCES "seguimiento_verificacion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PreacuerdoAsignadoA" ADD CONSTRAINT "_PreacuerdoAsignadoA_A_fkey" FOREIGN KEY ("A") REFERENCES "persona"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "_PreacuerdoAsignadoA" ADD CONSTRAINT "_PreacuerdoAsignadoA_B_fkey" FOREIGN KEY ("B") REFERENCES "seguimiento_preacuerdo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Cada adjunto y cada comentario pertenece exactamente a un elemento de una de las dos listas
ALTER TABLE "adjunto" ADD CONSTRAINT "adjunto_un_elemento_chk" CHECK (num_nonnulls("verificacion_id", "preacuerdo_id") = 1);
ALTER TABLE "comentario" ADD CONSTRAINT "comentario_un_elemento_chk" CHECK (num_nonnulls("verificacion_id", "preacuerdo_id") = 1);
