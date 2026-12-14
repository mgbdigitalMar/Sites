"use client";

/**
 * Script en línea que solo se ejecuta al cargar el documento. En el servidor se
 * emite como JavaScript; en el cliente como text/plain, para que React no avise
 * de un <script> renderizado (ver docs: preventing-flash-before-hydration).
 */
export function ScriptEnLinea({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
