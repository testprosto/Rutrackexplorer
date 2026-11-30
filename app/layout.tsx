import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'RuTracker Explorer PRO', description: 'Универсальный поисковик раздач с расширенными фильтрами.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="ru"><body>{children}</body></html>; }
