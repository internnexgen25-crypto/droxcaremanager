import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { AccentThemeProvider } from "@/components/providers/accent-theme-provider";
import { Toaster } from "sonner";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Droxcare Manager Portal",
    template: "%s | Droxcare Manager Portal",
  },
  description:
    "Droxcare corporate task scheduler, sales pipeline, meetings, real-time team chat, and operations portal.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen font-sans">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange={false}
        >
          <AccentThemeProvider>
            {children}
            <Toaster
              position="bottom-right"
              toastOptions={{
                className:
                  "border border-border bg-card text-card-foreground shadow-elevated rounded-lg text-sm",
              }}
            />
          </AccentThemeProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
