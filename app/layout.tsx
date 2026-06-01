/**
 * [LAYER: INFRASTRUCTURE]
 *
 * Root layout. Owns global <head> via the Next.js Metadata API (NOT a manual
 * <head> tag — Next needs to own that for OG/Twitter/canonical/robots to
 * resolve correctly). Per-page metadata lives next to each route.
 */

import React from 'react';
import type { Metadata, Viewport } from 'next';
import './globals.css';
import '../components/Footer.css';

const SITE_URL =
  (process.env.NEXT_PUBLIC_SITE_URL || 'https://galx.ai').replace(/\/+$/, '');

const SITE_NAME = 'galx.ai';
const SITE_DESCRIPTION =
  'galx.ai is an AI avatar creation studio and social showroom. Design unique characters, follow community drops, and remix visual styles instantly — powered by OpenRouter.';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: `${SITE_NAME} — Avatar Forge Studio`,
    template: `%s · ${SITE_NAME}`,
  },
  applicationName: SITE_NAME,
  description: SITE_DESCRIPTION,
  keywords: [
    'AI avatar generator',
    'AI avatar creator',
    'AI art',
    'avatar forge',
    'text to image',
    'OpenRouter',
    'social showroom',
    'character design',
    'galx.ai',
  ],
  authors: [{ name: SITE_NAME, url: SITE_URL }],
  creator: SITE_NAME,
  publisher: SITE_NAME,
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  alternates: {
    canonical: '/',
    languages: {
      en: '/',
    },
  },
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: SITE_NAME,
    title: `${SITE_NAME} — Avatar Forge Studio`,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: 'summary_large_image',
    title: `${SITE_NAME} — Avatar Forge Studio`,
    description: SITE_DESCRIPTION,
    creator: '@galxai',
    site: '@galxai',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  icons: {
    icon: [
      { url: '/favicon.png', type: 'image/png' },
    ],
    apple: '/favicon.png',
  },
  manifest: '/manifest.webmanifest',
  category: 'technology',
  other: {
    'theme-color': '#0f172a',
    'apple-mobile-web-app-capable': 'yes',
    'apple-mobile-web-app-status-bar-style': 'black-translucent',
    'apple-mobile-web-app-title': SITE_NAME,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  themeColor: '#0f172a',
  colorScheme: 'dark',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" dir="ltr">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Orbitron:wght@500;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
