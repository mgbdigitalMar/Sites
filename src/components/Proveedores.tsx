"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import { Toaster } from "./ui/feedback";
import { TooltipProvider } from "./ui/overlays";

/** Contexto común de la interfaz. Con reducedMotion="user", Motion omite desplazamientos y escalas si el sistema pide menos movimiento. */
export function Proveedores({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <TooltipProvider delayDuration={400}>
        {children}
        <Toaster />
      </TooltipProvider>
    </MotionConfig>
  );
}
