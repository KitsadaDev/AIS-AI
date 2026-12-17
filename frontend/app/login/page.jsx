'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth.jsx';
import { isDemoMode } from '@/lib/supabase.js';
import { Brand, SoundWaves } from '@/components/Brand.jsx';
import { BlurFadeText, ShimmerButton } from '@/components/MotionUI.jsx';

const SLOGANS = [
  'แจ้งเตือนก่อนครบงวด\nตรงเวลาทุกราย',
  'ยืนยันชื่อก่อนแจ้งยอด\nมั่นใจตาม PDPA',
  'ถอดเสียง สรุปผล\nส่ง Webhook ทันที',
];

export default function LoginPage() {
  const { user, ready, signIn, enterDemo } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('chayapha@inno-brand.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sloganIndex, setSloganIndex] = useState(0);

  useEffect(() => {
    if (ready && user) router.replace('/dashboard');
  }, [ready, user, router]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setSloganIndex((i) => (i + 1) % SLOGANS.length);
    }, 3400);
    return () => window.clearInterval(id);
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('กรุณากรอกอีเมลและรหัสผ่าน');
      return;
    }
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <section className="login-hero">
        <SoundWaves opacity={0.14} />
        <Link href="/" style={{ textDecoration: 'none' }}>
          <Brand tone="dark" sub="AIS AI Voice Bot · InnoHome" />
        </Link>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <span className="lp-badge">สินเชื่อขายฝากและจำนองอสังหาริมทรัพย์</span>
          <p className="login-headline">
            <BlurFadeText textKey={sloganIndex}>
              <em>{SLOGANS[sloganIndex]}</em>
            </BlurFadeText>
          </p>
          <p className="lp-lead" style={{ fontSize: 15.5 }}>
            คอนโซลควบคุมการโทรออกแจ้งเตือนอัตโนมัติ 3 วันก่อนครบงวด สำหรับทีมงาน บริษัท อินโนเวสเตอร์ จำกัด (InnoHome)
          </p>
        </div>
        <div style={{ fontSize: 13, color: '#98B0A1' }}>
          จัดเก็บข้อมูลในประเทศไทย (Thailand Region) · ลบไฟล์เสียงอัตโนมัติตามนโยบาย PDPA
        </div>
      </section>

      <section className="login-panel">
        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <Link href="/" className="small muted" style={{ textDecoration: 'none' }}>← กลับหน้าแรก</Link>
          <div>
            <h1 style={{ fontFamily: 'var(--display)', fontSize: 28, fontWeight: 600, marginBottom: 4 }}>เข้าสู่ระบบคอนโซล</h1>
            <p className="small muted">จัดการรายชื่อผู้กู้ สถานะการโทรออก และ Webhook ของ InnoHome</p>
          </div>

          <label className="input-group">
            อีเมลพนักงาน
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="chayapha@inno-brand.com"
            />
          </label>
          <label className="input-group">
            รหัสผ่าน
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>

          {error && <p className="alert alert-err" role="alert">{error}</p>}

          <button type="submit" className="btn btn-dark btn-block" disabled={busy}>
            {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
          </button>

          {isDemoMode && (
            <>
              <div className="divider"><span>หรือทดลองใช้งานทันที</span></div>
              <ShimmerButton className="btn btn-brand btn-block" onClick={enterDemo}>
                เข้าสู่โหมดเดโม (บัญชีคุณชญาภา · InnoHome) →
              </ShimmerButton>
              <p className="small muted center" style={{ lineHeight: 1.65 }}>
                ทดลองดู Dashboard, บอร์ดสถานะการโทร, ทดลองโทรออกจำลอง, นำเข้าผู้กู้ CSV และตั้งค่า Webhook / PDPA ได้ทันที
              </p>
            </>
          )}
        </form>
      </section>
    </div>
  );
}
