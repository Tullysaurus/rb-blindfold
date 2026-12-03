import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { App } from "@/components/Shell";
import "./globals.css";

const sans = Inter({ variable: "--font-sans", subsets: ["latin"] });
const mono = JetBrains_Mono({ variable: "--font-mono", subsets: ["latin"], weight: ["400", "600", "700"] });
const display = Space_Grotesk({ variable: "--font-display", subsets: ["latin"], weight: ["600", "700"] });

export const metadata: Metadata = {
  title: "blindfold · BLD practice",
  description: "Blindfolded Rubik's cube practice: scrambles, memo training, step-by-step solutions and a timer.",
};
export const viewport: Viewport = { themeColor: "#0E1014", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${display.variable}`}>
      <body>
        <App>{children}</App>
      </body>
    </html>
  );
}
