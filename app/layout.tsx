import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Family Finance Manager', description: 'Family savings and investment dashboard' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en-GB"><body>{children}</body></html>; }
