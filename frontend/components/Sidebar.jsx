'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { GridIcon, KanbanIcon, LogoutIcon, MicIcon, SettingsIcon, UsersIcon } from './Icons.jsx';
import { Brand, BrandMark, SoundWaves } from './Brand.jsx';
import { isDemoMode } from '@/lib/supabase.js';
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
  const { user, signOut } = useAuth();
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
    <nav className={'sidebar' + (isCollapsed ? ' collapsed' : '')} aria-label="เมนูหลัก">
      <SoundWaves opacity={0.09} />
      <div className="brand-row">
        <Link href="/" className="brand-link" aria-label="หน้าแรก InnoHome Voice" style={{ textDecoration: 'none' }}>
          <Brand tone="dark" sub="AIS AI Voice Bot" />
        </Link>
        <button
          type="button"
          className="collapse-toggle"
          onClick={toggleCollapse}
          aria-label={isCollapsed ? 'ขยายเมนูด้านข้าง' : 'ย่อเมนูด้านข้าง'}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="m14.5 5-7 7 7 7" />
            <path d="M20 5v14" opacity=".55" />
          </svg>
        </button>
      </div>

      <div>
        <p className="nav-label">เมนูจัดการ</p>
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
                    className={'nav-badge' + (alert ? ' alert' : '')}
                    aria-label={`${badge} รายการ`}
                  >
                    {badge}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      <div className="bot-card">
        <div className="bot-card-head">
          <span className="bot-avatar"><BrandMark size={36} /></span>
          <div>
            <div className="bot-card-title">AIS Voice Bot</div>
            <span className="live">{campaign?.pilotMode ? 'โหมดทดลอง Pilot 5–10 ราย' : 'พร้อมโทรออกอัตโนมัติ'}</span>
          </div>
        </div>
        <span className="bot-card-sub">Caller ID: {campaign?.callerId || '02-114-8899'} · ไทย</span>
        <div className="bot-usage">
          <div className="bot-usage-row">
            <span>นาทีคงเหลือเดือนนี้</span>
            <strong className="num">{remainingMinutes.toLocaleString('th-TH')} / {minuteLimit.toLocaleString('th-TH')}</strong>
          </div>
          <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={minuteLimit} aria-valuenow={usedMinutes}>
            <span className="progress-fill" style={{ width: `${usagePercent}%` }} />
          </div>
          <span className="bot-usage-note">ใช้ไปแล้ว {usedMinutes} นาที · แพ็กเกจ Starter</span>
        </div>
        {isDemoMode && <span className="demo-badge">โหมดข้อมูลตัวอย่าง</span>}
      </div>

      <div className="user-box">
        <span className="avatar avatar-dark" aria-hidden="true">{displayName(user).charAt(0).toUpperCase()}</span>
        <span className="user-text">
          <span className="user-name">{displayName(user)}</span>
          <span className="user-email">{user?.email}</span>
        </span>
        <button type="button" className="logout-btn" onClick={logout} aria-label="ออกจากระบบ" title="ออกจากระบบ">
          <LogoutIcon />
        </button>
      </div>
    </nav>
  );
}
