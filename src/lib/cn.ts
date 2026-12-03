/** Une clases condicionales (sin dependencias). */
export function cn(...clases: Array<string | false | null | undefined>): string {
  return clases.filter(Boolean).join(" ");
}

/** Color de identidad a partir de un tono (avatares y clientes). Se adapta al tema con light-dark(). */
export function colorTono(tono: number) {
  return {
    background: `light-dark(oklch(0.91 0.05 ${tono}), oklch(0.32 0.07 ${tono}))`,
    color: `light-dark(oklch(0.38 0.1 ${tono}), oklch(0.9 0.07 ${tono}))`,
  };
}
