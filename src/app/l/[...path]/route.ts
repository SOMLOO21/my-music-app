// My Music Link — smart links publics (/l/<titre>), redirections vers les plateformes, images.
import { handle } from "hono/vercel";
import app from "@/link/app";

export const dynamic = "force-dynamic";

const hono = handle(app);

// Sur un domaine personnel (haikogio.fr/<titre>), le proxy réécrit vers /l/<titre> mais la requête
// garde l'adresse d'origine : on redonne à Hono le chemin réel de la route.
async function route(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const url = new URL(req.url);
  const real = `/l/${path.map(encodeURIComponent).join("/")}`;
  if (url.pathname !== real) {
    url.pathname = real;
    req = new Request(url, req);
  }
  return hono(req);
}

export const GET = route;
export const POST = route;
