import type { Metadata } from "next";
import { CuadroDeMando, type DatosCuadro } from "@/components/paginas/CuadroDeMando";
import { exigirGestion } from "@/lib/auth/dal";
import { diferenciaDias, fechaAISO } from "@/lib/fechas";
import { ESTADOS_EXPEDIENTE, ESTADOS_PREACUERDO, etiquetaDeValor, obtenerCampo, obtenerLista } from "@/lib/listas";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Cuadro de mando" };

const num = (v: { toNumber(): number } | null) => (v ? v.toNumber() : 0);
const media = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

export default async function Pagina() {
  await exigirGestion();
  const [expedientes, preacuerdos] = await Promise.all([
    prisma.expediente.findMany({ include: { cliente: { select: { nombre: true } }, preacuerdo: { select: { fechaEntrada: true } } } }),
    prisma.preacuerdo.findMany({ select: { estado: true } }),
  ]);
  const campoEquipo = obtenerCampo(obtenerLista("expedientes")!, "equipo");

  const contar = <T extends string>(valores: T[], orden: Record<string, string>) =>
    Object.entries(orden).map(([etiqueta, valor]) => ({ etiqueta, n: valores.filter((v) => v === valor).length }));

  const porCliente = new Map<string, { facturado: number; pendiente: number }>();
  const porEquipo = new Map<string, { facturado: number; pendiente: number; previstas: number; realizadas: number }>();
  let facturado = 0;
  let pendiente = 0;
  const preAExp: number[] = [];
  const expADictamen: number[] = [];
  const preADictamen: number[] = [];
  let previstas = 0;
  let realizadas = 0;

  for (const e of expedientes) {
    const neto = num(e.importe) * (1 - num(e.descuentoPct) / 100);
    const cliente = e.cliente?.nombre ?? "Sin cliente";
    const equipo = etiquetaDeValor(campoEquipo, e.equipo) ?? "Sin equipo";
    const c = porCliente.get(cliente) ?? { facturado: 0, pendiente: 0 };
    const q = porEquipo.get(equipo) ?? { facturado: 0, pendiente: 0, previstas: 0, realizadas: 0 };
    if (e.nFactura) {
      c.facturado += neto;
      q.facturado += neto;
      facturado += neto;
    } else if (!e.noFacturable && e.estado !== "desestimado") {
      c.pendiente += neto;
      q.pendiente += neto;
      pendiente += neto;
    }
    q.previstas += num(e.horasPrevistas);
    q.realizadas += num(e.horasRealizadas);
    previstas += num(e.horasPrevistas);
    realizadas += num(e.horasRealizadas);
    porCliente.set(cliente, c);
    porEquipo.set(equipo, q);

    const entradaPre = fechaAISO(e.preacuerdo?.fechaEntrada ?? null);
    const entradaExp = fechaAISO(e.fechaEntrada);
    const dictamen = fechaAISO(e.fechaEnvioDictamen);
    if (entradaPre && entradaExp) preAExp.push(diferenciaDias(entradaPre, entradaExp));
    if (entradaExp && dictamen) expADictamen.push(diferenciaDias(entradaExp, dictamen));
    if (entradaPre && dictamen) preADictamen.push(diferenciaDias(entradaPre, dictamen));
  }

  const datos: DatosCuadro = {
    totales: {
      expedientes: expedientes.length,
      abiertos: expedientes.filter((e) => !["finalizado", "dictamen_enviado", "no_dictamen_posible", "desestimado"].includes(e.estado)).length,
      preacuerdos: preacuerdos.length,
      facturado,
      pendiente,
      sinFactura: expedientes.filter((e) => e.estado === "dictamen_enviado" && !e.nFactura && !e.noFacturable).length,
    },
    estadosExpediente: contar(expedientes.map((e) => e.estado), ESTADOS_EXPEDIENTE),
    estadosPreacuerdo: contar(preacuerdos.map((p) => p.estado), ESTADOS_PREACUERDO),
    clientes: [...porCliente.entries()]
      .map(([nombre, v]) => ({ nombre, ...v }))
      .filter((c) => c.facturado + c.pendiente > 0)
      .sort((a, b) => b.facturado + b.pendiente - (a.facturado + a.pendiente)),
    equipos: [...porEquipo.entries()].map(([nombre, v]) => ({ nombre, ...v })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es")),
    tiempos: [
      { etiqueta: "Preacuerdo → expediente", dias: media(preAExp), n: preAExp.length },
      { etiqueta: "Expediente → dictamen", dias: media(expADictamen), n: expADictamen.length },
      { etiqueta: "Preacuerdo → dictamen", dias: media(preADictamen), n: preADictamen.length },
    ],
    horas: { previstas, realizadas },
  };
  return <CuadroDeMando datos={datos} />;
}
