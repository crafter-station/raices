import type { Metadata } from "next";
import { Archivo, IBM_Plex_Mono, Newsreader } from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-newsreader",
});

const archivo = Archivo({
  subsets: ["latin"],
  variable: "--font-archivo",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: "500",
  variable: "--font-plex-mono",
});

export const metadata: Metadata = {
  title: "raices · Cada dato con su partida",
  description:
    "Tu árbol genealógico con tu agente de IA. Cada dato con su partida. CLI agent-first y skill open-source hecha para los apellidos y archivos de Latinoamérica.",
  metadataBase: new URL("https://raices.crafter.run"),
  openGraph: {
    title: "raices · Cada dato con su partida",
    description:
      "CLI agent-first y skill open-source para armar y auditar árboles genealógicos con rigor documental en LATAM.",
    type: "website",
    locale: "es_PE",
  },
  twitter: {
    card: "summary_large_image",
    title: "raices · Cada dato con su partida",
    description:
      "Tu árbol genealógico con tu agente de IA. Hecho para los apellidos y archivos de Latinoamérica.",
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${newsreader.variable} ${archivo.variable} ${plexMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
