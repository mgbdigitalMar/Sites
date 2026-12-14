import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalParaPrisma = globalThis as unknown as { prisma?: PrismaClient };

function crearCliente() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Falta la variable de entorno DATABASE_URL");
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}

// En desarrollo el cliente se reutiliza entre recargas. Si se regeneró (p. ej. tras una
// migración), su clase ya no es la del módulo recién cargado y hay que crear uno nuevo.
const guardado: { $disconnect(): Promise<void> } | undefined = globalParaPrisma.prisma;
const vigente = guardado instanceof PrismaClient;
if (guardado && !vigente) void guardado.$disconnect().catch(() => {});
export const prisma = vigente ? (guardado as PrismaClient) : crearCliente();

if (process.env.NODE_ENV !== "production") globalParaPrisma.prisma = prisma;
