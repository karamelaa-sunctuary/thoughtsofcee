"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

type StudioBrandProps = { compact?: boolean; subtitle?: string; className?: string };
const KEY = "toc-studio-brand-theme-v1";

export default function StudioBrand({ compact = false, subtitle = "FOUNDER STUDIO", className = "" }: StudioBrandProps) {
  const [supportingLine, setSupportingLine] = useState(subtitle);
  useEffect(() => {
    const sync = () => {
      try {
        const saved = localStorage.getItem(KEY);
        const value = saved ? JSON.parse(saved)?.subtitle : null;
        setSupportingLine(typeof value === "string" ? value : subtitle);
      } catch { setSupportingLine(subtitle); }
    };
    sync();
    window.addEventListener("toc-studio-theme-updated", sync);
    return () => window.removeEventListener("toc-studio-theme-updated", sync);
  }, [subtitle]);
  return (
    <Link href="/studio" aria-label="Thoughts of Cee Founder Studio" className={`toc-studio-brand inline-flex flex-col items-start ${className}`}>
      <span className={`toc-studio-brand__name ${compact ? "toc-studio-brand__name--compact" : ""}`}>
        <span>THOUGHTS</span><span>OF CEE</span>
      </span>
      {supportingLine && <span className="toc-studio-brand__subtitle">{supportingLine}</span>}
    </Link>
  );
}
