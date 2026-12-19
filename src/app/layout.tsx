import type { Metadata } from "next";
import { Raleway, Rubik } from "next/font/google";
import "./globals.css";
import AppChrome from "@/components/AppChrome";
import { getSettings } from "@/lib/settings";
import { getUserEmail, isCoupleUser, isSupabaseConfigured } from "@/lib/supabase/server";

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
  const authConfigured = isSupabaseConfigured();
  const userEmail = authConfigured ? await getUserEmail() : null;
  const isCouple = authConfigured ? await isCoupleUser() : true;
  return (
    <html lang="id" className={`${raleway.variable} ${rubik.variable}`}>
      <body>
        <AppChrome
          coupleName={settings.coupleName}
          userEmail={userEmail}
          authConfigured={authConfigured}
          isCouple={isCouple}
        >
          {children}
        </AppChrome>
      </body>
    </html>
  );
}
