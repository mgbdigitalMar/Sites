"use client";

import { KeyRound, Pencil, ShieldCheck, UserPlus, UsersRound } from "lucide-react";
import { useMemo, useState, useTransition } from "react";
import { guardarUsuario, restablecerContrasenaUsuario } from "@/app/acciones";
import { cn } from "@/lib/cn";
import { formato } from "@/lib/fechas";
import { NOMBRE_ROL, puedeAsignarRol, ROLES } from "@/lib/permisos";
import type { Rol } from "@/lib/tipos";
import type { ClienteCatalogo, UsuarioListado } from "@/lib/usuarios";
import { Pagina } from "../shell/Pagina";
import { Button, Campo, Input, Select, Switch } from "../ui/base";
import { Avatar, Badge, Card, EmptyState } from "../ui/display";
import { Tabs, toast } from "../ui/feedback";
import { Dialog } from "../ui/overlays";

const DESCRIPCION_ROL: Record<Rol, string> = {
  admin: "Todo, incluidos usuarios administradores.",
  coordinacion: "Todo salvo gestionar administradores.",
  verificador: "Solo los expedientes en los que verifica; edita estado, inicio, horas y notas.",
  revisor: "Solo los expedientes que revisa; edita revisión técnica y dictamen.",
  cliente: "Portal de cliente en solo lectura: estado, fechas y dictamen de su empresa.",
};

const TONO_ROL: Record<Rol, "marca" | "violeta" | "exito" | "ambar" | "neutro"> = {
  admin: "violeta",
  coordinacion: "marca",
  verificador: "exito",
  revisor: "ambar",
  cliente: "neutro",
};

type Grupo = "empleados" | "clientes" | "inactivos";

