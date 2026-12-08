import type { MetadataRoute } from "next";
import { obterUrlSite } from "@/lib/utils/site";

// Áreas internas, fora dos buscadores.
const AREAS_INTERNAS = ["/admin", "/login", "/corretor", "/api/corretor"];

// O site público é liberado para todos os robôs.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: AREAS_INTERNAS }],
    host: obterUrlSite(),
  };
}
