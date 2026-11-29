import { StudioThemeProvider } from "./StudioThemeProvider";
import StudioNavigation from "./StudioNavigation";

export default function StudioLayout({ children }: { children: React.ReactNode }) {
  return <StudioThemeProvider>
    <div className="studio-app-shell">
      <StudioNavigation />
      <div className="studio-app-content">{children}</div>
    </div>
  </StudioThemeProvider>;
}
