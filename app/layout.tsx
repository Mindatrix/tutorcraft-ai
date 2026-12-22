import type { Metadata, Viewport } from "next";
import { SLOGAN } from "../src/config/brand";
import { Geist, Geist_Mono, Be_Vietnam_Pro, Baloo_2, Bricolage_Grotesque, Plus_Jakarta_Sans, Noto_Sans } from "next/font/google";
import ServiceWorker from "../src/components/ServiceWorker";
import ResultOutbox from "../src/components/ResultOutbox";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin", "vietnamese"],
});

const body = Be_Vietnam_Pro({
  variable: "--font-body",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
});

const display = Baloo_2({
  variable: "--font-display",
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700", "800"],
});

// Hướng 1 (22/12/2026, DESIGN.md): the new fonts, used only on pages with data-tc-h1 (app/globals.css
// points --font-body / --font-display at them there). Not preloaded: the pages not converted yet do not
// download them. latin-ext in Noto Sans carries the IPA letters.
const h1Display = Bricolage_Grotesque({
  variable: "--font-h1-display",
  subsets: ["latin", "vietnamese"],
  weight: ["600", "700"],
  display: "swap",
  preload: false,
});

const h1Body = Plus_Jakarta_Sans({
  variable: "--font-h1-body",
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  preload: false,
});

const h1Code = Noto_Sans({
  variable: "--font-h1-code",
  subsets: ["latin", "latin-ext", "vietnamese"],
  weight: ["400", "600"],
  display: "swap",
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TutorCraft AI",
  description: `${SLOGAN} Gamified English battles for tutors and students.`,
  openGraph: { title: "TutorCraft AI", description: SLOGAN, locale: "vi_VN", type: "website" },
  appleWebApp: { capable: true, title: "TutorCraft", statusBarStyle: "black-translucent" },
  icons: { icon: "/icon.svg", apple: "/icon.svg" },
};

export const viewport: Viewport = {
  themeColor: "#0B131A",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="vi"
      className={`${geistSans.variable} ${geistMono.variable} ${body.variable} ${display.variable} ${h1Display.variable} ${h1Body.variable} ${h1Code.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: '(function(){try{var t=localStorage.getItem("tc-theme");if(t!=="light"&&t!=="dark")t=window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";document.documentElement.setAttribute("data-theme",t)}catch(e){}})()' }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        <ServiceWorker />
        <ResultOutbox />
      </body>
    </html>
  );
}
