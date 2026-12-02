import Link from "next/link";

// The approved artwork remains the single, static landing-page image.
// This one overlay is registered to the original rear lamp on motorcycle #46.
const brakeLights = [{ id: "yellow", x: 61.36, y: 69.4 }];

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
          {brakeLights.map((light) => (
            <span
              key={light.id}
              className={`mr-brake-light mr-brake-light--${light.id}`}
              style={{ left: `${light.x}%`, top: `${light.y}%` }}
            />
          ))}
        </div>
        <Link className="mr-exact-hotspot mr-exact-top-register" href="/register" aria-label="Daftar" />
        <Link className="mr-exact-hotspot mr-exact-top-login" href="/roles" aria-label="Login" />
        <Link className="mr-exact-hotspot mr-exact-main-register" href="/register" aria-label="Daftar sekarang" />
        <Link className="mr-exact-hotspot mr-exact-enter-arena" href="/roles" aria-label="Masuk ke arena" />
      </div>
    </main>
  );
}
