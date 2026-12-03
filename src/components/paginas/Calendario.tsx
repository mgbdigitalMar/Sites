"use client";

import { useMemo } from "react";
import { cerrada } from "@/lib/dominio";
import type { ListaSlug } from "@/lib/listas";
import { useDatos } from "../estado/Datos";
import { Pagina } from "../shell/Pagina";
import { Select, Switch } from "../ui/base";
import { Calendario as VistaCalendario } from "../vistas/Calendario";
import { useParametros } from "../vistas/Filtros";

const TODOS = "todos";

export function Calendario() {
  const { items, clientes, personas } = useDatos();
  const { params, fijar } = useParametros();
  const lista = (params.get("lista") as ListaSlug | null) ?? TODOS;
  const cliente = params.get("cliente") ?? TODOS;
  const responsable = params.get("responsable") ?? TODOS;
  const ocultarCerrados = params.get("cerrados") === "no";

  const poner = (k: string, v: string | null) => fijar({ [k]: v && v !== TODOS ? v : null });

  const visibles = useMemo(
    () =>
      items.filter(
        (it) =>
          (lista === TODOS || it.lista === lista) &&
          (cliente === TODOS || it.clienteClave === cliente) &&
          (responsable === TODOS || it.responsables.some((p) => String(p.id) === responsable)) &&
          (!ocultarCerrados || !cerrada(it.fase)),
      ),
    [items, lista, cliente, responsable, ocultarCerrados],
  );

  return (
    <Pagina titulo="Calendario" descripcion="Vencimientos, inicios y fin previsto de las dos listas, con el estado de cada plazo. Los fines de semana y festivos aparecen sombreados.">
      <VistaCalendario
        items={visibles}
        filtros={
          <>
            <Select
              etiquetaAccesible="Filtrar por lista"
              valor={lista}
              onCambio={(v) => poner("lista", v)}
              opciones={[
                { valor: TODOS, etiqueta: "Las dos listas" },
                { valor: "seguimiento-verificacion", etiqueta: "Seguimiento Verificación" },
                { valor: "seguimiento-preacuerdo", etiqueta: "Seguimiento preacuerdo" },
              ]}
              className="w-full sm:w-56"
            />
            <Select
              etiquetaAccesible="Filtrar por cliente"
              valor={cliente}
              onCambio={(v) => poner("cliente", v)}
              opciones={[{ valor: TODOS, etiqueta: "Todos los clientes" }, ...clientes.map((c) => ({ valor: c.clave, etiqueta: c.nombre }))]}
              className="w-full sm:w-56"
            />
            <Select
              etiquetaAccesible="Filtrar por persona"
              valor={responsable}
              onCambio={(v) => poner("responsable", v)}
              opciones={[{ valor: TODOS, etiqueta: "Todas las personas" }, ...personas.map((p) => ({ valor: String(p.id), etiqueta: p.nombre }))]}
              className="w-full sm:w-56"
            />
            <label className="flex items-center gap-2 text-sm text-ink-2 sm:ml-auto">
              <Switch activo={ocultarCerrados} onCambio={(v) => poner("cerrados", v ? "no" : null)} etiqueta="Ocultar cerrados" />
              Ocultar cerrados
            </label>
          </>
        }
      />
    </Pagina>
  );
}
