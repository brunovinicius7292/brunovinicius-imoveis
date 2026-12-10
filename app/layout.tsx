import type { Metadata } from "next";
import "./globals.css";
import { obterUrlSite } from "@/lib/utils/site";
import { SelecaoProvider } from "@/components/public/SelecaoProvider";

export const metadata: Metadata = {
  metadataBase: new URL(obterUrlSite() || "http://localhost:3000"),
  title: "Bruno Vinícius Imóveis",
  description: "Catálogo de imóveis para venda e aluguel.",
  // Ícone BV do site (abas e resultados do Google). Fica em public/ e é declarado
  // aqui, e não como app/icon.png, porque os arquivos de ícone do app/ seriam
  // somados também às páginas do /corretor, que têm o próprio ícone de iPhone.
  // O layout do /corretor declara `icons` e por isso substitui este bloco.
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "16x16 32x32 48x48" },
      { url: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt-BR">
      <body>
        <SelecaoProvider>{children}</SelecaoProvider>
      </body>
    </html>
  );
}
