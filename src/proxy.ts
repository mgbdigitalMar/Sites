import { NextResponse, type NextRequest } from "next/server";

/**
 * Comprobación optimista: sin cookie de sesión se redirige al acceso que corresponde.
 * Solo mira si existe la cookie; la validación real (sesión vigente, rol y permisos)
 * la hace la capa de acceso a datos (src/lib/auth/dal.ts) en cada página y acción.
 */
const COOKIE_PANEL = "mg_panel";
const COOKIE_PORTAL = "mg_portal";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (pathname === "/portal" || pathname.startsWith("/portal/")) {
    if (pathname.startsWith("/portal/acceso")) return NextResponse.next();
    if (!request.cookies.has(COOKIE_PORTAL)) {
      const destino = new URL("/portal/acceso", request.url);
      if (search) destino.searchParams.set("siguiente", pathname + search);
      return NextResponse.redirect(destino);
    }
    return NextResponse.next();
  }

  // /api/tareas valida su propio secreto; /ical/ usa un token personal en la URL
  if (pathname.startsWith("/acceso") || pathname.startsWith("/adjuntos/") || pathname.startsWith("/api/tareas") || pathname.startsWith("/ical/")) return NextResponse.next();

  if (!request.cookies.has(COOKIE_PANEL)) {
    const destino = new URL("/acceso", request.url);
    if (pathname !== "/") destino.searchParams.set("siguiente", pathname + search);
    return NextResponse.redirect(destino);
  }
  return NextResponse.next();
}

export const config = {
  // Todo salvo los recursos estáticos
  matcher: ["/((?!_next/static|_next/image|favicon|marca/|.*\\.(?:svg|png|jpg|jpeg|webp|ico|txt|woff2?)$).*)"],
};
