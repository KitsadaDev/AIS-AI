'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth.jsx';
import { Brand } from '@/components/Brand.jsx';
import {
  ArrowRightIcon,
  CheckIcon,
  MicIcon,
  PhoneIcon,
  PlayIcon,
  ShieldIcon,
  StopIcon,
  VolumeIcon,
  WebhookIcon,
} from '@/components/Icons.jsx';
import { FadeIn, NumberTicker } from '@/components/MotionUI.jsx';
import { speakThaiDemo } from '@/lib/format.js';

const DEMOS = [
  {
    label: 'ยืนยันตัวตนผ่าน',
    status: 'รับสาย · ยืนยันตัวตนสำเร็จ',
    badgeClass: 'ok',
    speakText:
      'สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด หรือ อินโนโฮม ค่ะ ขอเรียนสายคุณกิตติพงษ์ รัตนกุล ถูกต้องไหมคะ ขอบคุณที่ยืนยันตัวตนค่ะ ขอแจ้งเตือนกำหนดชำระค่างวดสินเชื่อขายฝาก ยอดชำระ 28,500 บาท ครบกำหนดในอีก 3 วันค่ะ',
    transcript: [
      ['bot', 'สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด (InnoHome) ค่ะ ขอเรียนสายคุณกิตติพงษ์ รัตนกุล ถูกต้องไหมคะ'],
      ['customer', 'ครับ กิตติพงษ์พูดครับ'],
      ['bot', 'ขอบคุณค่ะ ขอแจ้งเตือนค่างวดสินเชื่อขายฝาก เลขที่ IH-2569-0142 ยอด 28,500 บาท ครบกำหนดอีก 3 วันค่ะ สะดวกชำระภายในกำหนดไหมคะ'],
      ['customer', 'สะดวกครับ พรุ่งนี้เช้าโอนให้แล้วส่งสลิปในไลน์ครับ'],
    ],
    webhookSummary: {
      status: 'answered (verified)',
      attempt: '1 / 2',
      intent: 'ยืนยันชำระตรงเวลา',
      audio: 'IH-2569-0142-a1.mp3 (เก็บในไทย 90 วัน)',
    },
  },
  {
    label: 'ไม่ใช่เจ้าตัว (PDPA)',
    status: 'ไม่ใช่เจ้าของสาย · วางสายทันที',
    badgeClass: 'neutral',
    speakText:
      'สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด หรือ อินโนโฮม ค่ะ ขอเรียนสายคุณวรัญญา พิทักษ์ธรรม ถูกต้องไหมคะ ต้องขออภัยที่รบกวนค่ะ เพื่อความปลอดภัยของข้อมูลส่วนบุคคล ขอวางสายก่อนนะคะ สวัสดีค่ะ',
    transcript: [
      ['bot', 'สวัสดีค่ะ โทรจากระบบแจ้งเตือนอัตโนมัติ บริษัท อินโนเวสเตอร์ จำกัด (InnoHome) ค่ะ ขอเรียนสายคุณวรัญญา พิทักษ์ธรรม ถูกต้องไหมคะ'],
      ['customer', 'ไม่ใช่ครับ ผมเป็นน้องชาย พี่เขาไม่ได้อยู่ตรงนี้ มีเรื่องอะไรฝากไว้ไหมครับ'],
      ['bot', 'ต้องขออภัยที่รบกวนค่ะ เพื่อความปลอดภัยของข้อมูลส่วนบุคคล ขอวางสายก่อนนะคะ สวัสดีค่ะ'],
    ],
    webhookSummary: {
      status: 'wrong_person (unverified)',
      attempt: '1 / 2',
      intent: 'ไม่เปิดเผยยอดชำระ · วางสายตาม PDPA',
      audio: 'IH-2569-0160-a1.mp3 (ลบอัตโนมัติ)',
    },
  },
  {
    label: 'ไม่รับสาย (โทรซ้ำ)',
    status: 'ไม่รับสาย · ตั้งคิวโทรซ้ำอัตโนมัติ',
    badgeClass: 'warn',
    speakText:
      'ระบบตรวจสอบพบว่าไม่มีผู้รับสายในการโทรครั้งที่ 1 ระบบจะตั้งคิวโทรซ้ำอัตโนมัติอีก 1 ครั้งภายใน 2 ชั่วโมง และส่งผลการโทรกลับเข้าระบบบริษัทผ่านเว็บบุ๊กค่ะ',
    transcript: [
      ['bot', 'โทรออกเบอร์ 092-789-3344 (โชว์ Caller ID: 02-114-8899) · ครั้งที่ 1/2 — ไม่มีผู้รับสาย'],
      ['bot', 'ระบบตั้งคิวโทรซ้ำอัตโนมัติอีก 1 ครั้งในอีก 2 ชั่วโมง (เฉพาะรายที่ยังไม่ชำระ)'],
    ],
    webhookSummary: {
      status: 'retry_scheduled',
      attempt: '1 / 2 (โทรซ้ำได้อีก 1 ครั้ง)',
      intent: 'รอโทรซ้ำอัตโนมัติ',
      audio: 'ไม่มีไฟล์เสียง (ไม่รับสาย)',
    },
  },
];

