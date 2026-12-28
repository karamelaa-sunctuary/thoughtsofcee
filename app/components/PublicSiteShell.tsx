"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import Navbar from "./Navbar";
import Footer from "./Footer";

export default function PublicSiteShell({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "/";
  const isPrivateStudio = pathname === "/studio" || pathname.startsWith("/studio/");

  if (isPrivateStudio) {
    return <>{children}</>;
  }

  return (
    <>
      <Navbar />
      {children}
      <Footer />
    </>
  );
}
