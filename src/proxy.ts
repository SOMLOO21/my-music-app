// Protection du site en ligne :
// - le fil (/) est public ;
// - l'admin (dont /link/admin), la page de partage et l'API demandent le mot de passe (SITE_PASSWORD, identifiant libre) ;
// - /api/account, /api/favorites et /api/drop sont publics : chaque route vérifie elle-même la session ;
// - /api/inbox accepte aussi la clé secrète du Raccourci iPhone (?key=INBOX_KEY).
// En local (`npm run dev`) sans SITE_PASSWORD, tout reste ouvert.
// (Next.js 16 : ce fichier remplace l'ancien middleware.ts.)
import { NextResponse, type NextRequest } from "next/server";
import { HOME_SLUG, customHost } from "@/link/domains";

// Seules ces zones demandent le mot de passe ; tout le reste (fil, icônes…) est public.
const PROTECTED = ["/admin", "/partager", "/api", "/link/admin"];
// API des comptes artistes : publique (chaque route vérifie elle-même la session).
const PUBLIC_API = ["/api/account", "/api/favorites", "/api/drop"];

const under = (pathname: string, prefixes: string[]) =>
  prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));

// Domaine personnel d'un artiste (ex. haikogio.fr) : seuls ses smart links y sont servis.
// haikogio.fr/<titre> → /l/<titre> ; le reste du site n'y est pas accessible.
function customDomain(req: NextRequest, pathname: string) {
  if (pathname.startsWith("/l/") || pathname.startsWith("/_next/")) return NextResponse.next();
  const slug = pathname === "/" ? HOME_SLUG : /^\/[a-zA-Z0-9-]{1,60}\/?$/.test(pathname) ? pathname.replace(/^\/|\/$/g, "") : null;
  if (!slug) return new NextResponse("Page introuvable.", { status: 404 });
  const url = req.nextUrl.clone();
  url.pathname = `/l/${slug}`;
  return NextResponse.rewrite(url);
}

export function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  if (customHost(req.headers.get("host"))) return customDomain(req, pathname);
  if (!under(pathname, PROTECTED) || under(pathname, PUBLIC_API)) return NextResponse.next();

  const password = process.env.SITE_PASSWORD;
  if (!password) {
    return process.env.NODE_ENV === "production"
      ? new NextResponse("Site non configuré : définis le secret SITE_PASSWORD.", { status: 503 })
      : NextResponse.next();
  }

  const inboxKey = process.env.INBOX_KEY;
  if (pathname === "/api/inbox" && inboxKey && searchParams.get("key") === inboxKey) {
    return NextResponse.next();
  }

  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Basic ")) {
    const decoded = atob(auth.slice(6));
    if (decoded.slice(decoded.indexOf(":") + 1) === password) return NextResponse.next();
  }

  return new NextResponse("Mot de passe requis.", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="My Music App", charset="UTF-8"' },
  });
}

export const config = {
  // Le manifeste reste public pour que l'app puisse s'installer sur l'écran d'accueil.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest).*)"],
};
