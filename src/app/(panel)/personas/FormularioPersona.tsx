"use client";

import { Trash2, UserPlus, UsersRound } from "lucide-react";
import { useActionState, useRef, useState, useTransition } from "react";
import { useDatos } from "@/components/estado/Datos";
import { Button, Campo, IconButton, Input } from "@/components/ui/base";
import { Avatar, Card, CardHeader, EmptyState } from "@/components/ui/display";
import { toast } from "@/components/ui/feedback";
import { Confirmar } from "@/components/ui/overlays";
import { cerrada } from "@/lib/dominio";
import { crearPersona, eliminarPersona } from "./acciones";

export function FormularioPersona() {
  const formulario = useRef<HTMLFormElement>(null);
  const [error, accion, pendiente] = useActionState(async (estado: string | null, fd: FormData) => {
    const r = await crearPersona(estado, fd);
    if (r === null) {
      toast(`${String(fd.get("nombre"))} agregada al directorio`);
      formulario.current?.reset();
    }
    return r;
  }, null);

  return (
    <form ref={formulario} action={accion} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
      <Campo etiqueta="Nombre" htmlFor="persona-nombre">
        <Input id="persona-nombre" name="nombre" required maxLength={255} autoComplete="off" />
      </Campo>
      <Campo etiqueta="Correo electrónico" htmlFor="persona-email">
        <Input id="persona-email" name="email" type="email" maxLength={255} autoComplete="off" spellCheck={false} />
      </Campo>
      <Button type="submit" variante="primario" icono={<UserPlus />} disabled={pendiente}>
        {pendiente ? "Agregando…" : "Agregar"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-danger sm:col-span-3">
          {error}
        </p>
      )}
    </form>
  );
}

export function Directorio({ personas }: { personas: { id: number; nombre: string; email: string | null }[] }) {
  const { items } = useDatos();
  const [quitar, setQuitar] = useState<{ id: number; nombre: string } | null>(null);
  const [, iniciar] = useTransition();
  const abiertos = (id: number) => items.filter((it) => !cerrada(it.fase) && it.responsables.some((p) => p.id === id)).length;

  return (
    <Card>
      <CardHeader titulo="Directorio" descripcion={`${personas.length} ${personas.length === 1 ? "persona" : "personas"}`} />
      {personas.length === 0 ? (
        <EmptyState icono={<UsersRound />} titulo="Todavía no hay personas" texto="Agregue a quienes verifican, revisan o tienen elementos asignados." />
      ) : (
        <ul className="divide-y divide-line border-t border-line">
          {personas.map((p) => {
            const n = abiertos(p.id);
            return (
              <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                <Avatar nombre={p.nombre} tamano={36} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{p.nombre}</p>
                  <p className="truncate text-xs text-ink-3">
                    {p.email ?? "Sin correo"} · {n === 1 ? "1 elemento abierto" : `${n} elementos abiertos`}
                  </p>
                </div>
                <IconButton etiqueta={`Eliminar a ${p.nombre}`} onClick={() => setQuitar(p)}>
                  <Trash2 />
                </IconButton>
              </li>
            );
          })}
        </ul>
      )}
      <Confirmar
        abierto={!!quitar}
        onCambio={(v) => !v && setQuitar(null)}
        titulo={`¿Eliminar a ${quitar?.nombre ?? ""}?`}
        texto="Se quitará de todos los elementos en los que esté asignada. Esta acción no se puede deshacer."
        accion="Eliminar persona"
        onConfirmar={() => {
          if (!quitar) return;
          const { id, nombre } = quitar;
          iniciar(async () => {
            await eliminarPersona(id);
            toast(`${nombre} eliminada del directorio`);
          });
        }}
      />
    </Card>
  );
}
