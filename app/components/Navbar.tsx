"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const links = [
  { label: "Home", href: "/" },
  { label: "Letters", href: "/letters" },
  { label: "Fragments", href: "/fragments" },
  { label: "About", href: "/about" },
];

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname() || "/";

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(href + "/");
  };

  return (
    <header className="site-header">
      <nav aria-label="Main navigation" className="site-nav">
        <Link
          href="/"
          className="site-wordmark"
          aria-label="Thoughts of Cee home"
          onClick={() => setOpen(false)}
        >
          Thoughts of Cee
        </Link>

        <div className="site-nav__links">
          {links.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={"site-nav__link" + (active ? " is-active" : "")}
              >
                {link.label}
              </Link>
            );
          })}
        </div>

        <button
          type="button"
          className="site-nav__toggle"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        >
          <span>{open ? "Close" : "Menu"}</span>
          <span aria-hidden="true">{open ? "×" : "+"}</span>
        </button>
      </nav>

      {open && (
        <div className="site-nav__mobile">
          {links.map((link) => {
            const active = isActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={"site-nav__mobile-link" + (active ? " is-active" : "")}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      )}
    </header>
  );
}
