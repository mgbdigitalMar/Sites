import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalParaPrisma = globalThis as unknown as { prisma?: PrismaClient };

function crearCliente() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta la variable de entorno DATABASE_URL");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// En desarrollo el cliente se reutiliza entre recargas; si se regeneró con modelos nuevos
// (p. ej. tras una migración), el guardado ya no los tiene y hay que crear uno nuevo.
const guardado = globalParaPrisma.prisma;
export const prisma = guardado && "festivo" in guardado ? guardado : crearCliente();

if (process.env.NODE_ENV !== "production") globalParaPrisma.prisma = prisma;
