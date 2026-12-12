"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  BookOpen, BrainCircuit, CheckCircle2, Clapperboard, ClipboardList, FolderKanban, Home,
  Image, LayoutDashboard, MessageCircle, Palette, PenSquare, Settings2,
  ShieldCheck, Users, Workflow, ChevronDown, Send,
} from "lucide-react";

const primary = [
  { href: "/studio", label: "House", icon: Home },
  { href: "/studio/taskboard", label: "Founder Taskboard", icon: ClipboardList },
  { href: "/studio/our-room", label: "Our Room", icon: MessageCircle },
  { href: "/studio/projects", label: "Projects", icon: FolderKanban },
];

const groups = [
  {
    label: "Workroom",
    items: [
      { href: "/studio/content-team", label: "Content Team", icon: Users },
      { href: "/studio/launch-kit", label: "Launch Kit Import", icon: FolderKanban },
      { href: "/studio/brief", label: "Brief Room", icon: PenSquare },
      { href: "/studio/assets", label: "Creative Library", icon: Image },
    ],
  },
  {
    label: "Creative Production",
    items: [
      { href: "/studio/production", label: "Production Room", icon: Clapperboard },
      { href: "/studio/voice", label: "Voice Studio", icon: MessageCircle },
      { href: "/studio/create", label: "Design Studio", icon: Palette },
    ],
  },
  {
    label: "Project Management",
    items: [
      { href: "/studio/planning", label: "Planning", icon: LayoutDashboard },
      { href: "/studio/review-board", label: "Review Board", icon: ShieldCheck },
      { href: "/studio/publishing", label: "Publishing Desk", icon: Send },
    ],
  },
  {
    label: "Founder Desk",
    items: [
      { href: "/studio/approvals", label: "Approvals", icon: CheckCircle2 },
      { href: "/studio/brain", label: "The Brain", icon: BrainCircuit },
      { href: "/studio/agents", label: "The Minions", icon: Workflow },
    ],
  },
  {
    label: "Brand & Settings",
    items: [
      { href: "/studio/creative-guide", label: "Creative Guide", icon: BookOpen },
      { href: "/studio/brand", label: "Brand & Appearance", icon: Palette },
      { href: "/studio/identity", label: "Founder Security", icon: Settings2 },
    ],
  },
];

function isActive(pathname: string, href: string) {
  return pathname === href || (href !== "/studio" && pathname.startsWith(href + "/"));
}

export default function StudioNavigation() {
  const pathname = usePathname();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  if (!pathname.startsWith("/studio") || pathname === "/studio" || pathname === "/studio/access") return null;

  const renderLink = ({ href, label, icon: Icon }: { href: string; label: string; icon: typeof Home }) => (
    <Link key={href} href={href} className={isActive(pathname, href) ? "is-active" : ""}>
      <Icon size={16} strokeWidth={1.7}/><span>{label}</span>{isActive(pathname, href) && <i/>}
    </Link>
  );

  return <>
    <aside className="studio-global-nav hidden lg:flex" aria-label="Founder Studio navigation">
      <Link href="/studio" className="studio-global-brand"><span>THOUGHTS<br/>OF CEE</span><small>THE CREATIVE HOUSE</small></Link>
      <div className="studio-global-nav__label">YOUR WORKSPACE</div>
      <nav className="studio-global-nav__links">
        {primary.map(renderLink)}
        {groups.map((group) => {
          return <section className="studio-nav-group" key={group.label}>
            <p className="studio-nav-group__label">{group.label}</p>
            {group.items.map(renderLink)}
          </section>;
        })}
      </nav>
      <div className="studio-global-nav__foot">PRIVATE FOUNDER SPACE<br/><span>Nothing publishes without your approval.</span></div>
    </aside>

    <nav className="studio-mobile-nav lg:hidden" aria-label="Founder Studio navigation">
      {primary.map(({href,label,icon:Icon}) => (
        <Link key={href} href={href} className={isActive(pathname, href) ? "is-active" : ""}><Icon size={15}/><span>{label}</span></Link>
      ))}
      {groups.map((group) => {
        const expanded = openGroup === group.label;
        const active = group.items.some((item) => isActive(pathname, item.href));
        return <div className="studio-mobile-nav__group" key={group.label}>
          <button type="button" aria-expanded={expanded} onClick={() => setOpenGroup(expanded ? null : group.label)} className={active ? "is-active" : ""}>
            <span>{group.label}</span><ChevronDown size={13}/>
          </button>
          {expanded && <div className="studio-mobile-nav__menu">
            {group.items.map(({href,label,icon:Icon}) => <Link key={href} href={href} className={isActive(pathname, href) ? "is-active" : ""}><Icon size={14}/>{label}</Link>)}
          </div>}
        </div>;
      })}
    </nav>
  </>;
}
