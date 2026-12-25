import type { Metadata, Viewport } from "next";
import { Baloo_2, Geist, Geist_Mono } from "next/font/google";
import { FreshOnBack } from "@/components/FreshOnBack";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Headings and the logo. By Ek Type, Mumbai.
const baloo = Baloo_2({
  variable: "--font-baloo",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://twiggy-genie-flax.vercel.app"),
  title: "Twiggy Genie",
  description: "Order food by chatting, here or from any AI assistant over MCP. Your diet, allergies and budget are enforced, and nothing is ordered until you say yes.",
};

export const viewport: Viewport = { themeColor: "#FFC23D" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${baloo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <FreshOnBack />
        {children}
      </body>
    </html>
  );
}
