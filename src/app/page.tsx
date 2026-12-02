import Link from "next/link";

const racers = [
  { id: "red", label: "Pembalap merah", x: 84.5, y: 45.8, size: 4.6 },
  { id: "blue", label: "Pembalap biru", x: 77.1, y: 56.2, size: 4.4 },
  { id: "green", label: "Pembalap hijau", x: 70.5, y: 68.2, size: 4.3 },
  { id: "yellow", label: "Pembalap kuning", x: 60.3, y: 80.0, size: 4.8 },
  { id: "purple", label: "Pembalap ungu", x: 47.0, y: 91.0, size: 5.0 },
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
          {racers.map((racer) => (
            <span key={`cleanup-${racer.id}`} className={`mr-motion-cleanup mr-motion-cleanup--${racer.id}`} />
          ))}
          {racers.map((racer) => (
            <span key={racer.id} className={`mr-motion-rider mr-motion-rider--${racer.id}`}>
              <i />
            </span>
          ))}
          {racers.map((racer) => (
            <span
              key={`wheel-${racer.id}`}
              className={`mr-motion-wheel mr-motion-wheel--${racer.id}`}
              style={{
                left: `${racer.x}%`,
                top: `${racer.y}%`,
                width: `${racer.size}%`,
              }}
            />
          ))}
          <span className="mr-motion-streak mr-motion-streak--one" />
          <span className="mr-motion-streak mr-motion-streak--two" />
          <span className="mr-motion-streak mr-motion-streak--three" />
          <span className="mr-motion-streak mr-motion-streak--four" />
          <span className="mr-motion-streak mr-motion-streak--five" />
        </div>
        <Link className="mr-exact-hotspot mr-exact-top-register" href="/register" aria-label="Daftar" />
        <Link className="mr-exact-hotspot mr-exact-top-login" href="/roles" aria-label="Login" />
        <Link className="mr-exact-hotspot mr-exact-main-register" href="/register" aria-label="Daftar sekarang" />
        <Link className="mr-exact-hotspot mr-exact-enter-arena" href="/roles" aria-label="Masuk ke arena" />
      </div>
    </main>
  );
}
