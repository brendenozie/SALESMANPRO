// app/layout.tsx
import "leaflet/dist/leaflet.css";
import "react-time-picker/dist/TimePicker.css";
import "react-clock/dist/Clock.css";
import "slick-carousel/slick/slick.css";
import "slick-carousel/slick/slick-theme.css";
import "./globals.css";
import "./globals-perf.css";

import { Suspense } from "react";
import Providers from "./providers";
import siteMetadata from "@/data/siteMetadata";
import { Metadata, Viewport } from "next";
import { getAuthSession } from "@/lib/auth";
import TokenSignIn from "@/components/TokenSignIn";
import ThemeProvider from "./theme-provider";
import ClientSecurityGuard from "@/components/security/ClientSecurityGuard";
import NavigationProgressBar from "@/components/site/NavigationProgressBar";
import { headers } from "next/headers";
import { classifyHost } from "@/lib/auth/domain";
import { enforcePageRouteAccess } from "@/lib/route-access/enforcement";
import GhubaMarketplaceInstallBanner from "@/components/ghuba/GhubaMarketplaceInstallBanner";
import ServiceWorkerRegistrar from "@/components/offline/ServiceWorkerRegistrar";
import GlobalOfflineBanner from "@/components/offline/GlobalOfflineBanner";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL(siteMetadata.siteUrl),
  title: {
    default: siteMetadata.title,
    template: `%s`,
  },
  description: siteMetadata.description,
  icons: {
    icon: [
      { url: `${process.env.BASE_PATH || ""}/favicons/favicon-32x32.png`, sizes: "32x32", type: "image/png" },
      { url: `${process.env.BASE_PATH || ""}/favicons/favicon-16x16.png`, sizes: "16x16", type: "image/png" },
      { url: `${process.env.BASE_PATH || ""}/favicons/favicon.ico` },
    ],
    apple: [
      { url: `${process.env.BASE_PATH || ""}/favicons/apple-touch-icon.png`, sizes: "76x76", type: "image/png" },
    ],
    other: [
      {
        rel: "mask-icon",
        url: `${process.env.BASE_PATH || ""}/favicons/safari-pinned-tab.svg`,
        color: "#5bbad5",
      },
    ],
  },
    openGraph: {
    title: siteMetadata.title,
    description: siteMetadata.description,
    url: siteMetadata.siteUrl,
    siteName: "SalesmanPro",
    images: [
      {
        url: siteMetadata.socialBanner,
        width: 1200,
        height: 630,
        alt: siteMetadata.title,
      },
    ],
    locale: "en_US",
    type: "website",
  },
  alternates: {
    types: {
      "application/rss+xml": `${siteMetadata.siteUrl}/feed.xml`,
    },
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  twitter: {
    title: siteMetadata.title,
    description: siteMetadata.description,
    card: "summary_large_image",
    images: [siteMetadata.socialBanner],
  },
};

const rootPlatformJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "SalesmanPro",
    url: siteMetadata.siteUrl,
    logo: `${siteMetadata.siteUrl}/static/images/logo.png`,
    description: siteMetadata.description,
    sameAs: [
      siteMetadata.facebook,
      siteMetadata.youtube,
      siteMetadata.linkedin,
      siteMetadata.x,
    ].filter(Boolean),
  },
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "SalesmanPro",
    url: siteMetadata.siteUrl,
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${siteMetadata.siteUrl}/help-center?query={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  },
];

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const basePath = process.env.BASE_PATH || "";

  const session = await getAuthSession();

  const headersList = await headers();
  const host = headersList.get("host") || "";
  const routePathname = headersList.get("x-route-pathname") || "/";
  const hasDedicatedLayout = [
    "/admin",
    "/agents",
    "/site",
    "/super-admin",
    "/dashboards",
    "/stores",
    "/clients",
    "/doctor",
    "/patient",
    "/pos",
    "/school",
  ].some((p) => routePathname === p || routePathname.startsWith(`${p}/`));

  if (!hasDedicatedLayout) {
    const sUser = session?.user as any;
    await enforcePageRouteAccess({
      pathname: routePathname,
      host,
      user: sUser?.id
        ? {
            id: sUser.id,
            email: sUser.email,
            role: sUser.role,
            companyId: sUser.companyId,
            emailVerified: sUser.emailVerified,
            isActive: sUser.isActive,
            hasTenantAccess: sUser.hasTenantAccess,
          }
        : null,
      authoritativeCompanyId: sUser?.companyId || null,
    });
  }

  const classified = classifyHost(host);
  const isHubDomain =
    classified.kind === "hub" ||
    host === "salesmanpro.store" ||
    host === "www.salesmanpro.store" ||
    host === "salesmanpro.site" ||
    host === "www.salesmanpro.site" ||
    host.includes("localhost") ||
    host.includes("127.0.0.1");

  const isGhubaDomain =
    classified.kind === "ghuba" ||
    host.toLowerCase().includes("ghuba.shop") ||
    host.toLowerCase().includes("ghuba");

  return (
    <html
      lang={siteMetadata.language}
      suppressHydrationWarning
    >
      <head>
        {/* Migrate legacy `themeMode` preference to next-themes' `theme` key
            before next-themes' own pre-paint script runs, so returning users
            who chose dark mode don't see a light flash. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var l=localStorage,t=l.getItem("theme"),m=l.getItem("themeMode");if(!t&&m){t=m==="Dark"?"dark":"light";l.setItem("theme",t)}if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark"}}catch(e){}`,
          }}
        />
        <meta name="msapplication-TileColor" content="#000000" /> 
        {isGhubaDomain ? (
          <>
            <link rel="manifest" href={`${basePath}/favicons/site.webmanifest`} />
            <meta name="mobile-web-app-capable" content="yes" />
            <meta name="apple-mobile-web-app-capable" content="yes" />
            <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
            <meta name="apple-mobile-web-app-title" content="Ghuba" />
          </>
        ) : (
          <>
            {/* Non-Ghuba domains (salesmanpro.store): Installs are strictly handled via APK / Desktop files */}
            <meta name="apple-mobile-web-app-title" content="SalesmanPro" />
          </>
        )} 

        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content="#fff"
        />

        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content="#000"
        />

        <link
          rel="alternate"
          type="application/rss+xml"
          href={`${basePath}/feed.xml`}
        />
        {isHubDomain && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(rootPlatformJsonLd) }}
          />
        )}
      </head>

      <body>
        <ServiceWorkerRegistrar />
        <ThemeProvider>
          <ClientSecurityGuard />
          <Providers session={session}>
            <Suspense fallback={null}>
              <NavigationProgressBar />
            </Suspense>
            <Suspense fallback={null}>
              <TokenSignIn />
            </Suspense>
            {isGhubaDomain && <GhubaMarketplaceInstallBanner />}
            <GlobalOfflineBanner />
            <main>{children}</main>
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  );
}