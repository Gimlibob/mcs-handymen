import { Inter, Poppins } from "next/font/google";
import Script from "next/script";
import "./globals.css";
import { SITE_URL } from "@/lib/site-config";
import { buildLocalBusinessJsonLd } from "@/lib/service-areas";
import LocalBusinessJsonLd from "@/components/LocalBusinessJsonLd";
import BackToTop from "@/components/BackToTop";
import PageViewEvents from "@/components/PageViewEvents";
import { Analytics } from "@vercel/analytics/next";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const GTM_ID = "GTM-TGDF3GG9";

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: "MCS Handymen | Small Repairs & Property Maintenance in Manvel, Iowa Colony, Rosharon, Alvin, Fresno, Pearland & Friendswood, TX",
  description:
    "Small repairs and property maintenance for homes, rentals, and small businesses in Manvel, Iowa Colony, Rosharon, Alvin, Fresno, Pearland & Friendswood, TX. Send project photos for a quote.",
  keywords: [
    "handyman Manvel TX",
    "handyman Iowa Colony TX",
    "handyman Rosharon TX",
    "handyman Alvin TX",
    "handyman Fresno TX",
    "handyman Pearland TX",
    "handyman Friendswood TX",
    "MCS Handymen",
    "property maintenance",
    "small repairs",
  ],
  openGraph: {
    title: "MCS Handymen | Small Repairs & Property Maintenance",
    description:
      "Small repairs and property maintenance for homes, rentals & small businesses. Serving Manvel, Iowa Colony, Rosharon, Alvin, Fresno, Pearland & Friendswood, TX.",
    url: SITE_URL,
    siteName: "MCS Handymen",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "MCS Handymen | Small Repairs & Property Maintenance",
    description:
      "Small repairs and property maintenance for homes, rentals & small businesses. Serving Manvel, Iowa Colony, Rosharon, Alvin, Fresno, Pearland & Friendswood, TX.",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0a0a0a",
};

export default function RootLayout({ children }) {
  const localBusinessJsonLd = buildLocalBusinessJsonLd();

  return (
    <html lang="en-US" className={`${inter.variable} ${poppins.variable} h-full`}>
      <body className="min-h-full flex flex-col bg-background text-foreground antialiased">
        <noscript>
          <iframe
            src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`}
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
          />
        </noscript>
        <Script id="google-tag-manager" strategy="afterInteractive">
          {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':
new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],
j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src=
'https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer','${GTM_ID}');`}
        </Script>
        <PageViewEvents />
        <LocalBusinessJsonLd data={localBusinessJsonLd} />
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-lg focus:bg-gold focus:px-4 focus:py-2 focus:text-black focus:font-semibold"
        >
          Skip to main content
        </a>
        {children}
        <BackToTop />
        <Analytics />
      </body>
    </html>
  );
}
