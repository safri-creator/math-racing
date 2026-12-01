import Link from "next/link";

export default function LandingPage() {
  return (
    <main className="mr-exact-home" aria-label="MATH RACING">
      <div className="mr-exact-artwork">
        <img
          className="mr-exact-reference"
          src="/math-racing-reference.webp"
          alt="MATH RACING — Race Your Brain, Be The Champion"
          fetchPriority="high"
        />
        <Link className="mr-exact-hotspot mr-exact-top-register" href="/register" aria-label="Daftar" />
        <Link className="mr-exact-hotspot mr-exact-top-login" href="/roles" aria-label="Login" />
        <Link className="mr-exact-hotspot mr-exact-main-register" href="/register" aria-label="Daftar sekarang" />
        <Link className="mr-exact-hotspot mr-exact-enter-arena" href="/roles" aria-label="Masuk ke arena" />
      </div>
    </main>
  );
}
