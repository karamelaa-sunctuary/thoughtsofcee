import { StudioThemeProvider } from "./StudioThemeProvider";

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <StudioThemeProvider>{children}</StudioThemeProvider>;
}
