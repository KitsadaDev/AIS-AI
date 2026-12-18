'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth.jsx';
import { Brand } from '@/components/Brand.jsx';
import { ArrowLeftIcon, ArrowRightIcon, CheckIcon } from '@/components/Icons.jsx';
import { AlertBanner, Spinner } from '@/components/ui.jsx';

const HIGHLIGHTS = [
  'โทรแจ้งเตือนล่วงหน้า 3 วันก่อนครบงวด เฉพาะสัญญาที่ยังไม่ชำระ',
  'ถามยืนยันชื่อผู้รับสายก่อนแจ้งยอด และวางสายทันทีหากไม่ใช่เจ้าตัวตาม PDPA',
  'ถอดเสียงสนทนาภาษาไทย สรุปเจตนา และส่งผลเข้า Webhook ระบบบริษัททันที',
];

export default function LoginPage() {
  const { user, ready, signIn, enterDemo } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState('chayapha@inno-brand.com');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace('/dashboard');
  }, [ready, user, router]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }
    setBusy(true);
    try {
      await signIn(email.trim(), password);
    } catch (err) {
      setError(err.message || 'ไม่สามารถเข้าสู่ระบบได้');
      setBusy(false);
    }
  }

  return (
    <div className="login-page">
      <a href="#login-form" className="skip-link">
        ข้ามไปยังฟอร์มเข้าสู่ระบบ
      </a>

      <section className="login-info" aria-label="ข้อมูลระบบ">
        <Link href="/" style={{ textDecoration: 'none', alignSelf: 'flex-start' }}>
          <Brand size={36} sub="AIS AI Voice Bot · InnoHome" tone="dark" />
        </Link>

        <div className="login-info-body">
          <div>
            <span className="tag tag-dark-accent">สินเชื่อขายฝากและจำนองอสังหาริมทรัพย์</span>
          </div>
          <h1>ระบบโทรแจ้งเตือนก่อนครบงวด สำหรับทีมงาน InnoHome</h1>
          <p className="login-info-lead">
            ควบคุมรายชื่อผู้กู้ กฎการโทรออกอัตโนมัติ การถอดเสียงภาษาไทย และสถานะการส่ง Webhook ได้ครบในคอนโซลเดียว
          </p>
          <ul className="login-checklist">
            {HIGHLIGHTS.map((item) => (
              <li key={item}>
                <span className="login-check-icon">
                  <CheckIcon />
                </span>
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        <p className="login-info-foot">
          จัดเก็บข้อมูลในประเทศไทย (Thailand Region) · ลบไฟล์เสียงอัตโนมัติตามนโยบาย PDPA
        </p>
      </section>

      <main id="login-form" className="login-panel">
        <form className="card login-card fade-in" onSubmit={handleSubmit} noValidate>
          <div className="login-mobile-brand">
            <Brand size={32} sub="AIS AI Voice Bot · InnoHome" />
          </div>

          <Link href="/" className="login-back">
            <ArrowLeftIcon /> กลับหน้าแรก
          </Link>

          <div className="login-heading">
            <h2>เข้าสู่ระบบคอนโซล</h2>
            <p className="text-sm text-muted">
              จัดการรายชื่อผู้กู้ สถานะการโทรออก และ Webhook ของ InnoHome
            </p>
          </div>

          <label className="input-group">
            อีเมลพนักงาน
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="chayapha@inno-brand.com"
              disabled={busy}
            />
          </label>

          <label className="input-group">
            รหัสผ่าน
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="กรอกรหัสผ่าน"
              disabled={busy}
            />
          </label>

          {error && (
            <AlertBanner
              variant="error"
              message={error}
              hint="ตรวจสอบอีเมลและรหัสผ่านอีกครั้ง หรือกดปุ่มเข้าสู่โหมดเดโมด้านล่างเพื่อทดลองใช้งานโดยไม่ต้องใช้รหัสผ่าน"
            />
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
            {busy && <Spinner />}
            {busy ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
          </button>

          <div className="divider">
            <span>หรือทดลองใช้งานทันที</span>
          </div>

          <button type="button" className="btn btn-secondary btn-block" onClick={enterDemo} disabled={busy}>
            เข้าสู่โหมดเดโม (บัญชีคุณชญาภา)
            <ArrowRightIcon />
          </button>

          <p className="text-xs text-muted text-center">
            โหมดเดโมใช้ชุดข้อมูลตัวอย่างแยกต่างหาก ไม่กระทบฐานข้อมูลจริง สามารถทดลองโทรออกเสียงภาษาไทย นำเข้า CSV และทดสอบ Webhook / PDPA ได้ทันที
          </p>
        </form>
      </main>
    </div>
  );
}
