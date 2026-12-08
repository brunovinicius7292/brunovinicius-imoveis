"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { marcarOrigem } from "@/components/corretor/useAvisoSaida";

export default function LinkEditar({
  href,
  className,
  children,
}: {
  href: string;
  className: string;
  children: React.ReactNode;
}) {
  const atual = usePathname();
  return (
    <Link href={href} onClick={() => marcarOrigem(atual)} className={className}>
      {children}
    </Link>
  );
}
