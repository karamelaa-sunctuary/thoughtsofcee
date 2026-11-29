"use client";

import { useEffect, useMemo, useState } from "react";

type Theme = {
  paper: string; paperLight: string; ink: string; softInk: string;
  accent: string; line: string; headingFont: string; bodyFont: string;
  editorialFont: string; radius: number; subtitle: string;
};
const DEFAULTS: Theme = {
  paper: "#EAE4DB", paperLight: "#F5F0E9", ink: "#000000", softInk: "#292522",
  accent: "#765D4B", line: "#CFC4B7",
  headingFont: 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif',
  bodyFont: 'var(--font-manrope), Manrope, Arial, sans-serif',
  editorialFont: 'var(--font-cormorant), Georgia, serif',
  radius: 14, subtitle: "FOUNDER STUDIO",
};
export const STUDIO_THEME_KEY = "toc-studio-brand-theme-v1";
export function StudioThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setTheme] = useState<Theme>(DEFAULTS);
  useEffect(() => {
    const applySaved = () => {
      try { const saved = localStorage.getItem(STUDIO_THEME_KEY); setTheme(saved ? { ...DEFAULTS, ...JSON.parse(saved) } : DEFAULTS); }
      catch { setTheme(DEFAULTS); }
    };
    applySaved();
    window.addEventListener("toc-studio-theme-updated", applySaved);
    return () => window.removeEventListener("toc-studio-theme-updated", applySaved);
  }, []);
  const style = useMemo(() => ({
    "--studio-paper": theme.paper, "--studio-paper-light": theme.paperLight,
    "--studio-ink": theme.ink, "--studio-soft-ink": theme.softInk,
    "--studio-accent": theme.accent, "--studio-line": theme.line,
    "--studio-heading-font": theme.headingFont, "--studio-body-font": theme.bodyFont,
    "--studio-editorial-font": theme.editorialFont, "--studio-radius": `${theme.radius}px`,
  }) as React.CSSProperties, [theme]);
  return <div data-studio-theme style={style}>{children}</div>;
}
