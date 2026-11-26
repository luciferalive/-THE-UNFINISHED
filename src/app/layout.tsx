import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { ToastProvider } from '@/components/Toast';
import { Nav } from '@/components/Nav';
import { Footer } from '@/components/Footer';
import { ConfigNotice } from '@/components/ConfigNotice';

const display = Space_Grotesk({ subsets: ['latin'], variable: '--font-display', display: 'swap' });
const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'THE UNFINISHED: someone started it, someone else can finish it', template: '%s · The Unfinished' },
  description: 'Discover abandoned projects, find collaborators, and give forgotten ideas a second chance.',
  openGraph: { title: 'THE UNFINISHED', description: 'Someone started it. Someone else can finish it.', type: 'website' },
};
export const viewport: Viewport = { themeColor: '#09090B', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="grain min-h-screen">
        <AuthProvider><ToastProvider>
          <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:bg-paper focus:px-4 focus:py-2 focus:text-ink">Skip to content</a>
          <Nav /><ConfigNotice /><main id="main">{children}</main><Footer />
        </ToastProvider></AuthProvider>
      </body>
    </html>
  );
}
