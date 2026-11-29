"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, BrainCircuit, CheckCircle2, Clapperboard, FolderKanban, Home, Image, LayoutDashboard, MessageCircle, Palette, PenSquare, Settings2, ShieldCheck, Users, Workflow } from "lucide-react";

const links = [
  { href: "/studio", label: "House", icon: Home },
  { href: "/studio/our-room", label: "Our Room", icon: MessageCircle },
  { href: "/studio/projects", label: "Projects", icon: FolderKanban },
  { href: "/studio/brief", label: "Brief Room", icon: PenSquare },
  { href: "/studio/content-team", label: "Content Team", icon: Users },
  { href: "/studio/assets", label: "Creative Library", icon: Image },
  { href: "/studio/production", label: "Production", icon: Clapperboard },
  { href: "/studio/voice", label: "Voice Studio", icon: MessageCircle },
  { href: "/studio/create", label: "Design Studio", icon: Palette },
  { href: "/studio/approvals", label: "Approvals", icon: CheckCircle2 },
  { href: "/studio/brain", label: "The Brain", icon: BrainCircuit },
  { href: "/studio/agents", label: "The Minions", icon: Workflow },
  { href: "/studio/planning", label: "Planning", icon: LayoutDashboard },
  { href: "/studio/review-board", label: "Review Board", icon: ShieldCheck },
  { href: "/studio/creative-guide", label: "Creative Guide", icon: BookOpen },
  { href: "/studio/brand", label: "Brand & Appearance", icon: Palette },
  { href: "/studio/identity", label: "Founder Security", icon: Settings2 },
];

export default function StudioNavigation() {
  const pathname = usePathname();
  if (!pathname.startsWith("/studio") || pathname === "/studio" || pathname === "/studio/access") return null;
  return <>
    <aside className="studio-global-nav hidden lg:flex" aria-label="Founder Studio navigation">
      <Link href="/studio" className="studio-global-brand"><span>THOUGHTS<br/>OF CEE</span><small>THE CREATIVE HOUSE</small></Link>
      <div className="studio-global-nav__label">YOUR WORKSPACE</div>
      <nav className="studio-global-nav__links">
        {links.map(({href,label,icon:Icon}) => {
          const active = pathname === href || (href !== "/studio" && pathname.startsWith(href + "/"));
          return <Link key={href} href={href} className={active ? "is-active" : ""}><Icon size={16} strokeWidth={1.7}/><span>{label}</span>{active && <i/>}</Link>;
        })}
      </nav>
      <div className="studio-global-nav__foot">PRIVATE FOUNDER SPACE<br/><span>Nothing publishes without your approval.</span></div>
    </aside>
    <div className="studio-mobile-nav lg:hidden" aria-label="Founder Studio navigation">
      {links.map(({href,label,icon:Icon}) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return <Link key={href} href={href} className={active ? "is-active" : ""}><Icon size={15}/><span>{label}</span></Link>;
      })}
    </div>
  </>;
}
