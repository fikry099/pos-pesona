import { Link, useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import NavbarPublic from '../../components/landing/NavbarPublic';
import FooterPublic from '../../components/landing/FooterPublic';
import RevealOnScroll from '../../components/landing/RevealOnScroll';
import { ArrowRight, MapPin, Phone, Clock, ShieldCheck, Heart, Award, ExternalLink, Utensils } from 'lucide-react';

export default function AboutPage() {
  const navigate = useNavigate();

  const handleOpenCartWarning = () => {
    Swal.fire({
      icon: 'info',
      title: 'Lihat Katalog Menu',
      text: 'Silakan pindah ke Halaman Menu untuk memilih porsi makanan favoritmu!',
      showCancelButton: true,
      confirmButtonText: 'Buka Halaman Menu 🍽️',
      cancelButtonText: 'Nanti Saja',
      confirmButtonColor: '#DC2626',
      cancelButtonColor: '#6B7280',
      customClass: {
        popup: 'rounded-3xl'
      }
    }).then((result) => {
      if (result.isConfirmed) {
        navigate('/menu');
      }
    });
  };

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans">
      <NavbarPublic cartCount={0} onOpenCart={handleOpenCartWarning} />

      <main className="flex-1">
        <section className="relative overflow-hidden bg-gradient-to-br from-red-800 via-red-600 to-orange-500 text-white">
          <div className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-amber-300/20 blur-3xl sm:h-96 sm:w-96" />
          <div className="pointer-events-none absolute -bottom-36 left-1/4 h-72 w-72 rounded-full bg-red-950/30 blur-3xl" />
          <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-2 lg:gap-14 lg:px-8 lg:py-16">
            <RevealOnScroll className="space-y-5">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-[10px] font-extrabold uppercase tracking-widest text-amber-200 sm:text-xs">
                <Utensils className="h-4 w-4" />
                Cerita Ayam Geprek Pesona
              </span>
              <h1 className="max-w-xl text-3xl font-black leading-tight sm:text-4xl lg:text-5xl">
                Resep khas, dibuat untuk menemani harimu.
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-red-50 sm:text-base">
                Mengenal lebih dekat ayam crispy, sambal ulek segar, dan keramahan warung PESONA di Punggolaka.
              </p>
              <Link
                to="/menu"
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-300 px-5 py-3.5 text-sm font-black text-red-950 shadow-lg shadow-red-950/20 transition hover:bg-amber-200 sm:w-auto"
              >
                Jelajahi menu
                <ArrowRight className="h-4 w-4" />
              </Link>
            </RevealOnScroll>

            <RevealOnScroll delay={120} className="relative mx-auto w-full max-w-xl">
              <div className="absolute -inset-2 rotate-2 rounded-3xl bg-amber-300/25 blur-sm" />
              <div className="relative overflow-hidden rounded-3xl border border-white/20 bg-white/10 p-2 shadow-2xl backdrop-blur-sm">
                <div className="relative aspect-[4/3] overflow-hidden rounded-2xl">
                  <img
                    src="/paket-lengkap.png"
                    alt="Sajian ayam geprek dengan nasi dan es teh"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/10" />
                  <div className="absolute bottom-4 left-4 right-4 sm:bottom-5 sm:left-5">
                    <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Ayam Geprek Pesona</p>
                    <p className="mt-1 text-lg font-black text-white sm:text-xl">Hangat, renyah, dan penuh rasa.</p>
                  </div>
                </div>
              </div>
            </RevealOnScroll>
          </div>
        </section>

        <div className="mx-auto max-w-7xl space-y-12 px-4 py-12 sm:space-y-16 sm:px-6 sm:py-16 lg:px-8">
          <section className="grid items-center gap-7 md:grid-cols-2 md:gap-10 lg:gap-14">
            <RevealOnScroll className="space-y-4 sm:space-y-5">
              <span className="inline-flex rounded-full bg-red-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-red-600 sm:text-xs">
                Cerita & komitmen kami
              </span>
              <h2 className="text-2xl font-black leading-tight text-gray-900 sm:text-3xl">
                Resep bumbu rempah pilihan & sambal ulek asli.
              </h2>
              <p className="text-sm leading-relaxed text-gray-600">
                Ayam Geprek Pesona berdedikasi menyajikan kuliner ayam geprek berkualitas tinggi. Kami menggunakan daging ayam potong segar setiap hari, dibalut tepung berbumbu gurih renyah, lalu disajikan dengan cabai segar pilihan.
              </p>

              <div className="grid grid-cols-3 gap-2 border-t border-orange-100 pt-4 sm:gap-3">
                <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-orange-100 bg-orange-50/80 p-2 text-center sm:min-h-28 sm:p-3">
                  <ShieldCheck className="h-5 w-5 text-red-600 sm:h-6 sm:w-6" />
                  <span className="text-[10px] font-extrabold text-gray-800 sm:text-xs">100% Halal</span>
                </div>
                <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-orange-100 bg-orange-50/80 p-2 text-center sm:min-h-28 sm:p-3">
                  <Heart className="h-5 w-5 text-red-600 sm:h-6 sm:w-6" />
                  <span className="text-[10px] font-extrabold text-gray-800 sm:text-xs">Bumbu Segar</span>
                </div>
                <div className="flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl border border-orange-100 bg-orange-50/80 p-2 text-center sm:min-h-28 sm:p-3">
                  <Award className="h-5 w-5 text-red-600 sm:h-6 sm:w-6" />
                  <span className="text-[10px] font-extrabold text-gray-800 sm:text-xs">Cita Rasa Khas</span>
                </div>
              </div>
            </RevealOnScroll>

            <RevealOnScroll delay={100} className="relative">
              <div className="absolute -inset-2 rounded-3xl bg-orange-100/70" />
              <div className="relative overflow-hidden rounded-3xl border border-orange-100 bg-white p-2 shadow-xl">
                <img
                  src="/img-toko.png"
                  alt="Warung Ayam Geprek Pesona Punggolaka"
                  className="aspect-[4/3] w-full rounded-2xl object-cover"
                  loading="lazy"
                />
                <span className="absolute bottom-5 left-5 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-2 text-xs font-extrabold text-gray-900 shadow-md">
                  <MapPin className="h-4 w-4 text-red-600" />
                  PESONA Punggolaka
                </span>
              </div>
            </RevealOnScroll>
          </section>

          <RevealOnScroll>
            <section className="grid gap-5 rounded-3xl border border-orange-100 bg-gradient-to-br from-orange-50 to-white p-4 shadow-sm sm:gap-7 sm:p-6 lg:grid-cols-5 lg:p-8">
              <div className="space-y-5 lg:col-span-2">
                <div>
                  <span className="inline-flex rounded-full bg-white px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-red-600 sm:text-xs">
                    Mampir ke PESONA
                  </span>
                  <h2 className="mt-3 text-2xl font-black text-gray-900 sm:text-3xl">Kunjungi warung kami</h2>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">
                    Nikmati sajian hangat di tempat atau gunakan Pre-Order agar pesananmu siap tanpa antre.
                  </p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-start gap-3 rounded-2xl border border-orange-100 bg-white p-3.5 sm:p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-gray-900 sm:text-sm">Alamat warung</p>
                      <p className="mt-1 text-xs leading-relaxed text-gray-500">Jl. Pesona Raya Punggolaka, Kendari</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-2xl border border-orange-100 bg-white p-3.5 sm:p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                      <Clock className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-gray-900 sm:text-sm">Jam operasional</p>
                      <p className="mt-1 text-xs leading-relaxed text-gray-500">Setiap hari, 09.00–21.00 WITA</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3 rounded-2xl border border-orange-100 bg-white p-3.5 sm:p-4">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                      <Phone className="h-4 w-4" />
                    </span>
                    <div>
                      <p className="text-xs font-extrabold text-gray-900 sm:text-sm">Hubungi kami</p>
                      <p className="mt-1 text-xs leading-relaxed text-gray-500">+62 812-3456-7890</p>
                    </div>
                  </div>
                </div>

                <a
                  href="https://maps.google.com/?q=Ayam+Geprek+PESONA+punggolaka"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-4 py-3 text-xs font-extrabold text-white shadow-md shadow-red-600/20 transition hover:bg-red-700 sm:w-auto sm:px-5 sm:text-sm"
                >
                  Buka petunjuk arah
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>

              <div className="h-64 overflow-hidden rounded-2xl border border-orange-100 bg-gray-100 shadow-sm sm:h-80 lg:col-span-3 lg:h-full lg:min-h-[420px]">
                <iframe
                  title="Google Maps lokasi Warung Ayam Geprek Pesona"
                  src="https://maps.google.com/maps?q=-3.9660793,122.4922275&z=17&output=embed"
                  className="h-full w-full border-0"
                  allowFullScreen=""
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </section>
          </RevealOnScroll>
        </div>
      </main>

      <FooterPublic />
    </div>
  );
}