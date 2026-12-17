'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useAuth } from '@/lib/auth.jsx';
import { Brand, SoundWaves } from '@/components/Brand.jsx';
import { CheckIcon, MicIcon, PhoneIcon, PlayIcon, ShieldIcon, WebhookIcon } from '@/components/Icons.jsx';
import {
  BlurFadeText,
  BorderBeam,
  NumberTicker,
  ShimmerButton,
  SpotlightCard,
  VoiceWaveform,
} from '@/components/MotionUI.jsx';
import { speakThaiDemo } from '@/lib/format.js';

const DEMOS = [
  {
    label: 'ยืนยันตัวตนผ่าน & นัดชำระ',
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
    label: 'ไม่ใช่เจ้าตัว (วางสายตาม PDPA)',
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
    label: 'ไม่รับสาย (โทรซ้ำครั้งที่ 2)',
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
    price: 'ฟรี / ค่าบริการตามจริง',
    setup: 'ไม่มีค่าติดตั้ง',
    contract: 'ไม่มีสัญญาขั้นต่ำ (14 วัน)',
    detail: 'ทดสอบเสียงภาษาไทย ยืนยันชื่อผู้รับสาย ถอดเสียง และทดลองรับ Webhook เข้าระบบ InnoHome ก่อนตัดสินใจ',
    featured: false,
  },
  {
    name: 'Starter (แนะนำสำหรับ InnoHome)',
    minutes: '150 นาที / เดือน (~60–80 สาย)',
    price: '2,900',
    unit: 'บาท / เดือน',
    setup: 'ค่าติดตั้ง 15,000 บาท (ครั้งเดียว)',
    contract: 'สัญญาขั้นต่ำ 6 เดือน · นาทีส่วนเกิน 18 บาท/นาที',
    detail: 'ครอบคลุมปริมาณ 40–60 สาย/เดือน (สายละ 1–2 นาที รวม ~100 นาที/เดือน) พร้อม Caller ID บริษัท, Webhook และ PDPA Auto-Purge',
    featured: true,
  },
  {
    name: 'Growth (รองรับขยายในอนาคต)',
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
  const estPackage = estMinutes <= 150 ? 'Starter (2,900 บาท/เดือน)' : estMinutes <= 500 ? 'Growth (7,500 บาท/เดือน)' : 'Enterprise (ติดต่อฝ่ายขาย)';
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
    <div>
      <div className="lp-dark">
        <SoundWaves opacity={0.14} />
        <header className="lp-nav">
          <Brand tone="dark" sub="AIS AI Voice Bot · InnoHome" />
          <nav className="lp-nav-links" aria-label="ส่วนเนื้อหา">
            <a href="#workflow">ขั้นตอนการทำงาน</a>
            <a href="#brief-qa">คำตอบตามบรีฟ</a>
            <a href="#pricing">ใบเสนอราคา & แพ็กเกจ</a>
          </nav>
          <div style={{ display: 'flex', gap: 10 }}>
            <Link href={ctaHref} className="btn btn-brand btn-sm">
              {user ? 'เปิดคอนโซล' : 'เข้าสู่ระบบ / โหมดเดโม'}
            </Link>
          </div>
        </header>

        <section className="lp-hero-inner">
          <div className="lp-hero-text">
            <span className="lp-badge">ข้อเสนอโซลูชันสำหรับ บริษัท อินโนเวสเตอร์ จำกัด (InnoHome)</span>
            <h1>
              AI Voice Bot โทรแจ้งเตือนก่อนครบงวด <em>ปลอดภัยตาม PDPA</em>
            </h1>
            <p className="lp-lead">
              โทรออกเบอร์มือถือไทยด้วยเสียงภาษาไทยที่เป็นธรรมชาติ ล่วงหน้า 3 วันก่อนครบกำหนดชำระ เฉพาะรายที่ยังไม่ชำระ
              ยืนยันชื่อผู้รับสายก่อนแจ้งยอด ไม่รับสายโทรซ้ำอีก 1 ครั้ง พร้อมถอดเสียง สรุปผล และส่งเข้า Webhook ระบบบริษัททันที
            </p>
            <div className="lp-cta">
              <ShimmerButton href={ctaHref} className="btn btn-brand btn-lg">
                ทดลองคอนโซลเดโมทันที →
              </ShimmerButton>
              <button type="button" className="btn btn-ghost-light btn-lg" onClick={handleSpeak}>
                <PlayIcon /> {speaking ? 'หยุดเสียงตัวอย่าง' : 'ฟังเดโมเสียงภาษาไทย'}
                <VoiceWaveform active={speaking} tone="dark" bars={6} />
              </button>
            </div>
            <p className="small" style={{ color: '#98B0A1' }}>
              จัดทำสำหรับ: คุณชญาภา วิมลเศรษฐ · INNOVESTOR CO., LTD. (chayapha@inno-brand.com · 090-946-3991)
            </p>
          </div>

          <div className="lp-mock">
            <div className="lp-call">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <strong style={{ fontSize: 15 }}>จำลองสายโทรออกภาษาไทย</strong>
                  <VoiceWaveform active={speaking} tone="light" bars={8} />
                </div>
                <span className={`stage-badge ${demo.badgeClass}`}>
                  <span className="dot" /> {demo.status}
                </span>
              </div>

              <div className="pills" style={{ marginBottom: 14 }}>
                {DEMOS.map((d, i) => (
                  <button
                    key={d.label}
                    type="button"
                    className={'pill' + (activeDemo === i ? ' active' : '')}
                    onClick={() => selectDemo(i)}
                  >
                    {d.label}
                  </button>
                ))}
              </div>

              <BlurFadeText as="div" textKey={activeDemo} className="transcript" style={{ display: 'flex' }}>
                {demo.transcript.map(([role, text], idx) => (
                  <div key={idx} className={`bubble-wrap ${role}`}>
                    <span className="bubble-who">{role === 'bot' ? 'AIS AI Voice Bot (InnoHome)' : 'ผู้รับสาย'}</span>
                    <div className="bubble">{text}</div>
                  </div>
                ))}
              </BlurFadeText>
            </div>

            <div className="lp-webhook-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8, color: '#A6EE62', fontWeight: 600 }}>
                <span>Webhook Payload → ระบบ InnoHome</span>
                <span>Thailand Region</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 14px', fontSize: 12.5 }}>
                <div><span style={{ color: '#98B0A1' }}>สถานะ:</span> {demo.webhookSummary.status}</div>
                <div><span style={{ color: '#98B0A1' }}>ครั้งที่โทร:</span> {demo.webhookSummary.attempt}</div>
                <div><span style={{ color: '#98B0A1' }}>สรุปผล:</span> {demo.webhookSummary.intent}</div>
                <div><span style={{ color: '#98B0A1' }}>ไฟล์เสียง:</span> {demo.webhookSummary.audio}</div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 4 ขั้นตอนการทำงาน */}
      <section id="workflow" className="lp-section">
        <div className="lp-section-head">
          <span className="eyebrow">การทำงานอัตโนมัติ</span>
          <h2 className="lp-h2">ครบวงจรตั้งแต่คัดกรองผู้กู้จนถึงส่งผลเข้า Webhook</h2>
          <p className="muted">ออกแบบตรงตามเงื่อนไขสินเชื่อขายฝากและจำนองอสังหาริมทรัพย์ของ InnoHome</p>
        </div>

        <div className="lp-grid-4">
          <SpotlightCard as="article" className="card lp-feature">
            <span className="lp-feature-icon"><PhoneIcon /></span>
            <h3>1. โทรเตือนก่อนครบงวด 3 วัน</h3>
            <p className="small muted">คัดกรองเฉพาะสัญญาที่ยังไม่ชำระ โทรออกเบอร์มือถือไทยโดยโชว์ Caller ID ของบริษัท และโทรซ้ำอัตโนมัติอีก 1 ครั้งเมื่อไม่รับสาย</p>
          </SpotlightCard>
          <SpotlightCard as="article" className="card lp-feature">
            <span className="lp-feature-icon"><ShieldIcon /></span>
            <h3>2. ยืนยันชื่อผู้รับสาย (PDPA)</h3>
            <p className="small muted">บอทถามยืนยันชื่อเจ้าของสัญญาก่อนเปิดเผยยอดชำระ หากไม่ใช่เจ้าตัวจะขออภัยและวางสายทันที</p>
          </SpotlightCard>
          <SpotlightCard as="article" className="card lp-feature">
            <span className="lp-feature-icon"><MicIcon /></span>
            <h3>3. ถอดเสียงไทย & สรุปผล</h3>
            <p className="small muted">ถอดบทสนทนาภาษาไทยเต็มรูปแบบ พร้อม AI สรุปเจตนาการชำระ (ชำระตรงเวลา / ขอเลื่อน / ชำระแล้ว) และบันทึกไฟล์เสียง</p>
          </SpotlightCard>
          <SpotlightCard as="article" className="card lp-feature">
            <span className="lp-feature-icon"><WebhookIcon /></span>
            <h3>4. ส่ง Webhook & ลบตาม PDPA</h3>
            <p className="small muted">ส่งผลเข้าระบบบริษัทผ่าน Webhook/API ทันที เก็บข้อมูลในประเทศไทย และตั้งลบไฟล์เสียง/ข้อความอัตโนมัติตามกำหนด</p>
          </SpotlightCard>
        </div>
      </section>

      {/* คำตอบครบทุกข้อจากบรีฟ */}
      <section id="brief-qa" className="lp-section" style={{ paddingTop: 12 }}>
        <div className="lp-section-head">
          <span className="eyebrow">คำตอบประกอบการพิจารณา</span>
          <h2 className="lp-h2">ตอบครบทุกคำถามจากบรีฟของ InnoHome</h2>
          <p className="muted">รายละเอียดทางเทคนิคและการปฏิบัติตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล (PDPA)</p>
        </div>

        <div className="lp-qa-grid">
          {BRIEF_QA.map((item) => (
            <article key={item.q} className="card lp-feature">
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <span style={{ color: 'var(--brand-deep)', marginTop: 2, flexShrink: 0 }}><CheckIcon /></span>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <h3 style={{ fontSize: 15.5, lineHeight: 1.45 }}>{item.q}</h3>
                  <p className="small muted" style={{ lineHeight: 1.7 }}>{item.a}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* แพ็กเกจและเครื่องคำนวณ */}
      <section id="pricing" className="lp-section" style={{ paddingTop: 12 }}>
        <div className="lp-section-head">
          <span className="eyebrow">ใบเสนอราคาเบื้องต้น</span>
          <h2 className="lp-h2">แพ็กเกจที่คุ้มค่าสำหรับ 40–60 สาย/เดือน และรองรับการขยายตัว</h2>
          <p className="muted">รองรับการทดลอง Pilot 5–10 รายก่อนใช้งานจริง ไม่มีค่าใช้จ่ายแอบแฝง</p>
        </div>

        <div className="lp-grid-3" style={{ marginBottom: 22 }}>
          {PRICING.map((plan) => (
            <SpotlightCard
              key={plan.name}
              as="article"
              className={`card lp-feature${plan.featured ? ' border-beam-host' : ''}`}
              style={plan.featured ? { borderColor: 'rgba(21, 122, 70, 0.35)', background: 'linear-gradient(155deg, #FFFFFF 0%, #F2FBF0 100%)' } : undefined}
            >
              {plan.featured && <BorderBeam />}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <h3 style={{ fontSize: 17 }}>{plan.name}</h3>
                {plan.featured && <span className="tag tag-old">เหมาะกับ InnoHome</span>}
              </div>
              <p className="small muted">{plan.minutes}</p>
              <div style={{ margin: '6px 0' }}>
                <strong style={{ fontSize: 30, color: 'var(--brand-ink)' }}>{plan.price}</strong>
                {plan.unit && <span className="small muted"> {plan.unit}</span>}
              </div>
              <p className="small strong">{plan.setup}</p>
              <p className="small muted">{plan.contract}</p>
              <p className="small" style={{ lineHeight: 1.65, color: 'var(--ink-2)', marginTop: 6 }}>{plan.detail}</p>
            </SpotlightCard>
          ))}
        </div>

        <div className="card" style={{ padding: 24, display: 'flex', flexWrap: 'wrap', gap: 24, alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ flex: '1 1 320px', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3 style={{ fontSize: 17 }}>ประเมินปริมาณการใช้งานรายเดือน</h3>
            <p className="small muted">เลื่อนปรับจำนวนสายโทรออกต่อเดือน (เฉลี่ยสายละ 1.8 นาที รวมกรณีโทรซ้ำบางราย)</p>
            <input
              type="range"
              min={20}
              max={400}
              step={10}
              value={callsPerMonth}
              onChange={(e) => setCallsPerMonth(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#157A46' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, color: 'var(--muted)' }}>
              <span>20 สาย/เดือน</span>
              <strong style={{ color: 'var(--ink)' }}>
                <NumberTicker value={callsPerMonth} duration={260} /> สาย/เดือน (~<NumberTicker value={estMinutes} duration={260} /> นาที)
              </strong>
              <span>400 สาย/เดือน</span>
            </div>
          </div>
          <div style={{ background: 'var(--brand-soft)', border: '1px solid #C8E6A3', borderRadius: 16, padding: '16px 22px', minWidth: 260 }}>
            <div className="small muted">แพ็กเกจที่แนะนำ</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--brand-ink)', margin: '4px 0' }}>{estPackage}</div>
            <Link href={ctaHref} className="btn btn-dark btn-sm" style={{ marginTop: 8 }}>
              เข้าสู่คอนโซลเดโม →
            </Link>
          </div>
        </div>
      </section>

      <footer className="lp-footer">
        <span>InnoHome × AIS AI Voice Bot · บริษัท อินโนเวสเตอร์ จำกัด (INNOVESTOR CO., LTD.)</span>
        <span>ติดต่อประสานงาน: คุณชญาภา วิมลเศรษฐ · chayapha@inno-brand.com · 090-946-3991</span>
      </footer>
    </div>
  );
}
