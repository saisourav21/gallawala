import './globals.css';
import type { Metadata } from 'next';
import { SessionProvider } from '@/components/session-provider';
export const metadata: Metadata = { title: 'Gallawala — your shop, in rhythm', description: 'Voice-first billing and inventory for independent shops.' };
export default function RootLayout({ children }: { children: React.ReactNode }) { return <html lang="en"><body><SessionProvider>{children}</SessionProvider></body></html>; }
