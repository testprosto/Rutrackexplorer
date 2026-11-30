import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RuTracker Explorer Pro',
  description: 'Поиск торрент-раздач с отказоустойчивым опросом зеркал TorAPI',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
