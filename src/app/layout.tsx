import type { Metadata } from "next";
import { Fredoka, Geist_Mono } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { PermissionProvider } from "@/context/PermissionContext";
import AppShell from "@/components/layout/AppShell";

const fredoka = Fredoka({
  variable: "--font-fredoka",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ODM Projects",
  description: "Project management and financial tracking tool for SMEs",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${fredoka.variable} ${geistMono.variable} antialiased`}>
        <AuthProvider>
          <PermissionProvider>
            <AppShell>
              {children}
            </AppShell>
          </PermissionProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
