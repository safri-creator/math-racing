import Link from "next/link";

const brakeLights = [
  { id: "red", x: 93.6, y: 45.0 },
  { id: "blue", x: 87.3, y: 54.2 },
  { id: "green", x: 79.0, y: 65.8 },
  { id: "yellow", x: 67.8, y: 75.2 },
  { id: "purple", x: 53.0, y: 86.3 },
];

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
