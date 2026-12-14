"use client";

import { Eye, EyeOff, LogIn, ShieldCheck } from "lucide-react";
import { useActionState, useState } from "react";
import type { EstadoAcceso } from "@/app/acceso/acciones";
import { Button, Campo, Input } from "../ui/base";

type Accion = (estado: EstadoAcceso, fd: FormData) => Promise<EstadoAcceso>;

function CampoContrasena({ id, nombre, autoComplete, etiqueta, ayuda }: { id: string; nombre: string; autoComplete: string; etiqueta: string; ayuda?: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <Campo etiqueta={etiqueta} htmlFor={id} ayuda={ayuda}>
      <div className="relative">
        <Input id={id} name={nombre} type={visible ? "text" : "password"} autoComplete={autoComplete} required className="h-11 pr-11" />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-md text-ink-3 hover:text-ink"
          aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </Campo>
  );
}

function MensajeError({ texto }: { texto?: string }) {
  if (!texto) return null;
  return (
    <p role="alert" className="rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger">
      {texto}
    </p>
  );
}

/** Inicio de sesión con correo y contraseña (empleados o clientes) */
export function FormularioAcceso({ accion, siguiente }: { accion: Accion; siguiente?: string }) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  return (
    <form action={enviar} className="space-y-4" noValidate={false}>
      <MensajeError texto={estado.error} />
      {siguiente && <input type="hidden" name="siguiente" value={siguiente} />}
      <Campo etiqueta="Correo electrónico" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" required defaultValue={estado.email} className="h-11" spellCheck={false} />
      </Campo>
      <CampoContrasena id="contrasena" nombre="contrasena" autoComplete="current-password" etiqueta="Contraseña" />
      <Button type="submit" variante="primario" tamano="lg" icono={<LogIn />} disabled={enviando} className="w-full">
        {enviando ? "Entrando…" : "Entrar"}
      </Button>
    </form>
  );
}

/** Alta del primer administrador (solo cuando todavía no hay ninguno) */
export function FormularioPrimerAdmin({ accion }: { accion: Accion }) {
  const [estado, enviar, enviando] = useActionState(accion, {});
  return (
    <form action={enviar} className="space-y-4">
      <MensajeError texto={estado.error} />
      <Campo etiqueta="Nombre y apellidos" htmlFor="nombre">
        <Input id="nombre" name="nombre" autoComplete="name" required className="h-11" />
      </Campo>
      <Campo etiqueta="Correo electrónico" htmlFor="email">
        <Input id="email" name="email" type="email" autoComplete="username" required defaultValue={estado.email} className="h-11" spellCheck={false} />
      </Campo>
      <CampoContrasena id="contrasena" nombre="contrasena" autoComplete="new-password" etiqueta="Contraseña" ayuda="Al menos 10 caracteres, con letras y números." />
      <CampoContrasena id="repetir" nombre="repetir" autoComplete="new-password" etiqueta="Repite la contraseña" />
      <Button type="submit" variante="primario" tamano="lg" icono={<ShieldCheck />} disabled={enviando} className="w-full">
        {enviando ? "Creando…" : "Crear administrador y entrar"}
      </Button>
    </form>
  );
}
