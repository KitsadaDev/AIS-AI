import { Noto_Sans_Thai, Prompt } from 'next/font/google';
import './globals.css';
import Providers from './providers.jsx';

const notoSansThai = Noto_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const prompt = Prompt({
  subsets: ['thai', 'latin'],
  weight: ['500', '600', '700'],
  variable: '--font-display',
  display: 'swap',
});

export const metadata = {
  title: 'InnoHome × AIS AI Voice Bot — ระบบโทรออกแจ้งเตือนก่อนครบกำหนดชำระ',
  description: 'ระบบ AI Voice Bot โทรออกแจ้งเตือนลูกค้าสินเชื่อขายฝากและจำนองอสังหาริมทรัพย์ บริษัท อินโนเวสเตอร์ จำกัด (InnoHome)',
};

export default function RootLayout({ children }) {
  return (
    <html lang="th" className={`${notoSansThai.variable} ${prompt.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
