'use client';

import { useEffect, useState } from 'react';
import { useData } from '@/lib/store.jsx';
import { CheckIcon, PhoneIcon, PlayIcon, ShieldIcon, StopIcon } from '@/components/Icons.jsx';
import { AlertBanner, Skeleton, Spinner } from '@/components/ui.jsx';
import { speakThaiDemo } from '@/lib/format.js';

export default function CampaignsPage() {
  const { campaign, loading, saveCampaign } = useData();
  const [form, setForm] = useState(campaign);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');
  const [speakingKey, setSpeakingKey] = useState('');

  useEffect(() => {
    setForm(campaign);
  }, [campaign]);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  async function handleSave(e) {
    e.preventDefault();
    setErrMsg('');
    setSavedMsg('');
    setSaving(true);
    try {
      await saveCampaign(form);
      setSavedMsg('บันทึกกฎการโทรออกและสคริปต์บอทเรียบร้อยแล้ว');
      window.setTimeout(() => setSavedMsg(''), 4000);
    } catch (err) {
      setErrMsg(err.message || 'บันทึกกฎการโทรไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  }

  function previewVoice(key, rawText) {
    if (speakingKey === key && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeakingKey('');
      return;
    }
    const sample = String(rawText || '')
      .replaceAll('{name}', 'กิตติพงษ์ รัตนกุล')
      .replaceAll('{loan_type}', 'ขายฝาก')
      .replaceAll('{contract_no}', 'ไอเอช สองห้าหกเก้า ศูนย์หนึ่งสี่สอง')
      .replaceAll('{amount}', '28,500')
      .replaceAll('{due_date}', '20 ธันวาคม');
    setSpeakingKey(key);
    speakThaiDemo(sample, () => setSpeakingKey(''));
  }

  return (
    <main id="main-content" className="main">
      <header className="page-header">
        <div className="page-title">
          <span className="eyebrow">Outbound Reminder Rules & Thai Voice Script</span>
          <h1>กฎการโทรแจ้งเตือน & สคริปต์ยืนยันตัวตน</h1>
        </div>
      </header>

      {savedMsg && <AlertBanner variant="success" message={savedMsg} onDismiss={() => setSavedMsg('')} />}
      {errMsg && (
        <AlertBanner
          variant="error"
          message={errMsg}
          hint="ตรวจสอบการเชื่อมต่อและค่าที่กรอก (เช่น จำนวนวันและช่วงเวลาโทร) แล้วลองบันทึกใหม่อีกครั้ง"
          onDismiss={() => setErrMsg('')}
        />
      )}

      {loading ? (
        <div className="settings-grid">
          <div className="card settings-card">
            <Skeleton width="55%" height={20} />
            <Skeleton height={44} />
            <Skeleton height={44} />
            <Skeleton height={44} />
          </div>
          <div className="card settings-card">
            <Skeleton width="55%" height={20} />
            <Skeleton height={76} />
            <Skeleton height={76} />
            <Skeleton height={96} />
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="settings-grid">
          {/* กฎการโทรออกและ Caller ID */}
          <section className="card settings-card">
            <div className="settings-head">
              <div className="settings-head-main">
                <span className="settings-icon">
                  <PhoneIcon />
                </span>
                <div>
                  <h2>เงื่อนไขการโทรออก & เบอร์ที่โชว์ปลายทาง</h2>
                  <p>ตั้งค่าการโทรเตือนล่วงหน้า จำนวนครั้งโทรซ้ำ และ Caller ID เบอร์ในประเทศไทยของบริษัท</p>
                </div>
              </div>
            </div>

            <div className="row-2">
              <label className="input-group">
                โทรเตือนล่วงหน้าก่อนครบงวด (วัน)
                <input
                  type="number"
                  min={1}
                  max={14}
                  value={form.daysBeforeDue}
                  onChange={(e) => setForm({ ...form, daysBeforeDue: Number(e.target.value) })}
                  disabled={saving}
                />
              </label>
              <label className="input-group">
                โทรซ้ำเมื่อไม่รับสาย (ครั้ง)
                <input
                  type="number"
                  min={0}
                  max={3}
                  value={form.maxRetries}
                  onChange={(e) => setForm({ ...form, maxRetries: Number(e.target.value) })}
                  disabled={saving}
                />
              </label>
            </div>

            <div className="row-2">
              <label className="input-group">
                เว้นระยะก่อนโทรซ้ำ (ชั่วโมง)
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={form.retryIntervalHours}
                  onChange={(e) => setForm({ ...form, retryIntervalHours: Number(e.target.value) })}
                  disabled={saving}
                />
              </label>
              <label className="input-group">
                Caller ID เบอร์ในประเทศไทย
                <input
                  value={form.callerId}
                  onChange={(e) => setForm({ ...form, callerId: e.target.value })}
                  placeholder="02-114-8899 หรือ 090-946-3991"
                  disabled={saving}
                />
              </label>
            </div>

            <div className="divider-top">
              <label className="switch-row">
                <span>โทรเฉพาะรายที่ยังไม่ชำระ (ข้ามรายที่ชำระแล้วอัตโนมัติ)</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={form.unpaidOnly}
                    onChange={(e) => setForm({ ...form, unpaidOnly: e.target.checked })}
                    disabled={saving}
                  />
                  <span />
                </span>
              </label>

              <label className="switch-row">
                <span>เปิดโหมดทดลอง Pilot (จำกัด 5–10 รายก่อนใช้งานจริง)</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={form.pilotMode}
                    onChange={(e) => setForm({ ...form, pilotMode: e.target.checked })}
                    disabled={saving}
                  />
                  <span />
                </span>
              </label>
            </div>

            <div className="row-2 divider-top">
              <label className="input-group">
                เวลาเริ่มโทร (จ.–ศ.)
                <input
                  type="time"
                  value={form.callWindowWeekday?.start || '09:00'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      callWindowWeekday: { ...form.callWindowWeekday, start: e.target.value },
                    })
                  }
                  disabled={saving}
                />
              </label>
              <label className="input-group">
                เวลาสิ้นสุดการโทร (จ.–ศ.)
                <input
                  type="time"
                  value={form.callWindowWeekday?.end || '18:00'}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      callWindowWeekday: { ...form.callWindowWeekday, end: e.target.value },
                    })
                  }
                  disabled={saving}
                />
              </label>
            </div>
          </section>

          {/* กฎยืนยันตัวตน PDPA & สคริปต์ภาษาไทย */}
          <section className="card settings-card">
            <div className="settings-head">
              <div className="settings-head-main">
                <span className="settings-icon">
                  <ShieldIcon />
                </span>
                <div>
                  <h2>สคริปต์ภาษาไทย & ด่านยืนยันตัวตน (PDPA Gate)</h2>
                  <p>บอทจะถามยืนยันชื่อผู้รับสายก่อนแจ้งยอด และวางสายทันทีหากไม่ใช่เจ้าตัว</p>
                </div>
              </div>
            </div>

            <div>
              <label className="switch-row">
                <span>ถามยืนยันชื่อผู้รับสายก่อนพูดเนื้อหาสินเชื่อ</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={form.verifyIdentityFirst}
                    onChange={(e) => setForm({ ...form, verifyIdentityFirst: e.target.checked })}
                    disabled={saving}
                  />
                  <span />
                </span>
              </label>

              <label className="switch-row">
                <span>วางสายอย่างสุภาพทันทีเมื่อไม่ใช่ตัวผู้รับ (ไม่แจ้งยอด)</span>
                <span className="switch">
                  <input
                    type="checkbox"
                    checked={form.hangupOnWrongPerson}
                    onChange={(e) => setForm({ ...form, hangupOnWrongPerson: e.target.checked })}
                    disabled={saving}
                  />
                  <span />
                </span>
              </label>
            </div>

            <div className="input-group">
              <div className="input-label-row">
                <label htmlFor="script-greeting">1. ประโยคทักทาย & ยืนยันชื่อผู้รับสาย</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => previewVoice('greeting', form.scripts?.greeting)}
                >
                  {speakingKey === 'greeting' ? <StopIcon /> : <PlayIcon />}
                  {speakingKey === 'greeting' ? 'หยุด' : 'ฟังเสียง'}
                </button>
              </div>
              <textarea
                id="script-greeting"
                rows={2}
                value={form.scripts?.greeting || ''}
                onChange={(e) => setForm({ ...form, scripts: { ...(form.scripts || {}), greeting: e.target.value } })}
                disabled={saving}
              />
            </div>

            <div className="input-group">
              <div className="input-label-row">
                <label htmlFor="script-wrong">2. กรณีไม่ใช่เจ้าตัว (วางสายทันที)</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => previewVoice('wrong', form.scripts?.wrongPersonHangup)}
                >
                  {speakingKey === 'wrong' ? <StopIcon /> : <PlayIcon />}
                  {speakingKey === 'wrong' ? 'หยุด' : 'ฟังเสียง'}
                </button>
              </div>
              <textarea
                id="script-wrong"
                rows={2}
                value={form.scripts?.wrongPersonHangup || ''}
                onChange={(e) => setForm({ ...form, scripts: { ...(form.scripts || {}), wrongPersonHangup: e.target.value } })}
                disabled={saving}
              />
            </div>

            <div className="input-group">
              <div className="input-label-row">
                <label htmlFor="script-body">3. เนื้อหาแจ้งเตือนเมื่อยืนยันตัวตนผ่าน</label>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => previewVoice('body', form.scripts?.reminderBody)}
                >
                  {speakingKey === 'body' ? <StopIcon /> : <PlayIcon />}
                  {speakingKey === 'body' ? 'หยุด' : 'ฟังเสียง'}
                </button>
              </div>
              <textarea
                id="script-body"
                rows={3}
                value={form.scripts?.reminderBody || ''}
                onChange={(e) => setForm({ ...form, scripts: { ...(form.scripts || {}), reminderBody: e.target.value } })}
                disabled={saving}
              />
              <span className="input-hint">
                ตัวแปรที่ใช้ได้: <code>{'{name}'}</code> <code>{'{loan_type}'}</code> <code>{'{contract_no}'}</code>{' '}
                <code>{'{amount}'}</code> <code>{'{due_date}'}</code>
              </span>
            </div>

            <div className="form-actions form-actions-end divider-top">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? <Spinner /> : <CheckIcon />}
                {saving ? 'กำลังบันทึก…' : 'บันทึกกฎการโทร & สคริปต์'}
              </button>
            </div>
          </section>
        </form>
      )}
    </main>
  );
}
