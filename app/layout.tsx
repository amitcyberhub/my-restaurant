
import type { Metadata } from "next";
import "./globals.css";
import "./premium-glass.css";
import { ThemeProvider } from "../components/ThemeProvider";

export const metadata: Metadata = {
  title: "My Restaurant | Fresh food, warm moments",
  description:
    "Explore the menu, order at your table and enjoy fresh food at My Restaurant.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
