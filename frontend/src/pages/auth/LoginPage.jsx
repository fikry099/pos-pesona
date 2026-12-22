import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import {
  ArrowLeft,
  ArrowRight,
  Boxes,
  Download,
  Eye,
  EyeOff,
  LockKeyhole,
  LoaderCircle,
  ShieldCheck,
  ShoppingBag,
  UserRound,
} from 'lucide-react';
import api from '../../api/client';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [installPrompt, setInstallPrompt] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleBeforeInstallPrompt = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
  }, []);

  const handleInstall = async () => {
    if (!installPrompt) {
      Swal.fire({
        icon: 'info',
        title: 'Instalasi belum tersedia',
        text: 'Jika Si Pesona sudah terpasang, buka menu Chrome lalu pilih Instal aplikasi. Bila yang terbuka hanya Si Pesona, hapus aplikasi itu, muat ulang halaman /login, lalu instal Si Pesona Internal terlebih dahulu.',
        confirmButtonColor: '#DC2626',
      });
      return;
    }

    try {
      await installPrompt.prompt();
      const { outcome } = await installPrompt.userChoice;
      setInstallPrompt(null);

      if (outcome === 'accepted') {
        Swal.fire({
          icon: 'success',
          title: 'Si Pesona Internal terpasang',
          text: 'Aplikasi internal siap digunakan dari perangkat Anda.',
          confirmButtonColor: '#DC2626',
        });
      }
    } catch (error) {
      console.error('[PWA installation]', error);
      Swal.fire({
        icon: 'error',
        title: 'Gagal membuka instalasi',
        text: 'Coba instal Si Pesona Internal melalui menu browser.',
        confirmButtonColor: '#DC2626',
      });
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      const res = await api.post('/auth/login', {
        username,
        password,
      });

      if (res.data.success) {
        localStorage.setItem('token', res.data.data.token);
        localStorage.setItem('user', JSON.stringify(res.data.data.user));

        Swal.fire({
          icon: 'success',
          title: 'Selamat Datang!',
          text: `Login berhasil sebagai ${res.data.data.user.role}`,
          timer: 1500,
          showConfirmButton: false,
        });

        if (res.data.data.user.role === 'OWNER') {
          navigate('/owner');
        } else {
          navigate('/kasir');
        }
      }
    } catch (err) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Login',
        text: err.response?.data?.message || 'Username atau password salah!',
        confirmColor: '#DC2626',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#fffaf7] md:grid md:grid-cols-2">
      <section className="relative isolate flex min-h-[72px] flex-col justify-start overflow-hidden bg-gradient-to-br from-red-700 via-red-700 to-red-900 px-5 py-3 text-white sm:px-8 md:min-h-screen md:justify-between md:px-8 md:py-8 lg:px-12 lg:py-10 xl:px-16">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
          <img
            src="/paket-lengkap.png"
            alt=""
            className="absolute inset-0 h-full w-full object-cover opacity-75"
          />
          <div className="absolute inset-0 bg-gradient-to-br from-red-950/90 via-red-900/75 to-red-950/60" />
          <div className="absolute -left-28 -top-32 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -left-16 -top-20 h-56 w-56 rounded-full border border-white/10" />
          <div className="absolute -bottom-40 -right-32 h-[28rem] w-[28rem] rounded-full bg-red-500/20 blur-3xl" />
        </div>

        <Link to="/" className="relative z-10 inline-flex w-fit items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/70 bg-white p-1.5 shadow-lg shadow-red-950/10">
            <img src="/logo.png" alt="" className="h-full w-full object-contain" />
          </span>
          <span>
            <span className="block text-base font-black leading-tight tracking-tight">
              Ayam Geprek Pesona
            </span>
            <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.2em] text-orange-100">
              Cita Rasa Pedas Gurih
            </span>
          </span>
        </Link>

        <div className="login-image-deck pointer-events-none absolute right-[7%] top-[70%] z-0 hidden h-[355px] w-[46%] max-w-[330px] -translate-y-1/2 lg:block" aria-hidden="true">
          <article className="absolute left-0 top-[12%] z-0 w-[76%] -rotate-[12deg] rounded-[1.4rem] border border-white/80 bg-white/95 p-2 shadow-xl shadow-red-950/30">
            <img src="/tumpukan-ayam.png" alt="" className="aspect-[4/5] w-full rounded-[1rem] object-cover" />
            <p className="px-2 pb-1 pt-2 text-[10px] font-extrabold text-slate-700">Ayam crispy</p>
          </article>
          <article className="absolute right-0 top-[9%] z-10 w-[76%] rotate-[11deg] rounded-[1.4rem] border border-white/80 bg-white/95 p-2 shadow-xl shadow-red-950/30">
            <img src="/paket-campur.png" alt="" className="aspect-[4/5] w-full rounded-[1rem] object-cover object-center" />
            <p className="px-2 pb-1 pt-2 text-[10px] font-extrabold text-slate-700">Paket favorit</p>
          </article>
          <article className="absolute left-1/2 top-1/2 z-20 w-[78%] -translate-x-1/2 -translate-y-1/2 rotate-[2deg] rounded-[1.4rem] border border-white bg-white p-2 shadow-2xl shadow-red-950/40">
            <img src="/paket-lengkap.png" alt="" className="aspect-[4/5] w-full rounded-[1rem] object-cover" />
            <p className="px-2 pb-1 pt-2 text-[10px] font-extrabold text-slate-800">
              Hangat, renyah, penuh rasa
            </p>
          </article>
        </div>

        <div className="relative z-10 mt-8 hidden max-w-lg md:mb-auto md:mt-auto md:block lg:max-w-[350px]">
          <p className="mb-3 text-[10px] font-extrabold uppercase tracking-[0.2em] text-red-100 sm:mb-5 sm:text-xs">
            Sistem operasional
          </p>
          <h1 className="text-[2rem] font-black leading-[1.08] tracking-tight drop-shadow-[0_2px_10px_rgba(40,0,0,0.25)] sm:text-4xl lg:text-[2.4rem] xl:text-[3.1rem]">
            Kelola usaha,
            <br />
            <span className="text-amber-200">layani lebih</span>
            <br />
            istimewa.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-7 text-red-50 drop-shadow-sm lg:mt-5 lg:max-w-[285px]">
            Satu tempat untuk membantu tim Pesona mengelola pesanan, stok, dan transaksi harian
            dengan lebih praktis.
          </p>
          <div className="mt-5 hidden flex-wrap gap-2 sm:flex lg:mt-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/95 backdrop-blur-sm">
              <ShoppingBag className="h-3.5 w-3.5 text-amber-200" />
              Pesanan
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/95 backdrop-blur-sm">
              <Boxes className="h-3.5 w-3.5 text-amber-200" />
              Stok
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-2 text-[11px] font-semibold text-white/95 backdrop-blur-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-amber-200" />
              Operasional
            </span>
          </div>
        </div>

        <p className="login-compact-hide relative z-10 mt-7 hidden border-t border-white/20 pt-4 text-xs font-medium text-red-100 md:block">
          Akses khusus tim Ayam Geprek Pesona
        </p>
      </section>

      <section className="login-form-panel relative flex min-h-[calc(100vh-72px)] flex-col justify-center overflow-hidden bg-gradient-to-br from-rose-50/70 via-white to-orange-50/70 px-5 py-5 sm:px-8 sm:py-6 md:min-h-screen md:px-8 md:py-8 lg:px-12 xl:px-16">
        <div aria-hidden="true" className="login-chicken-pattern pointer-events-none absolute inset-0 z-0 opacity-[0.045]" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 z-0 h-72 w-72 rounded-full bg-orange-100/50 blur-3xl" />
        <div className="relative z-10 mx-auto w-full max-w-md">
          <Link
            to="/"
            className="login-compact-hide mb-4 inline-flex items-center gap-2 text-xs font-bold text-slate-500 transition hover:text-red-600 sm:mb-8"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke website
          </Link>

          <div className="login-card rounded-[1.75rem] border border-white bg-white/90 p-4 shadow-[0_24px_70px_-36px_rgba(80,20,20,0.35)] backdrop-blur-sm sm:p-9">
            <div className="login-card-header mb-5 sm:mb-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
                <span className="inline-flex items-center gap-2 rounded-full bg-red-50 px-3 py-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-red-700">
                  <span className="h-1.5 w-1.5 rounded-full bg-red-600" />
                  Login internal
                </span>
                <button
                  type="button"
                  onClick={handleInstall}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[10px] font-bold text-red-700 transition hover:border-red-300 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500/30 sm:text-xs"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  Instal Si Pesona Internal
                </button>
              </div>
              <h2 className="text-[1.8rem] font-black leading-tight tracking-tight text-slate-900 sm:text-4xl">
                Selamat datang
                <span className="text-red-600"> kembali.</span>
              </h2>
              <p className="login-compact-hide mt-2 text-sm leading-6 text-slate-500 sm:mt-3">
                Masuk menggunakan akun yang telah terdaftar untuk melanjutkan.
              </p>
            </div>

            <form onSubmit={handleLogin} className="login-card-form space-y-4 sm:space-y-5">
              <div className="login-card-field">
                <label htmlFor="username" className="mb-2 block text-xs font-bold text-slate-700">
                  Username
                </label>
                <div className="relative">
                  <UserRound className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="username"
                    type="text"
                    required
                    autoComplete="username"
                    placeholder="Masukkan username Anda"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={loading}
                    className="login-card-input w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-11 pr-4 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-red-500 focus:bg-white focus:ring-4 focus:ring-red-500/10 disabled:cursor-not-allowed disabled:opacity-60 sm:py-3.5"
                  />
                </div>
              </div>

              <div className="login-card-field">
                <label htmlFor="password" className="mb-2 block text-xs font-bold text-slate-700">
                  Password
                </label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    placeholder="Masukkan password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    className="login-card-input w-full rounded-xl border border-slate-200 bg-slate-50/80 py-3 pl-11 pr-12 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-red-500 focus:bg-white focus:ring-4 focus:ring-red-500/10 disabled:cursor-not-allowed disabled:opacity-60 sm:py-3.5"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    disabled={loading}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-red-500/30 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {showPassword
                      ? <EyeOff className="h-4 w-4" aria-hidden="true" />
                      : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                aria-busy={loading}
                className="login-card-submit group mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-700 to-red-600 py-3 text-sm font-extrabold text-white shadow-lg shadow-red-700/20 transition hover:-translate-y-0.5 hover:from-red-800 hover:to-red-700 hover:shadow-red-700/30 focus:outline-none focus:ring-4 focus:ring-red-500/20 disabled:cursor-wait disabled:opacity-80 sm:py-3.5"
              >
                {loading ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                    Memverifikasi akun...
                  </>
                ) : (
                  <>
                    Masuk ke sistem
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </>
                )}
              </button>
            </form>

            <div className="login-compact-hide mt-4 flex items-start gap-3 rounded-xl bg-slate-50 px-3 py-3 sm:mt-6 sm:px-4 sm:py-3.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <p className="text-[11px] leading-5 text-slate-500">
                Akses khusus tim Ayam Geprek Pesona. Jaga kerahasiaan informasi akun Anda.
              </p>
            </div>
          </div>

          <p className="login-compact-hide mt-6 hidden text-center text-[10px] font-semibold tracking-[0.12em] text-slate-400 md:block">
            AYAM GEPREK PESONA <span className="mx-1 text-red-300">·</span> SISTEM OPERASIONAL
          </p>
        </div>
      </section>
    </div>
  );
}
