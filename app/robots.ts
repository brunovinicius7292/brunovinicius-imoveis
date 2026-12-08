import type { MetadataRoute } from "next";

// O site público continua liberado; só a área interna do corretor é bloqueada.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/corretor", "/api/corretor"] }],
  };
}
