import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MachinePulse AI | Predictive Maintenance & OEE Command Center",
  description:
    "Industrial Predictive Maintenance, Real-Time OEE Telemetry & Maintenance Triage Command Center for Indian MSME Manufacturing.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full bg-slate-50 font-sans text-slate-900 selection:bg-cyan-100 selection:text-cyan-900">
        {children}
      </body>
    </html>
  );
}
