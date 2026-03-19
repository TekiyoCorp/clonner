import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Clonner — Website to React Converter",
  description: "Convert any website URL into clean React/Next.js components",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
