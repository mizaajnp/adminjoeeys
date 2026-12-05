"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";

interface AdminAuthGuardProps {
  isAuthenticated: boolean;
  children: React.ReactNode;
}

export default function AdminAuthGuard({
  isAuthenticated,
  children,
}: AdminAuthGuardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const needsAuth = !isAuthenticated && pathname !== "/admin/login";

  useEffect(() => {
    if (needsAuth) {
      router.replace("/admin/login");
    }
  }, [needsAuth, router]);

  if (needsAuth) {
    return (
      <div className="min-h-screen bg-[#fffaf7] flex items-center justify-center p-6 text-xs text-[#806b76]">
        Mengalihkan ke halaman login admin...
      </div>
    );
  }

  return <>{children}</>;
}
