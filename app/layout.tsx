import type { Metadata } from "next";
import "./globals.css";
import AppThemeProvider from "./components/themeProvider";

export const metadata: Metadata = {
  title: "OpenStreetMap QA Viewer",
  description: "Crowdsourced OpenStreetMap verification with Google Street View",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <AppThemeProvider>{children}</AppThemeProvider>
      </body>
    </html>
  );
}
