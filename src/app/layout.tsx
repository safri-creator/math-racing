import type { Metadata } from "next";
import "./globals.css";
import "./rider-motion.css";
import "./rider-boost-fix.css";
export const metadata: Metadata = {
  title: "MATH RACING — Race Your Brain. Be The Champion",
  description: "Platform kompetisi matematika interaktif berbasis game balap motor 3D.",
};
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="id"><body>{children}</body></html>;
}
