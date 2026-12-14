"use client";

import { useEffect } from "react";
import { usePreferencia } from "../estado/preferencias";
import { useMediaQuery } from "../ui/overlays";

/** ¿Se está mostrando el tema oscuro? (preferencia explícita o la del sistema) */
export function useOscuro() {
  const tema = usePreferencia((p) => p.tema);
  const oscuroSistema = useMediaQuery("(prefers-color-scheme: dark)");
  return tema === "oscuro" || (tema === "sistema" && oscuroSistema);
}

/** Aplica el tema elegido a <html> (el script del <head> ya lo aplicó antes de pintar) */
export function useTemaAplicado() {
  const oscuro = useOscuro();
  useEffect(() => {
    document.documentElement.dataset.theme = oscuro ? "dark" : "light";
  }, [oscuro]);
}
