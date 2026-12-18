'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth.jsx';
import { DataProvider, useData } from '@/lib/store.jsx';
import Sidebar, { APP_LINKS } from '@/components/Sidebar.jsx';
import { AlertBanner, Skeleton } from '@/components/ui.jsx';
import { RefreshIcon } from '@/components/Icons.jsx';

function WorkspaceGlobalBanner() {
  const { error, reload } = useData();
  if (!error) return null;
  return (
    <div style={{ width: '100%', maxWidth: 'var(--app-max)', margin: '0 auto', padding: 'var(--space-4) var(--space-6) 0' }}>
      <AlertBanner
        variant="error"
        title="โหลดข้อมูลจากระบบไม่สำเร็จ"
        message={error}
        hint="ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตหรือค่าตั้งค่า Supabase แล้วลองโหลดใหม่อีกครั้ง"
        action={
          <button type="button" className="btn btn-secondary btn-sm" onClick={reload}>
            <RefreshIcon /> โหลดใหม่
          </button>
        }
      />
    </div>
  );
}

export default function AppLayout({ children }) {
  const { user, ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const current = APP_LINKS.find((item) => item.href === pathname);

  useEffect(() => {
    if (ready && !user) router.replace('/login');
  }, [ready, user, router]);

  if (!ready || !user) {
    return (
      <div className="splash-shell" role="status" aria-label="กำลังเตรียมพื้นที่ทำงาน">
        <div className="card splash-card">
          <Skeleton width="48%" height={20} />
          <Skeleton width="100%" height={14} />
          <Skeleton width="80%" height={14} />
          <span className="sr-only">กำลังโหลดพื้นที่ทำงาน…</span>
        </div>
      </div>
    );
  }

  return (
    <DataProvider>
      <a href="#main-content" className="skip-link">
        ข้ามไปยังเนื้อหาหลัก
      </a>
      <div className="layout">
        <Sidebar />
        <div className="workspace-main">
          <header className="workspace-topbar">
            <nav className="topbar-breadcrumb" aria-label="ตำแหน่งปัจจุบัน">
              <Link href="/">InnoHome × AIS Voice Bot</Link>
              {current && (
                <>
                  <span aria-hidden="true">/</span>
                  <strong aria-current="page">{current.label}</strong>
                </>
              )}
            </nav>
            <span className="topbar-region">
              <span className="region-dot" aria-hidden="true" />
              จัดเก็บข้อมูลในประเทศไทย · PDPA
            </span>
          </header>
          <WorkspaceGlobalBanner />
          {children}
        </div>
      </div>
    </DataProvider>
  );
}
