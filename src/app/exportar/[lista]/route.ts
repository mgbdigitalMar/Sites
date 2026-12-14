import ExcelJS from "exceljs";
import { usuarioPanel } from "@/lib/auth/dal";
import { hoyISO } from "@/lib/fechas";
import { obtenerLista, type Campo } from "@/lib/listas";
import { camposOcultos, puedeVerLista } from "@/lib/permisos";
import { listarElementos } from "@/lib/repositorio";
import type { PersonaRef, Valor } from "@/lib/tipos";

/**
 * Exporta a Excel (.xlsx) o CSV los elementos de una lista que el usuario puede ver,
 * con las columnas que su rol puede ver. Con «ids» (los filtrados en pantalla) se
 * exportan solo esos.
 */
function celda(campo: Campo, v: Valor | undefined): string | number | Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (Array.isArray(v)) return v.map((x) => (typeof x === "object" && x ? (x as PersonaRef).nombre : String(x))).join(", ");
  if (typeof v === "object") return (v as PersonaRef).nombre;
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (campo.tipo === "fecha" && typeof v === "string") return new Date(`${v}T00:00:00Z`);
  return v as string | number;
}

const csv = (x: string | number | Date | null) => {
  if (x === null) return "";
  const s = x instanceof Date ? x.toISOString().slice(0, 10).split("-").reverse().join("/") : typeof x === "number" ? String(x).replace(".", ",") : x;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function POST(request: Request, { params }: { params: Promise<{ lista: string }> }) {
  const u = await usuarioPanel();
  if (!u) return new Response("Sesión caducada", { status: 401 });
  const { lista: slug } = await params;
  const lista = obtenerLista(slug);
  if (!lista || !puedeVerLista(u.rol, lista.slug)) return new Response("No encontrado", { status: 404 });

  const fd = await request.formData();
  const formato = fd.get("formato") === "csv" ? "csv" : "xlsx";
  const filtro = String(fd.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0);
  const soloIds = fd.has("ids") ? new Set(filtro) : null;

  const ocultos = camposOcultos(u.rol, lista.slug);
  const campos = lista.campos.filter((c) => !ocultos.has(c.clave));
  const elementos = (await listarElementos(lista, u)).filter((e) => !soloIds || soloIds.has(e.id));
  const filas = elementos.map((e) => campos.map((c) => celda(c, e.valores[c.clave])));
  const nombre = `${lista.slug}-${hoyISO()}`;

  if (formato === "csv") {
    // Punto y coma y BOM: Excel en español lo abre directamente con acentos y columnas
    const texto = "﻿" + [campos.map((c) => csv(c.etiqueta)), ...filas.map((f) => f.map(csv))].map((f) => f.join(";")).join("\r\n");
    return new Response(texto, {
      headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${nombre}.csv"`, "Cache-Control": "no-store" },
    });
  }

  const libro = new ExcelJS.Workbook();
  libro.creator = "Margube";
  const hoja = libro.addWorksheet(lista.titulo.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
  hoja.columns = campos.map((c) => ({
    header: c.etiqueta,
    key: c.clave,
    width: c.tipo === "textoLargo" ? 50 : c.clave === lista.campoTitulo ? 42 : c.tipo === "fecha" ? 13 : 20,
    style: c.tipo === "fecha" ? { numFmt: "dd/mm/yyyy" } : c.formato === "moneda" ? { numFmt: '#,##0.00 "€"' } : {},
  }));
  for (const f of filas) hoja.addRow(f);
  const cabecera = hoja.getRow(1);
  cabecera.font = { bold: true, color: { argb: "FFFFFFFF" } };
  cabecera.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF071033" } };
  cabecera.alignment = { vertical: "middle" };
  cabecera.height = 22;
  hoja.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: campos.length } };
  const buffer = await libro.xlsx.writeBuffer();
  return new Response(buffer as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${nombre}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
