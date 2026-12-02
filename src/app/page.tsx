import Link from "next/link";

// Keep the supplied landing artwork completely static.
// The only animated overlay is the rear brake lamp on yellow motorcycle #46.
export default function LandingPage() {
  return (
    <main className="mr-exact-home" aria-label="MATH RACING">
      <div className="mr-exact-artwork">
        <img
          className="mr-exact-reference"
          src="/math-racing-reference.png"
          alt="MATH RACING — Race Your Brain, Be The Champion"
          fetchPriority="high"
        />
        <div className="mr-exact-motion" aria-hidden="true">
          <span className="mr-brake-light mr-brake-light--yellow" />
        </div>
        <Link className="mr-exact-hotspot mr-exact-top-register" href="/register" aria-label="Daftar" />
        <Link className="mr-exact-hotspot mr-exact-top-login" href="/roles" aria-label="Login" />
        <Link className="mr-exact-hotspot mr-exact-main-register" href="/register" aria-label="Daftar sekarang" />
        <Link className="mr-exact-hotspot mr-exact-enter-arena" href="/roles" aria-label="Masuk ke arena" />
      </div>
    </main>
  );
}