export function GestionUsuarios({ usuarios, clientes, actorId, actorRol }: { usuarios: UsuarioListado[]; clientes: ClienteCatalogo[]; actorId: number; actorRol: Rol }) {
  const [grupo, setGrupo] = useState<Grupo>("empleados");
  const [editar, setEditar] = useState<UsuarioListado | "nuevo" | null>(null);
  const [contrasena, setContrasena] = useState<UsuarioListado | null>(null);

  const grupos = useMemo(
    () => ({
      empleados: usuarios.filter((u) => u.activo && u.rol !== "cliente"),
      clientes: usuarios.filter((u) => u.activo && u.rol === "cliente"),
      inactivos: usuarios.filter((u) => !u.activo),
    }),
    [usuarios],
  );
  const visibles = grupos[grupo];

  return (
    <Pagina
      titulo="Usuarios"
      descripcion="Quién puede entrar al panel de empleados y al portal de clientes, y con qué permisos."
      ancho="max-w-5xl"
      acciones={
        <Button variante="primario" icono={<UserPlus />} onClick={() => setEditar("nuevo")}>
          Nuevo usuario
        </Button>
      }
    >
      <Tabs<Grupo>
        etiqueta="Tipo de usuario"
        valor={grupo}
        onCambio={setGrupo}
        className="mb-4"
        pestanas={[
          { valor: "empleados", etiqueta: "Empleados", contador: grupos.empleados.length },
          { valor: "clientes", etiqueta: "Clientes (portal)", contador: grupos.clientes.length },
          { valor: "inactivos", etiqueta: "Desactivados", contador: grupos.inactivos.length },
        ]}
      />
      <Card>
        {visibles.length === 0 ? (
          <EmptyState
            icono={<UsersRound />}
            titulo={grupo === "clientes" ? "Ningún cliente tiene acceso todavía" : grupo === "inactivos" ? "No hay usuarios desactivados" : "No hay empleados"}
            texto={grupo === "clientes" ? "Crea un usuario con el rol «Cliente» y elige su empresa para darle acceso al portal." : "Los usuarios desactivados no pueden iniciar sesión."}
          />
        ) : (
          <ul className="divide-y divide-line">
            {visibles.map((u) => {
              const editable = puedeAsignarRol(actorRol, u.rol);
              return (
                <li key={u.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-5 py-3.5">
                  <Avatar nombre={u.nombre} tamano={36} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                      {u.nombre}
                      {u.id === actorId && <span className="text-2xs font-medium text-ink-3">(tú)</span>}
                      <Badge tono={TONO_ROL[u.rol]}>{NOMBRE_ROL[u.rol]}</Badge>
                      {u.bloqueado && <Badge tono="peligro">Bloqueado temporalmente</Badge>}
                      {!u.tieneContrasena && <Badge tono="ambar">Sin contraseña</Badge>}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-ink-3">
                      {u.email ?? "Sin correo"}
                      {u.cliente && ` · ${u.cliente}`}
                      {" · "}
                      <span suppressHydrationWarning>{u.ultimoAcceso ? `Último acceso ${formato.fechaHora(u.ultimoAcceso)}` : "Nunca ha entrado"}</span>
                    </p>
                  </div>
                  {editable ? (
                    <div className="flex gap-1.5">
                      <Button tamano="sm" icono={<KeyRound />} onClick={() => setContrasena(u)} disabled={!u.email}>
                        Contraseña
                      </Button>
                      <Button tamano="sm" icono={<Pencil />} onClick={() => setEditar(u)}>
                        Editar
                      </Button>
                    </div>
                  ) : (
                    <span className="flex items-center gap-1.5 text-xs text-ink-3">
                      <ShieldCheck className="size-3.5" aria-hidden /> Solo administración
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <DialogoUsuario
        key={editar === "nuevo" ? "usuario-nuevo" : `usuario-${editar?.id ?? "cerrado"}`}
        usuario={editar}
        clientes={clientes}
        actorId={actorId}
        actorRol={actorRol}
        rolInicial={grupo === "clientes" ? "cliente" : "verificador"}
        onCerrar={() => setEditar(null)}
      />
      <DialogoContrasena key={`contrasena-${contrasena?.id ?? "cerrado"}`} usuario={contrasena} onCerrar={() => setContrasena(null)} />
    </Pagina>
  );
}

function DialogoUsuario({ usuario, clientes, actorId, actorRol, rolInicial, onCerrar }: {
  usuario: UsuarioListado | "nuevo" | null;
  clientes: ClienteCatalogo[];
  actorId: number;
  actorRol: Rol;
  rolInicial: Rol;
  onCerrar: () => void;
}) {
  const nuevo = usuario === "nuevo";
  const u = nuevo ? null : usuario;
  const [rol, setRol] = useState<Rol>(u?.rol ?? rolInicial);
  const [clienteId, setClienteId] = useState(u?.clienteId ? String(u.clienteId) : "");
  const [activo, setActivo] = useState(u?.activo ?? true);
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const propio = u?.id === actorId;

  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    if (rol === "cliente" && !clienteId) return setError("Elige la empresa del usuario de cliente.");
    iniciar(async () => {
      const r = await guardarUsuario(u?.id ?? null, {
        nombre: String(fd.get("nombre") ?? ""),
        email: String(fd.get("email") ?? ""),
        rol,
        clienteId: rol === "cliente" ? Number(clienteId) : null,
        activo,
        contrasena: nuevo ? String(fd.get("contrasena") ?? "") || undefined : undefined,
      });
      if (!r.ok) return setError(r.error);
      toast(nuevo ? "Usuario creado" : "Usuario actualizado");
      onCerrar();
    });
  };

  return (
    <Dialog
      abierto={usuario !== null}
      onCambio={(v) => !v && onCerrar()}
      titulo={nuevo ? "Nuevo usuario" : `Editar a ${u?.nombre}`}
      descripcion={nuevo ? "Los empleados entran por /acceso y los clientes por /portal/acceso." : undefined}
      ancho="max-w-lg"
    >
      <form onSubmit={enviar} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo etiqueta="Nombre" htmlFor="u-nombre">
            <Input id="u-nombre" name="nombre" defaultValue={u?.nombre} required maxLength={255} autoComplete="off" />
          </Campo>
          <Campo etiqueta="Correo electrónico" htmlFor="u-email">
            <Input id="u-email" name="email" type="email" defaultValue={u?.email ?? ""} required maxLength={255} autoComplete="off" spellCheck={false} />
          </Campo>
        </div>
        <fieldset disabled={propio}>
          <legend className="mb-2 text-xs font-medium text-ink-2">Rol {propio && <span className="font-normal text-ink-3">(no puedes cambiar tu propio rol)</span>}</legend>
          <div className="grid gap-2">
            {ROLES.filter((r) => puedeAsignarRol(actorRol, r)).map((r) => (
              <label
                key={r}
                className={cn(
                  "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors has-disabled:cursor-not-allowed has-disabled:opacity-70",
                  rol === r ? "border-brand bg-brand-soft/60" : "border-line hover:border-line-strong",
                )}
              >
                <input type="radio" name="rol" value={r} checked={rol === r} onChange={() => setRol(r)} className="mt-1 accent-brand" />
                <span>
                  <span className="block text-sm font-semibold">{NOMBRE_ROL[r]}</span>
                  <span className="block text-xs text-ink-3">{DESCRIPCION_ROL[r]}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        {rol === "cliente" && (
          <Campo etiqueta="Empresa (cliente)" htmlFor="u-cliente">
            <Select
              id="u-cliente"
              valor={clienteId}
              onCambio={setClienteId}
              placeholder="Elegir cliente"
              opciones={clientes.filter((c) => c.activo || String(c.id) === clienteId).map((c) => ({ valor: String(c.id), etiqueta: c.nombre }))}
              className="w-full"
            />
          </Campo>
        )}
        {nuevo && (
          <Campo etiqueta="Contraseña inicial" htmlFor="u-pw" ayuda="Mínimo 10 caracteres con letras y números. Puedes dejarla vacía y ponerla después.">
            <Input id="u-pw" name="contrasena" type="password" autoComplete="new-password" minLength={10} />
          </Campo>
        )}
        {!nuevo && !propio && (
          <label className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 text-sm">
            <span>
              <span className="block font-medium">Cuenta activa</span>
              <span className="block text-xs text-ink-3">Al desactivarla se cierran sus sesiones abiertas.</span>
            </span>
            <Switch activo={activo} onCambio={setActivo} etiqueta="Cuenta activa" />
          </label>
        )}
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onCerrar}>Cancelar</Button>
          <Button type="submit" variante="primario" disabled={guardando}>
            {guardando ? "Guardando…" : nuevo ? "Crear usuario" : "Guardar"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function DialogoContrasena({ usuario, onCerrar }: { usuario: UsuarioListado | null; onCerrar: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();
  const enviar = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const nueva = String(new FormData(e.currentTarget).get("nueva") ?? "");
    iniciar(async () => {
      const r = await restablecerContrasenaUsuario(usuario!.id, nueva);
      if (!r.ok) return setError(r.error);
      toast(`Contraseña de ${usuario!.nombre} cambiada; sus sesiones se han cerrado`);
      onCerrar();
    });
  };
  return (
    <Dialog abierto={usuario !== null} onCambio={(v) => !v && onCerrar()} titulo={`Nueva contraseña para ${usuario?.nombre ?? ""}`} descripcion="Comunícasela por un canal seguro. Se cerrarán sus sesiones abiertas." ancho="max-w-sm">
      <form onSubmit={enviar} className="space-y-4">
        <Campo etiqueta="Contraseña nueva" htmlFor="rp-nueva" ayuda="Mínimo 10 caracteres con letras y números.">
          <Input id="rp-nueva" name="nueva" type="text" autoComplete="off" minLength={10} required spellCheck={false} />
        </Campo>
        {error && <p role="alert" className="rounded-md bg-danger-soft px-3 py-2 text-sm text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onCerrar}>Cancelar</Button>
          <Button type="submit" variante="primario" disabled={guardando}>{guardando ? "Guardando…" : "Cambiar contraseña"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
