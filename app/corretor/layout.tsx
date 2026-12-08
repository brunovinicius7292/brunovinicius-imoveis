// Área interna do corretor: fora dos buscadores, instalável no iPhone e sem a
// navegação do site público.
import type { Metadata, Viewport } from "next";
import RegistrarServiceWorker from "@/components/corretor/RegistrarServiceWorker";

export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export const metadata: Metadata = {
  title: "Corretor",
  robots: { index: false, follow: false, nocache: true },
  manifest: "/corretor.webmanifest?v=2",
  icons: { apple: [{ url: "/corretor-icones/apple-touch-icon.png?v=2", sizes: "180x180" }] },
  appleWebApp: { capable: true, title: "Corretor", statusBarStyle: "black-translucent" },
  // O iPhone não deve transformar valores e códigos em links de telefone.
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0B1F3B",
};

export default function LayoutCorretor({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-[100dvh] bg-neutral-50 pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] font-body text-navy-900">
      <RegistrarServiceWorker />
      {children}
    </div>
  );
}
