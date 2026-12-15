import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GitHub JSON Manager",
  description: "Safely edit JSON files in your GitHub repositories.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
