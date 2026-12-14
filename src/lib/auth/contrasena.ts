import "server-only";
import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Contraseñas con scrypt (incluido en Node, sin dependencias).
 * Formato guardado: scrypt$N$r$p$sal$hash (sal y hash en base64).
 * scripts/datos-demo.mjs usa el mismo formato.
 */
const N = 16384;
const R = 8;
const P = 1;
const LONGITUD = 64;

function derivar(contrasena: string, sal: Buffer, n: number, r: number, p: number): Promise<Buffer> {
  const opciones: ScryptOptions = { N: n, r, p, maxmem: 64 * 1024 * 1024 };
  return new Promise((resolver, rechazar) =>
    scrypt(contrasena.normalize("NFKC"), sal, LONGITUD, opciones, (e, clave) => (e ? rechazar(e) : resolver(clave))),
  );
}

export async function cifrarContrasena(contrasena: string): Promise<string> {
  const sal = randomBytes(16);
  const hash = await derivar(contrasena, sal, N, R, P);
  return `scrypt$${N}$${R}$${P}$${sal.toString("base64")}$${hash.toString("base64")}`;
}

export async function comprobarContrasena(contrasena: string, guardado: string | null): Promise<boolean> {
  // Sin hash se calcula igualmente uno de relleno: el tiempo de respuesta no delata si el usuario existe
  const partes = (guardado ?? `scrypt$${N}$${R}$${P}$${"A".repeat(24)}$${"A".repeat(88)}`).split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;
  const [, n, r, p, sal, hash] = partes;
  const esperado = Buffer.from(hash, "base64");
  const calculado = await derivar(contrasena, Buffer.from(sal, "base64"), Number(n), Number(r), Number(p));
  return guardado !== null && esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}

/** Devuelve el motivo si la contraseña no es aceptable */
export function problemaContrasena(contrasena: string): string | null {
  if (contrasena.length < 10) return "La contraseña debe tener al menos 10 caracteres.";
  if (contrasena.length > 200) return "La contraseña es demasiado larga.";
  if (!/[a-zA-ZÀ-ÿ]/.test(contrasena) || !/\d/.test(contrasena)) return "La contraseña debe incluir letras y números.";
  return null;
}
