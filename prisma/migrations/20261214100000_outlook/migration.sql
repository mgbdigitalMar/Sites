-- AlterTable
ALTER TABLE "usuario" ADD COLUMN     "token_calendario" VARCHAR(64);

-- CreateTable
CREATE TABLE "evento_outlook" (
    "id" SERIAL NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "entidad" "Entidad" NOT NULL,
    "entidad_id" INTEGER NOT NULL,
    "tipo" VARCHAR(16) NOT NULL,
    "graph_id" VARCHAR(512),
    "firma" VARCHAR(64) NOT NULL,
    "error" TEXT,
    "actualizado" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "evento_outlook_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "evento_outlook_entidad_entidad_id_idx" ON "evento_outlook"("entidad", "entidad_id");

-- CreateIndex
CREATE UNIQUE INDEX "evento_outlook_usuario_id_entidad_entidad_id_tipo_key" ON "evento_outlook"("usuario_id", "entidad", "entidad_id", "tipo");

-- CreateIndex
CREATE UNIQUE INDEX "usuario_token_calendario_key" ON "usuario"("token_calendario");

-- AddForeignKey
ALTER TABLE "evento_outlook" ADD CONSTRAINT "evento_outlook_usuario_id_fkey" FOREIGN KEY ("usuario_id") REFERENCES "usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

