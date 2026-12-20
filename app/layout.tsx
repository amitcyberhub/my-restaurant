import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = { title: "Purple Basil | Rooftop Dining in Lucknow", description: "Discover Purple Basil at Comfort Hotel Vista, Sushant Golf City, Lucknow. Explore our food menu, rooftop dining and table reservations." };
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) { return <html lang="en"><body>{children}</body></html>; }
