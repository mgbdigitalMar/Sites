import type { Metadata, Viewport } from "next";
import { Proveedores } from "@/components/Proveedores";
import { ScriptEnLinea } from "@/components/ScriptEnLinea";
import { MARCA } from "@/lib/marca";
import { SCRIPT_TEMA } from "@/lib/tema";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: `${MARCA.nombre} · Listas`, template: `%s · ${MARCA.nombre}` },
  description: "Seguimiento de verificaciones y preacuerdos de la intranet.",
  icons: { icon: "/marca/simbolo.png", apple: "/marca/simbolo.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#eff0f5" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* Aplica el tema guardado antes del primer pintado para evitar el destello */}
        <ScriptEnLinea html={SCRIPT_TEMA} />
      </head>
      <body>
        <Proveedores>{children}</Proveedores>
      </body>
    </html>
  );
}
