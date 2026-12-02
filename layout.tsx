import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RuTracker Explorer Pro',
  description: 'Расширенный поиск раздач с проверкой доступности, списком файлов и стажем автора',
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
