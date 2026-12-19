import { Suspense } from "react";
import type { Metadata } from "next";
import { Raleway, Rubik } from "next/font/google";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import HeaderBar from "@/components/HeaderBar";
import ChatWidget from "@/components/ChatWidget";
import MobileNav from "@/components/MobileNav";
import { getSettings } from "@/lib/settings";

const raleway = Raleway({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-raleway",
  display: "swap",
});

const rubik = Rubik({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-rubik",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Bon Voyage — Wishlist Berdua",
  description: "Daftar tempat yang mau dikunjungi bareng pasangan.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const settings = await getSettings();
  return (
    <html lang="id" className={`${raleway.variable} ${rubik.variable}`}>
      <body>
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="min-w-0 flex-1">
            <Suspense fallback={null}>
              <HeaderBar coupleName={settings.coupleName} />
            </Suspense>
            <main className="px-5 pb-28 pt-2 lg:px-8 lg:pb-10">{children}</main>
          </div>
        </div>
        <MobileNav />
        <ChatWidget />
      </body>
    </html>
  );
}
