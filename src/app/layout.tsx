import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { SiteHeader } from '@/components/ui/SiteHeader'
import { SiteFooter } from '@/components/ui/SiteFooter'
import { THEME_BOOTSTRAP_SCRIPT } from '@/components/ui/ThemeProvider'
import { OrganizationJsonLd, WebSiteJsonLd } from '@/components/JsonLd'
import { Providers } from '@/components/Providers'
import { Analytics } from '@vercel/analytics/react'
import { GoogleAnalytics } from '@/components/GoogleAnalytics'
import { COUNTRY_COUNT, INDICATOR_COUNT } from '@/lib/siteFacts'

const geistSans = localFont({
  src: './fonts/GeistVF.woff',
  variable: '--font-geist-sans',
  weight: '100 900',
})

const geistMono = localFont({
  src: './fonts/GeistMonoVF.woff',
  variable: '--font-geist-mono',
  weight: '100 900',
})

// UI Sprint typography (per UI_Sprint_Plan_v1.md):
//  - Newsreader    — editorial / serif headlines + article body
//  - Inter         — UI sans-serif (fallback for body)
//  - IBM Plex Mono — tabular numeric figures
// Self-hosted (files from the @fontsource packages, OFL texts next to them) so
// that a build never depends on fonts.googleapis.com. The latin-ext files load
// only when a page has such a letter (ğ, ł, ş); globals.css joins the two parts
// into --font-inter and --font-newsreader.
const newsreader = localFont({
  src: './fonts/newsreader-latin-wght-normal.woff2',
  weight: '400 700',
  display: 'swap',
  variable: '--font-newsreader-latin',
  adjustFontFallback: 'Times New Roman',
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' }],
})

const newsreaderExt = localFont({
  src: './fonts/newsreader-latin-ext-wght-normal.woff2',
  weight: '400 700',
  display: 'swap',
  variable: '--font-newsreader-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF' }],
})

const inter = localFont({
  src: './fonts/inter-latin-wght-normal.woff2',
  weight: '400 700',
  display: 'swap',
  variable: '--font-inter-latin',
  adjustFontFallback: 'Arial',
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' }],
})

const interExt = localFont({
  src: './fonts/inter-latin-ext-wght-normal.woff2',
  weight: '400 700',
  display: 'swap',
  variable: '--font-inter-ext',
  preload: false,
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF' }],
})

const plexMono = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-latin-400-normal.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-mono-latin-500-normal.woff2', weight: '500', style: 'normal' },
    { path: './fonts/ibm-plex-mono-latin-600-normal.woff2', weight: '600', style: 'normal' },
  ],
  display: 'swap',
  variable: '--font-plex-mono',
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD' }],
})

export const metadata: Metadata = {
  metadataBase: new URL('https://thehumanindex.org'),
  title: {
    default: 'The Human Index — Civilizational Stress Tracker',
    template: '%s | The Human Index',
  },
  description:
    `A live civilizational stress composite across ${COUNTRY_COUNT} countries and ${INDICATOR_COUNT} indicators, grouped into five meta-indexes: economic, social, mental, technological, environmental. Every number traceable to its source.`,
  keywords: [
    'civilizational stress index',
    'composite stress score',
    'country stress ranking',
    'economic stress index',
    'mental health by country',
    'environmental stress',
    'social cohesion measure',
    'loneliness by country',
    'housing affordability index',
  ],
  authors: [{ name: 'The Human Index' }],
  creator: 'The Human Index',
  publisher: 'The Human Index',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48' },
      { url: '/logo-icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'The Human Index — Civilizational Stress Tracker',
    description: `Five-dimension civilizational stress composite — economic, social, mental, technological, environmental — across ${COUNTRY_COUNT} countries. Live, sourced, traceable.`,
    type: 'website',
    siteName: 'The Human Index',
    locale: 'en_US',
    url: 'https://thehumanindex.org',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'The Human Index — Civilizational Stress Tracker',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'The Human Index — Civilizational Stress Tracker',
    description: `A live civilizational stress composite across ${COUNTRY_COUNT} countries and 5 meta-indexes — economic, social, mental, technological, environmental.`,
    images: ['/og-image.png'],
  },
  alternates: {
    canonical: 'https://thehumanindex.org',
    // English-only. Per-locale hreflang URLs removed in Faz 13 wind-down —
    // they pointed at /tr, /de etc. routes that 404. Single canonical
    // URL = clean signal to Google. Re-add hreflang map only when
    // [locale] route group exists.
    types: {
      'application/rss+xml': 'https://thehumanindex.org/feed.xml',
    },
  },
  verification: {
    google: 'iLceQwDotiKddHWJtUP3iatXZEtY9e0l789bQonpBWw',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-video-preview': -1,
      'max-image-preview': 'large',
      'max-snippet': -1,
    },
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <head>
        {/* Preconnect to perf-critical third-party origins */}
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="" />
        <link rel="dns-prefetch" href="https://cdn.jsdelivr.net" />
        {/* Pre-hydration theme bootstrap — prevents flash of incorrect theme */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${newsreader.variable} ${newsreaderExt.variable} ${inter.variable} ${interExt.variable} ${plexMono.variable} antialiased`}>
        <Providers>
          <OrganizationJsonLd />
          <WebSiteJsonLd />
          <SiteHeader />
          <main className="min-h-[calc(100vh-3.5rem)]">{children}</main>
          <SiteFooter />
        </Providers>
        <Analytics />
        <GoogleAnalytics />
      </body>
    </html>
  )
}