const WORKFLOW_STEPS = [
  {
    icon: PhoneIcon,
    title: '1. โทรเตือนก่อนครบงวด 3 วัน',
    desc: 'คัดกรองเฉพาะสัญญาที่ยังไม่ชำระ โทรออกเบอร์มือถือไทยโดยโชว์ Caller ID ของบริษัท และโทรซ้ำอัตโนมัติอีก 1 ครั้งเมื่อไม่รับสาย',
  },
  {
    icon: ShieldIcon,
    title: '2. ยืนยันชื่อผู้รับสาย (PDPA)',
    desc: 'บอทถามยืนยันชื่อเจ้าของสัญญาก่อนเปิดเผยยอดชำระ หากไม่ใช่เจ้าตัวจะกล่าวขออภัยและวางสายทันที',
  },
  {
    icon: MicIcon,
    title: '3. ถอดเสียงไทย & สรุปผล',
    desc: 'ถอดบทสนทนาภาษาไทยเต็มรูปแบบ พร้อม AI สรุปเจตนาการชำระ (ชำระตรงเวลา / ขอเลื่อน / ชำระแล้ว) และบันทึกไฟล์เสียง',
  },
  {
    icon: WebhookIcon,
    title: '4. ส่ง Webhook & ลบตาม PDPA',
    desc: 'ส่งผลเข้าระบบบริษัทผ่าน Webhook/API ทันที เก็บข้อมูลในประเทศไทย และตั้งลบไฟล์เสียงและข้อความอัตโนมัติตามกำหนด',
  },
];

