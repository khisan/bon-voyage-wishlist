"use client";

import { Suspense, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import HeaderBar from "@/components/HeaderBar";
import MobileNav from "@/components/MobileNav";
import ChatWidget from "@/components/ChatWidget";

/**
 * Chrome aplikasi (sidebar, header, mobile nav, bubble chat).
 * Halaman /login tampil telanjang tanpa chrome apa pun.
 */
export default function AppChrome({
  children,
  coupleName,
  userEmail,
  authConfigured,
  isCouple,
}: {
  children: ReactNode;
  coupleName: string;
  userEmail: string | null;
  authConfigured: boolean;
  isCouple: boolean;
}) {
  const pathname = usePathname();

  if (pathname === "/login") {
    return <>{children}</>;
  }

  return (
    <>
      <div className="flex min-h-screen">
        <Sidebar isCouple={isCouple} authConfigured={authConfigured} />
        <div className="min-w-0 flex-1">
          <Suspense fallback={null}>
            <HeaderBar
              coupleName={coupleName}
              userEmail={userEmail}
              authConfigured={authConfigured}
            />
          </Suspense>
          <main className="px-5 pb-28 pt-2 lg:px-8 lg:pb-10">{children}</main>
        </div>
      </div>
      <MobileNav
        isCouple={isCouple}
        authConfigured={authConfigured}
        userEmail={userEmail}
      />
      <ChatWidget canSave={isCouple} />
    </>
  );
}
