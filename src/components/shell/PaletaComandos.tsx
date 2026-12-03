"use client";

import { Command } from "cmdk";
import { Dialog as RDialog } from "radix-ui";
import { Moon, Plus, Search, Store, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { LISTA_CORTA } from "@/lib/dominio";
import { LISTAS } from "@/lib/listas";
import { useDatos } from "../estado/Datos";
import { preferencias, ui$, useUI } from "../estado/preferencias";
import { GlifoFase, Monograma } from "../ui/display";
import { SECCIONES } from "./navegacion";
import { useOscuro } from "./useOscuro";

const claseElemento =
  "flex h-10 cursor-default items-center gap-3 rounded-lg px-3 text-sm text-ink outline-none select-none data-[selected=true]:bg-brand-soft data-[selected=true]:text-brand-ink [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-ink-3";

/** Paleta de comandos (Ctrl/⌘+K). Se abre muchas veces al día con el teclado, así que aparece sin animación. */
export function PaletaComandos() {
  const abierta = useUI((u) => u.paleta);
  const { items, clientes } = useDatos();
  const oscuro = useOscuro();
  const router = useRouter();
  const [busqueda, setBusqueda] = useState("");

  const ejecutar = (fn: () => void) => {
    ui$.paleta(false);
    setBusqueda("");
    fn();
  };

  return (
    <RDialog.Root open={abierta} onOpenChange={ui$.paleta}>
      <RDialog.Portal>
        <RDialog.Overlay className="fixed inset-0 z-(--z-overlay) bg-(--overlay)" />
        <RDialog.Content
          className="glass-strong fixed top-[12dvh] left-1/2 z-(--z-overlay) w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl"
          aria-describedby={undefined}
        >
          <RDialog.Title className="sr-only">Buscar o ir a</RDialog.Title>
          <Command label="Buscar o ir a" loop>
            <div className="flex items-center gap-3 border-b border-line px-4">
              <Search className="size-4 text-ink-3" aria-hidden />
              <Command.Input
                value={busqueda}
                onValueChange={setBusqueda}
                placeholder="Buscar elementos, clientes o páginas…"
                className="h-13 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3"
              />
            </div>
            <Command.List className="max-h-[min(26rem,60dvh)] overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-ink-3">
              <Command.Empty className="px-4 py-10 text-center text-sm text-ink-3">Sin resultados para «{busqueda}».</Command.Empty>
              <Command.Group heading="Acciones">
                {LISTAS.map((l) => (
                  <Command.Item key={l.slug} className={claseElemento} onSelect={() => ejecutar(() => ui$.crear(l.slug))} keywords={["crear", "nuevo", "nueva"]}>
                    <Plus /> Nuevo elemento en {l.titulo}
                  </Command.Item>
                ))}
                <Command.Item className={claseElemento} onSelect={() => ejecutar(() => preferencias({ tema: oscuro ? "claro" : "oscuro" }))} keywords={["tema", "oscuro", "claro"]}>
                  {oscuro ? <Sun /> : <Moon />} Cambiar a tema {oscuro ? "claro" : "oscuro"}
                </Command.Item>
                <Command.Item className={claseElemento} onSelect={() => ejecutar(() => router.push("/portal"))} keywords={["portal", "cliente"]}>
                  <Store /> Ver portal de cliente (demostración)
                </Command.Item>
              </Command.Group>
              <Command.Group heading="Ir a">
                {SECCIONES.map((s) => (
                  <Command.Item key={s.ruta} className={claseElemento} onSelect={() => ejecutar(() => router.push(s.ruta))}>
                    <s.icono /> {s.nombre}
                  </Command.Item>
                ))}
              </Command.Group>
              {busqueda.trim() && (
                <Command.Group heading="Elementos">
                  {items.map((it) => (
                    <Command.Item
                      key={`${it.lista}:${it.id}`}
                      value={`${it.codigo} ${it.titulo} ${it.cliente ?? ""} ${it.expediente ?? ""}`}
                      className={claseElemento}
                      onSelect={() => ejecutar(() => ui$.abrir(it.lista, it.id))}
                    >
                      <GlifoFase fase={it.fase} />
                      <span className="min-w-0 flex-1 truncate">{it.titulo}</span>
                      <span className="tabular shrink-0 text-2xs text-ink-3">
                        {LISTA_CORTA[it.lista].nombre} · {it.codigo}
                      </span>
                    </Command.Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Clientes">
                {clientes.map((c) => (
                  <Command.Item key={c.clave} value={`cliente ${c.nombre}`} className={claseElemento} onSelect={() => ejecutar(() => router.push(`/clientes/${encodeURIComponent(c.clave)}`))}>
                    <Monograma nombre={c.nombre} tamano={20} />
                    <span className="min-w-0 flex-1 truncate">{c.nombre}</span>
                    <span className="tabular ml-auto text-2xs text-ink-3">{c.items.length} elementos</span>
                  </Command.Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </RDialog.Content>
      </RDialog.Portal>
    </RDialog.Root>
  );
}
