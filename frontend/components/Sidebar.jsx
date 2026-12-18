'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  GridIcon,
  KanbanIcon,
  LogoutIcon,
  MicIcon,
  PanelLeftIcon,
  SettingsIcon,
  UsersIcon,
} from './Icons.jsx';
import { Brand } from './Brand.jsx';
import { displayName, useAuth } from '@/lib/auth.jsx';
import { useData } from '@/lib/store.jsx';
import { MONTHLY_MINUTES, monthMinutesUsed } from '@/lib/format.js';

export const APP_LINKS = [
  { href: '/dashboard', label: 'Dashboard', icon: GridIcon },
  { href: '/pipeline', label: 'สถานะการโทร', icon: KanbanIcon },
  { href: '/customers', label: 'รายชื่อผู้กู้', icon: UsersIcon },
  { href: '/campaigns', label: 'กฎการโทร & บอท', icon: MicIcon },
  { href: '/settings', label: 'Webhook & PDPA', icon: SettingsIcon },
];

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isDemoSession, signOut } = useAuth();
  const { calls = [], borrowers = [], campaign } = useData();
  const [isCollapsed, setIsCollapsed] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem('innohome-sidebar-collapsed');
    if (saved !== null) setIsCollapsed(saved === 'true');
  }, []);

  function toggleCollapse() {
    setIsCollapsed((cur) => {
      const next = !cur;
      window.localStorage.setItem('innohome-sidebar-collapsed', String(next));
      return next;
    });
  }

  const usedMinutes = monthMinutesUsed(calls);
  const minuteLimit = MONTHLY_MINUTES;
  const remainingMinutes = Math.max(0, minuteLimit - usedMinutes);
  const usagePercent = Math.min(100, (usedMinutes / minuteLimit) * 100);
  const failedCalls = calls.filter((c) => c.stage === 'failed').length;
  const retryCalls = calls.filter((c) => c.stage === 'retry_scheduled').length;
  const unpaidCount = borrowers.filter((b) => b.payment_status === 'unpaid').length;

  const badges = {
    '/pipeline': failedCalls || retryCalls,
    '/customers': unpaidCount,
  };

  async function logout() {
    await signOut();
    router.replace('/');
  }

  return (
    <aside className={'sidebar' + (isCollapsed ? ' collapsed' : '')} aria-label="แถบนำทางหลัก">
      <div className="sidebar-brand-row">
        <Link href="/" aria-label="กลับหน้าแรก InnoHome Voice" style={{ textDecoration: 'none', minWidth: 0 }}>
          <Brand size={34} sub="AIS AI Voice Bot" tone="dark" />
        </Link>
        <button
          type="button"
          className="collapse-toggle"
          onClick={toggleCollapse}
          aria-label={isCollapsed ? 'ขยายเมนูด้านข้าง' : 'ย่อเมนูด้านข้าง'}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
        >
          <PanelLeftIcon />
        </button>
      </div>

      <nav className="nav-section" aria-label="เมนูหลัก">
        <p className="nav-section-label">เมนูจัดการ</p>
        <div className="nav-list">
          {APP_LINKS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            const badge = badges[href];
            const alert = href === '/pipeline' && failedCalls > 0;
            return (
              <Link
                key={href}
                href={href}
                className={'nav-link' + (active ? ' active' : '')}
                aria-current={active ? 'page' : undefined}
                title={isCollapsed ? label : undefined}
              >
                <Icon />
                <span className="nav-link-label">{label}</span>
                {badge > 0 && (
                  <span
                    className={'nav-badge num' + (alert ? ' alert' : '')}
                    aria-label={`${badge} รายการ`}
                  >
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </nav>

      <div className="sidebar-quota">
        <div className="sidebar-quota-head">
          <span className="sidebar-quota-title">AIS Voice Bot</span>
          <span className="status-pill">{campaign?.pilotMode ? 'Pilot' : 'พร้อมทำงาน'}</span>
        </div>
        <div className="sidebar-quota-sub">
          Caller ID: <span className="num">{campaign?.callerId || '02-114-8899'}</span>
        </div>
        <div className="quota-row">
          <span>คงเหลือเดือนนี้</span>
          <strong className="num font-semibold">
            {remainingMinutes.toLocaleString('th-TH')} / {minuteLimit.toLocaleString('th-TH')} นาที
          </strong>
        </div>
        <div
          className="progress-track"
          role="progressbar"
          aria-label="การใช้งานนาทีโทรออกประจำเดือน"
          aria-valuemin={0}
          aria-valuemax={minuteLimit}
          aria-valuenow={usedMinutes}
        >
          <span className="progress-fill" style={{ width: `${usagePercent}%` }} />
        </div>
        {isDemoSession && <span className="tag tag-dark-accent" style={{ alignSelf: 'flex-start' }}>โหมดข้อมูลตัวอย่าง</span>}
      </div>

      <div className="user-box">
        <span className="avatar avatar-dark" aria-hidden="true">
          {displayName(user).charAt(0).toUpperCase()}
        </span>
        <span className="user-text">
          <span className="user-name">{displayName(user)}</span>
          <span className="user-email">{user?.email}</span>
        </span>
        <button
          type="button"
          className="btn btn-dark-ghost btn-icon-sm"
          onClick={logout}
          aria-label="ออกจากระบบ"
          title="ออกจากระบบ"
        >
          <LogoutIcon width={16} height={16} />
        </button>
      </div>
    </aside>
  );
}
