import { Link } from 'react-router-dom';
import { ArrowRight, Clock3, MapPin, MessageCircle, ShoppingBag, Utensils } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';

const orderSteps = [
  {
    number: '01',
    icon: Utensils,
    title: 'Pilih menu favorit',
    description: 'Jelajahi katalog dan pilih sajian yang ingin kamu nikmati.',
  },
  {
    number: '02',
    icon: ShoppingBag,
    title: 'Atur pesanan',
    description: 'Tentukan jumlah, waktu, serta pilihan antar atau ambil di warung.',
  },
  {
    number: '03',
    icon: MessageCircle,
    title: 'Konfirmasi via WhatsApp',
    description: 'Selesaikan checkout, lalu lanjutkan konfirmasi pesanan melalui WhatsApp.',
  },
];

export default function HomeExperience() {
  return (
    <>
      <section className="bg-gradient-to-br from-orange-50 via-white to-red-50/70 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-10 lg:gap-16 items-center">
          <RevealOnScroll>
            <div className="relative min-h-72 sm:min-h-96 rounded-3xl overflow-hidden shadow-xl">
              <img
                src="/img-toko.png"
                alt="Warung Ayam Geprek Pesona di Punggolaka"
                className="absolute inset-0 w-full h-full object-cover"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 backdrop-blur-md px-3 py-1 text-xs font-bold">
                  <MapPin className="w-3.5 h-3.5" />
                  PESONA Punggolaka
                </span>
                <p className="mt-3 text-xl sm:text-2xl font-black">Mampir untuk menikmati sajian hangat.</p>
              </div>
            </div>
          </RevealOnScroll>

          <RevealOnScroll className="space-y-5" delay={100}>
            <span className="inline-flex items-center rounded-full bg-red-50 px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-red-600">
              Lebih dekat dengan PESONA
            </span>
            <h2 className="text-3xl sm:text-4xl font-black leading-tight text-gray-900">
              Rasa khas yang disiapkan sepenuh hati.
            </h2>
            <p className="text-sm leading-relaxed text-gray-600">
              Ayam digoreng hingga renyah dan sambal diulek dadakan sesuai pesanan. Nikmati langsung di warung atau pesan lebih dulu agar tidak perlu antre.
            </p>

            <div className="grid sm:grid-cols-2 gap-3 pt-1">
              <div className="flex items-start gap-3 rounded-2xl border border-orange-200/80 bg-white/90 p-4 shadow-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50">
                  <Clock3 className="w-5 h-5 text-red-600" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-gray-900">Buka setiap hari</p>
                  <p className="mt-1 text-xs text-gray-500">09.00–21.00 WITA</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-2xl border border-orange-200/80 bg-white/90 p-4 shadow-sm">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50">
                  <MapPin className="w-5 h-5 text-red-600" />
                </span>
                <div>
                  <p className="text-sm font-extrabold text-gray-900">Punggolaka, Kendari</p>
                  <p className="mt-1 text-xs text-gray-500">Jl. Pesona Raya</p>
                </div>
              </div>
            </div>

            <Link
              to="/about"
              className="inline-flex items-center gap-2 pt-2 text-sm font-extrabold text-red-600 hover:text-red-700"
            >
              Lihat lokasi dan cerita kami
              <ArrowRight className="w-4 h-4" />
            </Link>
          </RevealOnScroll>
        </div>
      </section>

      <section id="cara-pesan" className="scroll-mt-24 bg-orange-50/70 py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <RevealOnScroll className="mx-auto max-w-2xl text-center">
              <span className="inline-flex items-center rounded-full border border-red-100 bg-white px-3.5 py-1 text-xs font-bold uppercase tracking-widest text-red-600">
                Gampang dan praktis
              </span>
              <h2 className="mt-4 text-3xl sm:text-4xl font-black text-gray-900">
                Pesan online dalam 3 langkah
              </h2>
              <p className="mt-3 text-sm text-gray-600">
                Pilih menu, atur cara menerima pesanan, lalu konfirmasi dengan tim kami.
              </p>
          </RevealOnScroll>

          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {orderSteps.map(({ number, icon: Icon, title, description }, index) => (
              <RevealOnScroll key={number} delay={index * 120}>
                <article className="h-full rounded-3xl border border-orange-100 bg-white p-6 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="text-3xl font-black text-orange-100">{number}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-extrabold text-gray-900">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-500">{description}</p>
                </article>
              </RevealOnScroll>
            ))}
          </div>

          <RevealOnScroll className="mt-9 text-center" delay={240}>
            <Link
              to="/menu"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-red-600 px-6 py-3.5 text-sm font-extrabold text-white shadow-lg shadow-red-600/20 transition hover:bg-red-700"
            >
              Mulai pesan menu
              <ArrowRight className="h-4 w-4" />
            </Link>
          </RevealOnScroll>
        </div>
      </section>
    </>
  );
}
