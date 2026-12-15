import { Link } from 'react-router-dom';
import { ArrowDown, Clock3, CookingPot, MessageCircle, Truck } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';

const menuHighlights = [
  {
    icon: CookingPot,
    title: 'Disiapkan saat dipesan',
    description: 'Ayam digoreng renyah dan sambal diulek dadakan.',
  },
  {
    icon: Truck,
    title: 'Antar atau ambil',
    description: 'Pilih cara menerima pesanan sesuai kebutuhanmu.',
  },
  {
    icon: MessageCircle,
    title: 'Konfirmasi praktis',
    description: 'Lanjutkan konfirmasi pesanan melalui WhatsApp.',
  },
];

export default function MenuCatalogHero() {
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-red-800 via-red-600 to-orange-500 text-white">
        <div className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-amber-300/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 left-1/4 h-96 w-96 rounded-full bg-red-950/30 blur-3xl" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-2 lg:px-8 lg:py-20">
          <RevealOnScroll className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-extrabold uppercase tracking-widest text-amber-200 backdrop-blur-sm">
              <Clock3 className="h-4 w-4" />
              Dibuka setiap hari · 09.00–21.00 WITA
            </span>
            <h1 className="max-w-2xl text-4xl font-black leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Temukan menu{' '}
              <span className="block text-amber-300">favoritmu di PESONA.</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-red-50 sm:text-base">
              Pilih sajian ayam crispy dan sambal ulek segar, lalu nikmati di tempat, ambil di warung, atau pesan untuk diantar.
            </p>
            <div className="flex flex-col gap-3 pt-1 sm:flex-row">
              <a
                href="#menu-katalog"
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-amber-300 px-6 py-3.5 text-sm font-black text-red-950 shadow-lg shadow-red-950/20 transition hover:bg-amber-200"
              >
                Jelajahi katalog
                <ArrowDown className="h-4 w-4" />
              </a>
              <Link
                to="/about"
                className="inline-flex items-center justify-center rounded-2xl border border-white/30 bg-white/10 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/20"
              >
                Kenali PESONA
              </Link>
            </div>
          </RevealOnScroll>

          <RevealOnScroll delay={120} className="relative mx-auto w-full max-w-xl">
            <div className="absolute -inset-3 rotate-3 rounded-[2rem] bg-amber-300/20 blur-sm" />
            <div className="relative overflow-hidden rounded-[2rem] border border-white/20 bg-white/10 p-2.5 shadow-2xl backdrop-blur-sm">
              <div className="relative aspect-[4/3] overflow-hidden rounded-[1.5rem]">
                <img
                  src="/paket-lengkap.png"
                  alt="Paket nasi ayam dan es teh Ayam Geprek Pesona"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/10" />
                <span className="absolute left-4 top-4 rounded-full bg-white/95 px-3 py-1.5 text-[10px] font-black uppercase tracking-wide text-red-600 shadow-md">
                  Ayam Geprek Pesona
                </span>
                <div className="absolute bottom-4 left-4 right-4 text-white sm:bottom-6 sm:left-6">
                  <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Racikan khas</p>
                  <p className="mt-1 text-xl font-black sm:text-2xl">Ayam crispy & sambal ulek segar</p>
                </div>
              </div>
            </div>
          </RevealOnScroll>
        </div>
      </section>

      <section
        aria-label="Informasi layanan pemesanan"
        className="relative z-10 mx-auto -mt-5 grid max-w-7xl gap-3 px-4 sm:grid-cols-3 sm:px-6 lg:px-8"
      >
        {menuHighlights.map(({ icon: Icon, title, description }, index) => (
          <RevealOnScroll key={title} delay={index * 100}>
            <article className="flex h-full items-start gap-3 rounded-2xl border border-orange-100 bg-white p-4 shadow-xl shadow-orange-950/10 sm:p-5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold text-gray-900">{title}</h2>
                <p className="mt-1 text-xs leading-relaxed text-gray-500">{description}</p>
              </div>
            </article>
          </RevealOnScroll>
        ))}
      </section>
    </>
  );
}
