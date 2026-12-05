import { getVerifiedAdmin } from "@/lib/auth";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminMobileNav from "@/components/admin/AdminMobileNav";
import AdminAuthGuard from "@/components/admin/AdminAuthGuard";
import "./admin-theme.css";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await getVerifiedAdmin();
  const storeName = process.env.STORE_NAME || "j0eeys Premiums";

  return (
    <AdminAuthGuard isAuthenticated={Boolean(admin)}>
      <div className="admin-shell min-h-screen bg-[#fffaf7] text-[#392c35] flex">
        {/* Desktop navigation */}
        <AdminSidebar adminEmail={admin?.email} storeName={storeName} />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Mobile Navigation Header */}
          <AdminMobileNav storeName={storeName} adminEmail={admin?.email} />

          <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
            {children}
          </main>
        </div>
      </div>
    </AdminAuthGuard>
  );
}
