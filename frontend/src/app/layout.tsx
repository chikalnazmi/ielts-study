import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Lora, Plus_Jakarta_Sans } from "next/font/google";
import AppShell from "@/components/AppShell";
import AuthGate from "@/components/AuthGate";
import { AIProviderProvider } from "@/context/AIProviderContext";
import { AuthProvider } from "@/context/AuthContext";
import "./globals.css";
import "./room.css";
import "./study.css";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const lora = Lora({
  variable: "--font-lora",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: "English Journal",
  other: { "ej-release": "ruang-3" },
  description: "Ruang belajar bahasa Inggris harian.",
  applicationName: "English Journal",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "English Journal",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#205842",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${lora.variable} ${jetbrainsMono.variable} h-full`}
    >
      <body
        suppressHydrationWarning
        className="min-h-full bg-slate-50 text-slate-900 antialiased"
      >
        <AuthProvider>
          <AIProviderProvider>
            <AuthGate>
              <AppShell>{children}</AppShell>
            </AuthGate>
          </AIProviderProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
