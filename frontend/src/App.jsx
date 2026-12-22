import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import ProtectedRoute from './components/common/ProtectedRoute';

const isInternalPwaPath = (pathname) => /^\/(login|kasir|owner)(\/|$)/.test(pathname);

function PwaManifest() {
  const { pathname } = useLocation();

  useEffect(() => {
    const manifestLink = document.querySelector('link[rel="manifest"]');
    if (manifestLink) {
      manifestLink.href = isInternalPwaPath(pathname)
        ? '/manifest-internal.webmanifest'
        : '/manifest.webmanifest';
    }
  }, [pathname]);

  return null;
}

const LandingPage = lazy(() => import('./pages/landing/LandingPage'));
const MenuPage = lazy(() => import('./pages/landing/MenuPage'));
const AboutPage = lazy(() => import('./pages/landing/AboutPage'));
const KasirPOS = lazy(() => import('./pages/pos/KasirPOS'));
const PesananMasuk = lazy(() => import('./pages/pos/PesananMasuk'));
const StokProdukPage = lazy(() => import('./pages/pos/StokProdukPage'));
const RiwayatTransaksiPage = lazy(() => import('./pages/pos/RiwayatTransaksiPage'));
const PembukuanHarianPage = lazy(() => import('./pages/pos/PembukuanHarianPage'));
const DashboardOwner = lazy(() => import('./pages/pos/DashboardOwner'));
const ManajemenMenuPage = lazy(() => import('./pages/pos/ManajemenMenuPage'));
const BahanBakuPage = lazy(() => import('./pages/pos/BahanBakuPage'));
const StockPredictionPage = lazy(() => import('./pages/pos/StockPredictionPage'));
const LoginPage = lazy(() => import('./pages/auth/LoginPage'));

export default function App() {
  return (
    <Router>
      <PwaManifest />
      <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
        <main className="flex-1">
          <Suspense
            fallback={
              <div
                className="flex min-h-screen items-center justify-center text-sm text-gray-500"
                role="status"
              >
                Memuat halaman...
              </div>
            }
          >
            <Routes>
              {/* Route Akses Publik */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/menu" element={<MenuPage />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/login" element={<LoginPage />} />

              {/* Protected Route Kasir */}
              <Route
                path="/kasir"
                element={
                  <ProtectedRoute allowedRoles={['KASIR']}>
                    <KasirPOS />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/kasir/stok"
                element={
                  <ProtectedRoute allowedRoles={['KASIR']}>
                    <StokProdukPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/kasir/pesanan"
                element={
                  <ProtectedRoute allowedRoles={['KASIR']}>
                    <PesananMasuk />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/kasir/riwayat"
                element={
                  <ProtectedRoute allowedRoles={['KASIR']}>
                    <RiwayatTransaksiPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/kasir/pembukuan"
                element={
                  <ProtectedRoute allowedRoles={['KASIR']}>
                    <PembukuanHarianPage />
                  </ProtectedRoute>
                }
              />

              {/* Protected Route Owner */}
              <Route
                path="/owner"
                element={
                  <ProtectedRoute allowedRoles={['OWNER']}>
                    <DashboardOwner />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/menu"
                element={
                  <ProtectedRoute allowedRoles={['OWNER']}>
                    <ManajemenMenuPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/bahan/*"
                element={
                  <ProtectedRoute allowedRoles={['OWNER']}>
                    <BahanBakuPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/prediksi"
                element={
                  <ProtectedRoute allowedRoles={['OWNER']}>
                    <StockPredictionPage />
                  </ProtectedRoute>
                }
              />
            </Routes>
          </Suspense>
        </main>
      </div>
    </Router>
  );
}