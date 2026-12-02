import Link from "next/link";

// The approved artwork already contains all five motorcycles.
// Only the rear brake lamp of yellow motorcycle #46 receives a light overlay.
const brakeLights = [{ id: "yellow", x: 60.75, y: 68.75 }];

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
