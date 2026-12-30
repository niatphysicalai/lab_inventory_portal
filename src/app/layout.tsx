import type { Metadata } from 'next';
import { DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans', display: 'swap' });
const mono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: { default: 'NxtWave Lab Portal', template: '%s · NxtWave Lab Portal' },
  description: 'NxtWave Robotics Lab Inventory and Operations Portal',
  robots: { index: false, follow: false },
  icons: {
    icon: [{ url: '/favicon.png?v=2', type: 'image/png', sizes: '64x64' }],
    shortcut: '/favicon.png?v=2',
    apple: '/apple-icon.png',
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${dmSans.variable} ${mono.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
