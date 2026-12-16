import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "budd_get · Le tue finanze, con chiarezza",
  description: "Entrate, uscite e budget personali.",
  icons: { icon: "/logo.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="it">
      <body>{children}</body>
    </html>
  );
}
