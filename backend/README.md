# InnoHome × AIS AI Voice Bot — Backend (Node.js + Express)

API กลางระหว่าง **AIS AI Voice Bot**, **ฐานข้อมูล Supabase (Thailand)** และ **Webhook ระบบของบริษัท InnoHome**

## เริ่มใช้งาน

```bash
npm install
cp .env.example .env
npm run dev       # http://localhost:4000
npm test          # รันชุดทดสอบ
```

## API หลัก

### สำหรับ AIS AI Voice Bot (`x-api-key: <VOICEBOT_API_KEY>`)
- `GET /api/campaigns/eligible` — ดึงรายชื่อผู้กู้ที่ยังไม่ชำระและครบกำหนดในอีก 3 วัน (หรือกลุ่มทดลอง Pilot 5–10 ราย)
- `POST /api/calls/outbound` — สร้างประวัติการโทรออก (รองรับโทรซ้ำอัตโนมัติสูงสุด 1 ครั้งเมื่อไม่รับสาย)
- `PATCH /api/calls/:id/verification` — บันทึกผลยืนยันตัวตนผู้รับสาย (หากไม่ใช่เจ้าตัว บอทวางสายทันทีตาม PDPA)
- `PATCH /api/calls/:id/result` — บันทึกถอดเสียงภาษาไทย สรุปผล ไฟล์เสียง และส่งผลเข้า Webhook ของบริษัท InnoHome ทันที

### สำหรับหน้าเว็บ Console (`Authorization: Bearer <Supabase access token>`)
- `GET /api/calls`, `GET /api/borrowers`, `POST /api/borrowers`
- `POST /api/calls/:id/push-webhook` — กดส่งผลเข้า Webhook บริษัทใหม่กรณีส่งไม่สำเร็จ
- `GET /api/settings/campaign`, `PUT /api/settings/campaign` — กฎการโทรเตือน 3 วัน, โทรซ้ำ 1 ครั้ง, Caller ID, สคริปต์ยืนยันชื่อ
- `GET /api/settings/webhook`, `PUT /api/settings/webhook`, `POST /api/settings/webhook/test` — ตั้งค่าและทดสอบ Webhook
- `GET /api/settings/pdpa`, `PUT /api/settings/pdpa`, `POST /api/pdpa/purge` — ระยะเวลาเก็บ/ลบไฟล์เสียงและข้อความตาม PDPA