const BRIEF_QA = [
  {
    q: 'เบอร์ที่โชว์ปลายทางเป็นเบอร์ในประเทศหรือไม่ และตั้งเป็นเบอร์ของบริษัทได้หรือไม่?',
    a: 'เป็นเบอร์โทรออกในประเทศไทย (+66) ผ่านโครงข่าย AIS และสามารถตั้งค่า Caller ID เป็นเบอร์สำนักงานหรือเบอร์ที่จดทะเบียนของบริษัท อินโนเวสเตอร์ จำกัด ได้ (เช่น 02-xxx-xxxx หรือ 090-946-3991 หลังยืนยันเอกสารสิทธิ์เบอร์)',
  },
  {
    q: 'บอทถามยืนยันชื่อผู้รับสายก่อนพูดเนื้อหา และวางสายเมื่อไม่ใช่ตัวผู้รับได้หรือไม่?',
    a: 'ได้ 100% ระบบออกแบบให้มีขั้นตอน Identity Verification Gate ก่อนเข้าเนื้อหาสินเชื่อ หากผู้รับสายปฏิเสธหรือไม่ใช่เจ้าของสัญญา บอทจะกล่าวขออภัยและวางสายทันทีโดยไม่เอ่ยยอดชำระหรือข้อมูลอสังหาริมทรัพย์',
  },
  {
    q: 'ถอดเสียงสนทนาภาษาไทยและสรุปผลหลังวางสายได้หรือไม่?',
    a: 'รองรับการถอดเสียงภาษาไทย (Thai ASR) แยกผู้พูดระหว่างบอทกับลูกค้า พร้อม AI สรุปใจความสำคัญและจับเจตนาการชำระ (ยืนยันชำระตรงเวลา / ขอเลื่อน / แจ้งชำระแล้ว) ทันทีหลังวางสาย',
  },
  {
    q: 'ส่งผลการโทร (รับสาย/ไม่รับ/สรุป/ไฟล์เสียง) เข้าระบบบริษัทผ่าน Webhook หรือ API ได้หรือไม่?',
    a: 'ส่งผลแบบ Real-time ผ่าน HTTPS Webhook พร้อมลายเซ็น HMAC-SHA256 ครบทั้งสถานะรับสาย/ไม่รับ/ไม่ใช่เจ้าตัว สรุปภาษาไทย บทสนทนา และลิงก์ไฟล์เสียง พร้อมปุ่มกดส่งซ้ำหากระบบปลายทางขัดข้อง',
  },
  {
    q: 'ตั้งระยะเวลาเก็บและลบไฟล์เสียง/ข้อความได้หรือไม่ และเก็บข้อมูลในประเทศไทยหรือไม่ (PDPA)?',
    a: 'จัดเก็บข้อมูลทั้งหมดในประเทศไทย (Thailand Region — Bangkok) เพื่อปฏิบัติตาม PDPA และสามารถตั้งค่า Auto-Purge ลบไฟล์เสียงและข้อความสนทนาอัตโนมัติได้ตั้งแต่ 30, 60, 90 หรือ 180 วัน',
  },
  {
    q: 'มีบัญชีทดลอง หรือเดโมให้ทีมฟังเสียงภาษาไทยและทดลอง 5–10 รายก่อนตัดสินใจหรือไม่?',
    a: 'มีทั้งโหมดเดโมคอนโซลพร้อมปุ่มทดลองฟังเสียงภาษาไทยทันที และแพ็กเกจ Pilot ทดลองโทรออกจริงกับกลุ่มตัวอย่าง 5–10 ราย ก่อนเริ่มสัญญาใช้งานจริง',
  },
];

const PRICING = [
  {
    name: 'Pilot / ทดลองใช้งาน',
    minutes: '5–10 ราย (สูงสุด 30 นาที)',
    price: 'ฟรี / ตามใช้งานจริง',
    setup: 'ไม่มีค่าติดตั้ง',
    contract: 'ไม่มีสัญญาขั้นต่ำ (14 วัน)',
    detail: 'ทดสอบเสียงภาษาไทย ยืนยันชื่อผู้รับสาย ถอดเสียง และทดลองรับ Webhook เข้าระบบ InnoHome ก่อนตัดสินใจ',
    featured: false,
  },
  {
    name: 'Starter',
    minutes: '150 นาที / เดือน (~60–80 สาย)',
    price: '2,900',
    unit: 'บาท / เดือน',
    setup: 'ค่าติดตั้ง 15,000 บาท (ครั้งเดียว)',
    contract: 'สัญญาขั้นต่ำ 6 เดือน · นาทีส่วนเกิน 18 บาท/นาที',
    detail: 'ครอบคลุมปริมาณ 40–60 สาย/เดือน (สายละ 1–2 นาที รวม ~100 นาที/เดือน) พร้อม Caller ID บริษัท, Webhook และ PDPA Auto-Purge',
    featured: true,
  },
  {
    name: 'Growth',
    minutes: '500 นาที / เดือน (~250–300 สาย)',
    price: '7,500',
    unit: 'บาท / เดือน',
    setup: 'ฟรีค่าติดตั้งเมื่อสมัครรายปี',
    contract: 'สัญญาขั้นต่ำ 12 เดือน · นาทีส่วนเกิน 15 บาท/นาที',
    detail: 'เหมาะเมื่อพอร์ตสินเชื่อขายฝากและจำนองขยายตัว พร้อม Multi-campaign และ Dedicated Support',
    featured: false,
  },
];

