import { Link, useLocation, useNavigate } from 'react-router-dom';
import Swal from 'sweetalert2';
import { 
  ShoppingCart, Package, History, BellRing, BookOpen, Boxes,
  LayoutDashboard, TrendingUp, LogOut, Home, X
} from 'lucide-react';

export default function Sidebar({
  pendingCount = 0,
  pendingCountError = false,
  mobileOpen,
  onClose,
}) {
  const location = useLocation();
  const navigate = useNavigate();
  let user = {};
  try {
    user = JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
  }

  const isActive = (path, includeNested = false) => (
    location.pathname === path
    || (includeNested && location.pathname.startsWith(`${path}/`))
  );

  const handleLogout = () => {
    Swal.fire({
      title: 'Konfirmasi Logout',
      text: 'Apakah Anda yakin ingin keluar dari sistem POS?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonColor: '#DC2626',
      cancelButtonColor: '#6B7280',
      confirmButtonText: 'Ya, Logout',
      cancelButtonText: 'Batal',
      customClass: {
        popup: 'rounded-3xl'
      }
    }).then((result) => {
      if (result.isConfirmed) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login');
      }
    });
  };

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex h-screen shrink-0 flex-col justify-between bg-slate-900 text-white shadow-2xl transition-all duration-300 ease-in-out md:relative md:z-auto ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
      } w-64`}
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-3 top-3 z-50 rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white md:hidden"
        aria-label="Tutup navigasi"
      >
        <X className="h-4 w-4" />
      </button>

      {/* bagian atas: Header Brand & Navigasi Menu */}
      <div>
        {/* Brand Header */}
        <div className="flex items-center gap-3 border-b border-slate-800 p-3">
          <img
            src="/logo.png"
            alt="Logo"
            className="h-9 w-9 shrink-0 object-contain"
          />
          <div className="min-w-0 flex-1 overflow-hidden whitespace-nowrap">
            <h2 className="font-black text-sm tracking-wide text-white leading-none">System POS</h2>
            <p className="mt-1 text-xs font-extrabold uppercase tracking-wider text-orange-400">Ayam Geprek Pesona</p>
          </div>
        </div>

        {/* Dynamic Navigation Menu Based on Role */}
        <nav className="px-3 mt-4 space-y-1" onClick={onClose}>
          {/* MENU ROLE KASIR */}
          {user.role === 'KASIR' && (
            <>

              {/* POS Kasir */}
              <Link
                to="/kasir"
                title="POS Kasir"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/kasir')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <ShoppingCart className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">POS Kasir</span>
              </Link>

              {/* Stok Produk */}
              <Link
                to="/kasir/stok"
                title="Stok Produk"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/kasir/stok')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Package className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">Stok Produk</span>
              </Link>

              {/* Pesanan Masuk */}
              <Link
                to="/kasir/pesanan"
                title={pendingCountError ? 'Jumlah pesanan masuk gagal diperbarui' : 'Pesanan Masuk'}
                className={`flex items-center justify-between px-3.5 py-3 rounded-2xl text-sm font-bold transition relative ${
                  isActive('/kasir/pesanan')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <BellRing className="w-5 h-5 shrink-0" />
                  <span className="whitespace-nowrap">Pesanan Masuk</span>
                </div>
                {(pendingCount > 0 || pendingCountError) && (
                  <span
                    className={`${pendingCountError ? 'bg-red-400 text-white' : 'bg-amber-400 text-slate-950'} rounded-full px-2 py-0.5 text-[10px] font-black`}
                    aria-label={pendingCountError
                      ? 'Jumlah pesanan masuk gagal diperbarui'
                      : `${pendingCount} pesanan menunggu`}
                  >
                    {pendingCountError && pendingCount === 0 ? '!' : pendingCount}
                  </span>
                )}
              </Link>

              {/* Riwayat Transaksi */}
              <Link
                to="/kasir/riwayat"
                title="Riwayat Transaksi"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/kasir/riwayat')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <History className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">Riwayat Transaksi</span>
              </Link>

              {/* Pembukuan Harian */}
              <Link
                to="/kasir/pembukuan"
                title="Pembukuan Harian"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/kasir/pembukuan')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <BookOpen className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">Pembukuan Harian</span>
              </Link>
            </>
          )}

          {/* MENU ROLE OWNER */}
          {user.role === 'OWNER' && (
            <>

              {/* Dashboard Keuangan */}
              <Link
                to="/owner"
                title="Dashboard Keuangan"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/owner')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <LayoutDashboard className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">Dashboard Keuangan</span>
              </Link>

              <Link
                to="/owner/menu"
                title="Manajemen Menu"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/owner/menu')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Package className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">Manajemen Menu</span>
              </Link>

              <Link
                to="/owner/bahan"
                title="Bahan & Resep"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/owner/bahan', true)
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Boxes className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">Bahan & Resep</span>
              </Link>

              {/* Rekomendasi Stok ML */}
              <Link
                to="/owner/prediksi"
                title="Rekomendasi Stok ML"
                className={`flex items-center gap-3 px-3.5 py-3 rounded-2xl text-sm font-bold transition ${
                  isActive('/owner/prediksi')
                    ? 'bg-red-600 text-white shadow-lg shadow-red-600/30'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <TrendingUp className="w-5 h-5 shrink-0" />
                <span className="whitespace-nowrap">Rekomendasi Stok ML</span>
              </Link>
            </>
          )}
        </nav>
      </div>

      {/* Bagian Bawah: Pintasan Web & Profil User Logout */}
      <div className="p-3 border-t border-slate-800 space-y-2">
        {/* Lihat Web Publik */}
        <Link
          to="/"
          target="_blank"
          onClick={onClose}
          title="Lihat Web Publik"
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold text-slate-400 transition hover:bg-slate-800 hover:text-white"
        >
          <Home className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Lihat Web Publik</span>
        </Link>

        {/* Profil User + Tombol Logout di Paling Bawah */}
        <button
          onClick={handleLogout}
          title="Klik untuk Logout / Keluar"
          className="group flex w-full items-center justify-between rounded-2xl border border-slate-700/60 bg-slate-800/80 p-2.5 text-left transition duration-200 hover:border-red-500/40 hover:bg-red-600/20"
        >
          <div className="flex items-center gap-2.5 overflow-hidden">
            <div className="w-8 h-8 bg-red-600 group-hover:bg-red-700 rounded-xl flex items-center justify-center font-black text-white text-xs shadow-md shrink-0 transition">
              {user.name ? user.name.charAt(0).toUpperCase() : 'U'}
            </div>
            <div className="overflow-hidden whitespace-nowrap">
              <p className="truncate text-sm font-bold text-white transition group-hover:text-red-300">{user.name || 'Kasir Utama'}</p>
              <span className="mt-0.5 inline-block rounded border border-amber-400/20 bg-amber-400/20 px-1.5 py-0.5 text-[11px] font-extrabold uppercase text-amber-300">
                {user.role || 'KASIR'}
              </span>
            </div>
          </div>

          <LogOut className="ml-1 h-4 w-4 shrink-0 text-slate-400 transition group-hover:text-red-400" />
        </button>
      </div>
    </aside>
  );
}