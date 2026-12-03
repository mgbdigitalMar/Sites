import type { Metadata } from "next";
import { Plazos } from "@/components/paginas/Plazos";

export const metadata: Metadata = { title: "Plazos" };

export default function Pagina() {
  return <Plazos />;
}