export default function LandingPage() {
  const { user } = useAuth();
  const [activeDemo, setActiveDemo] = useState(0);
  const [speaking, setSpeaking] = useState(false);
  const [callsPerMonth, setCallsPerMonth] = useState(50);

  const demo = DEMOS[activeDemo];
  const estMinutes = Math.round(callsPerMonth * 1.8);
  const estPackage =
    estMinutes <= 150
      ? 'Starter (2,900 บาท/เดือน)'
      : estMinutes <= 500
        ? 'Growth (7,500 บาท/เดือน)'
        : 'Enterprise (ติดต่อฝ่ายขาย)';
  const ctaHref = user ? '/dashboard' : '/login';

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function selectDemo(idx) {
    if (speaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    }
    setActiveDemo(idx);
  }

  function handleSpeak() {
    if (speaking && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    speakThaiDemo(demo.speakText, () => setSpeaking(false));
  }

  return (
    <div className="lp-page">
      <a href="#main-content" className="skip-link">
        ข้ามไปยังเนื้อหาหลัก
      </a>

      <div className="lp-nav-wrap">
        <header className="lp-nav">
          <Brand size={34} sub="AIS AI Voice Bot · InnoHome" tone="dark" />
          <nav className="lp-nav-links" aria-label="ส่วนเนื้อหา">
            <a href="#workflow">ขั้นตอนการทำงาน</a>
            <a href="#brief-qa">คำตอบตามบรีฟ</a>
            <a href="#pricing">แพ็กเกจ & ประเมินราคา</a>
          </nav>
          <Link href={ctaHref} className="btn btn-dark-secondary btn-sm">
            {user ? 'เปิดคอนโซล' : 'เข้าสู่ระบบ'}
          </Link>
        </header>
      </div>

      <main id="main-content">
        <section className="lp-hero-section">
          <div className="lp-hero-inner">
            <div className="lp-hero-text">
              <div>
                <span className="tag tag-dark-accent">ข้อเสนอโซลูชัน · บริษัท อินโนเวสเตอร์ จำกัด (InnoHome)</span>
              </div>
              <h1>
                AI Voice Bot โทรแจ้งเตือนก่อนครบงวด <em>ปลอดภัยตาม PDPA</em>
              </h1>
              <p className="lp-lead">
                โทรออกเบอร์มือถือไทยด้วยเสียงภาษาไทยที่เป็นธรรมชาติ ล่วงหน้า 3 วันก่อนครบกำหนดชำระ เฉพาะรายที่ยังไม่ชำระ
                ยืนยันชื่อผู้รับสายก่อนแจ้งยอด ไม่รับสายโทรซ้ำอีก 1 ครั้ง พร้อมถอดเสียง สรุปผล และส่งเข้า Webhook ระบบบริษัททันที
              </p>
              <div className="lp-cta">
                <Link href={ctaHref} className="btn btn-primary btn-lg">
                  {user ? 'เข้าสู่คอนโซลจัดการ' : 'ทดลองคอนโซลเดโมทันที'}
                  <ArrowRightIcon />
                </Link>
                <button type="button" className="btn btn-dark-secondary btn-lg" onClick={handleSpeak}>
                  {speaking ? <StopIcon /> : <PlayIcon />}
                  {speaking ? 'หยุดเสียงตัวอย่าง' : 'ฟังเดโมเสียงภาษาไทย'}
                </button>
              </div>
              <p className="lp-footnote">
                จัดทำสำหรับ: คุณชญาภา วิมลเศรษฐ · INNOVESTOR CO., LTD. (chayapha@inno-brand.com · 090-946-3991)
              </p>
            </div>

            <div className="lp-demo-panel">
              <div className="card lp-demo-card">
                <div className="lp-demo-head">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <h2>จำลองสายโทรออกภาษาไทย</h2>
                    {speaking && (
                      <span className="tag tag-accent">
                        <VolumeIcon width={14} height={14} /> กำลังเล่นเสียง
                      </span>
                    )}
                  </div>
                  <span className={`stage-badge ${demo.badgeClass}`}>
                    <span className="dot" aria-hidden="true" />
                    {demo.status}
                  </span>
                </div>

                <div className="pills" role="tablist" aria-label="เลือกสถานการณ์จำลอง">
                  {DEMOS.map((d, i) => (
                    <button
                      key={d.label}
                      type="button"
                      role="tab"
                      aria-selected={activeDemo === i}
                      className={'pill' + (activeDemo === i ? ' active' : '')}
                      onClick={() => selectDemo(i)}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>

                <FadeIn contentKey={activeDemo} className="transcript">
                  {demo.transcript.map(([role, text], idx) => (
                    <div key={idx} className={`bubble-wrap ${role}`}>
                      <span className="bubble-who">
                        {role === 'bot' ? 'AIS AI Voice Bot (InnoHome)' : 'ผู้รับสาย'}
                      </span>
                      <div className="bubble">{text}</div>
                    </div>
                  ))}
                </FadeIn>

                <div className="lp-webhook-summary">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                    <span className="section-label">Webhook Payload ที่ส่งเข้าระบบ InnoHome</span>
                    <span className="tag tag-neutral">Thailand Region</span>
                  </div>
                  <div className="lp-webhook-grid">
                    <div>
                      <span className="text-muted">สถานะ: </span>
                      <span className="font-medium">{demo.webhookSummary.status}</span>
                    </div>
                    <div>
                      <span className="text-muted">ครั้งที่โทร: </span>
                      <span className="font-medium num">{demo.webhookSummary.attempt}</span>
                    </div>
                    <div>
                      <span className="text-muted">สรุปผล: </span>
                      <span className="font-medium">{demo.webhookSummary.intent}</span>
                    </div>
                    <div>
                      <span className="text-muted">ไฟล์เสียง: </span>
                      <span className="font-medium">{demo.webhookSummary.audio}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 ขั้นตอนการทำงาน */}
        <section id="workflow" className="lp-section">
          <div className="lp-section-head">
            <span className="eyebrow">การทำงานอัตโนมัติ</span>
            <h2 className="lp-h2">ครบวงจรตั้งแต่คัดกรองผู้กู้จนถึงส่งผลเข้า Webhook</h2>
            <p className="text-muted">ออกแบบตรงตามเงื่อนไขสินเชื่อขายฝากและจำนองอสังหาริมทรัพย์ของ InnoHome</p>
          </div>

          <div className="lp-grid-4">
            {WORKFLOW_STEPS.map(({ icon: Icon, title, desc }) => (
              <article key={title} className="card card-interactive lp-feature">
                <span className="lp-feature-icon">
                  <Icon />
                </span>
                <h3>{title}</h3>
                <p className="text-sm text-muted">{desc}</p>
              </article>
            ))}
          </div>
        </section>

        {/* คำตอบครบทุกข้อจากบรีฟ */}
        <section id="brief-qa" className="lp-section" style={{ paddingTop: 0 }}>
          <div className="lp-section-head">
            <span className="eyebrow">คำตอบประกอบการพิจารณา</span>
            <h2 className="lp-h2">ตอบครบทุกคำถามจากบรีฟของ InnoHome</h2>
            <p className="text-muted">รายละเอียดทางเทคนิคและการปฏิบัติตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)</p>
          </div>

          <div className="lp-qa-grid">
            {BRIEF_QA.map((item) => (
              <article key={item.q} className="card lp-feature">
                <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'flex-start' }}>
                  <span style={{ color: 'var(--accent)', marginTop: 3, flexShrink: 0 }}>
                    <CheckIcon />
                  </span>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    <h3>{item.q}</h3>
                    <p className="text-sm text-muted">{item.a}</p>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* แพ็กเกจและเครื่องคำนวณ */}
        <section id="pricing" className="lp-section" style={{ paddingTop: 0 }}>
          <div className="lp-section-head">
            <span className="eyebrow">ใบเสนอราคาเบื้องต้น</span>
            <h2 className="lp-h2">แพ็กเกจที่คุ้มค่าสำหรับ 40–60 สาย/เดือน และรองรับการขยายตัว</h2>
            <p className="text-muted">รองรับการทดลอง Pilot 5–10 รายก่อนใช้งานจริง ไม่มีค่าใช้จ่ายแอบแฝง</p>
          </div>

          <div className="lp-grid-3">
            {PRICING.map((plan) => (
              <article
                key={plan.name}
                className={`card lp-feature${plan.featured ? ' lp-plan-featured' : ''}`}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <h3>{plan.name}</h3>
                  {plan.featured && <span className="tag tag-accent">แนะนำสำหรับ InnoHome</span>}
                </div>
                <p className="text-xs text-muted">{plan.minutes}</p>
                <div className="lp-price-line">
                  <strong className="lp-price-amount num">{plan.price}</strong>
                  {plan.unit && <span className="text-xs text-muted">{plan.unit}</span>}
                </div>
                <p className="text-sm font-medium">{plan.setup}</p>
                <p className="text-xs text-muted">{plan.contract}</p>
                <p className="text-sm text-secondary" style={{ paddingTop: 'var(--space-2)', borderTop: '1px solid var(--border-subtle)' }}>
                  {plan.detail}
                </p>
              </article>
            ))}
          </div>

          <div className="card lp-calc">
            <div className="lp-calc-controls">
              <label htmlFor="calls-per-month" className="font-semibold text-base">
                ประเมินปริมาณการใช้งานรายเดือน
              </label>
              <p className="text-sm text-muted">
                เลื่อนปรับจำนวนสายโทรออกต่อเดือน (เฉลี่ยสายละ 1.8 นาที รวมกรณีโทรซ้ำบางราย)
              </p>
              <input
                id="calls-per-month"
                type="range"
                min={20}
                max={400}
                step={10}
                value={callsPerMonth}
                onChange={(e) => setCallsPerMonth(Number(e.target.value))}
                aria-valuetext={`${callsPerMonth} สายต่อเดือน ประมาณ ${estMinutes} นาที`}
                className="lp-range"
              />
              <div className="lp-calc-scale">
                <span>20 สาย/เดือน</span>
                <strong className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <NumberTicker value={callsPerMonth} /> สาย/เดือน (~<NumberTicker value={estMinutes} /> นาที)
                </strong>
                <span>400 สาย/เดือน</span>
              </div>
            </div>

            <div className="lp-calc-result">
              <span className="quota-panel-label">แพ็กเกจที่แนะนำ</span>
              <div className="lp-calc-pkg">{estPackage}</div>
              <Link href={ctaHref} className="btn btn-dark-secondary btn-sm" style={{ alignSelf: 'flex-start', marginTop: 'var(--space-1)' }}>
                เปิดคอนโซลเดโม <ArrowRightIcon />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <div className="lp-footer-wrap">
        <footer className="lp-footer">
          <span>InnoHome × AIS AI Voice Bot · บริษัท อินโนเวสเตอร์ จำกัด (INNOVESTOR CO., LTD.)</span>
          <span>ติดต่อประสานงาน: คุณชญาภา วิมลเศรษฐ · chayapha@inno-brand.com · 090-946-3991</span>
        </footer>
      </div>
    </div>
  );
}
