import Link from "next/link";

type StudioBrandProps = { compact?: boolean; subtitle?: string; className?: string };

export default function StudioBrand({ compact = false, subtitle = "FOUNDER STUDIO", className = "" }: StudioBrandProps) {
  return (
    <Link href="/studio" aria-label="Thoughts of Cee Founder Studio" className={`toc-studio-brand inline-flex flex-col items-start ${className}`}>
      <span className={`toc-studio-brand__name ${compact ? "toc-studio-brand__name--compact" : ""}`}>
        <span>THOUGHTS</span>
        <span>OF CEE</span>
      </span>
      {subtitle && <span className="toc-studio-brand__subtitle">{subtitle}</span>}
    </Link>
  );
}
