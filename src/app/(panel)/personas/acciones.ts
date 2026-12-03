"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";

export async function crearPersona(_estado: string | null, formData: FormData): Promise<string | null> {
  const nombre = String(formData.get("nombre") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim() || null;
  if (!nombre) return "Indique el nombre.";
  if (nombre.length > 255 || (email && email.length > 255)) return "Máximo 255 caracteres.";
  try {
    await prisma.persona.create({ data: { nombre, email } });
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") return "Ya existe una persona con ese correo.";
    throw e;
  }
  revalidatePath("/", "layout");
  return null;
}

export async function eliminarPersona(id: number): Promise<void> {
  if (!Number.isInteger(id) || id <= 0) return;
  await prisma.persona.deleteMany({ where: { id } });
  revalidatePath("/", "layout");
}
