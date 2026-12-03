import type { Metadata } from "next";
import { Automatizaciones } from "@/components/paginas/Automatizaciones";

export const metadata: Metadata = { title: "Automatizaciones" };

export default function Pagina() {
  return <Automatizaciones />;
}
