import { useEffect, useState } from 'react';
import Sidebar from './Sidebar';
import NavbarAdmin from './NavbarAdmin';
import api from '../../api/client';

export default function AdminLayout({ children }) {
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const [pendingCountError, setPendingCountError] = useState(false);

  useEffect(() => {
    const userRole = (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}').role || '';
      } catch {
        return '';
      }
    })();
    if (userRole !== 'KASIR') return undefined;

    let active = true;
    let requestPending = false;
    const refreshPendingCount = async () => {
      if (requestPending) return;
      requestPending = true;
      try {
        const response = await api.get('/transactions/pending-count');
        const count = response.data?.data?.count;
        if (!response.data?.success || !Number.isSafeInteger(count) || count < 0) {
          throw new Error('Respons jumlah pesanan masuk tidak valid.');
        }
        if (active) {
          setPendingCount(count);
          setPendingCountError(false);
        }
      } catch (error) {
        console.error('Gagal memperbarui jumlah pesanan masuk di sidebar.', {
          status: error.response?.status,
          message: error.response?.data?.message || error.message,
        });
        if (active) setPendingCountError(true);
      } finally {
        requestPending = false;
      }
    };

    Promise.resolve().then(refreshPendingCount);
    const intervalId = window.setInterval(refreshPendingCount, 30_000);
    window.addEventListener('focus', refreshPendingCount);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshPendingCount);
    };
  }, []);

  return (
    <div className="relative flex h-screen w-full overflow-hidden bg-gray-100 font-sans">
      {isMobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-slate-950/50 md:hidden"
          onClick={() => setIsMobileOpen(false)}
          aria-label="Tutup navigasi"
        />
      )}
      <Sidebar
        pendingCount={pendingCount}
        pendingCountError={pendingCountError}
        mobileOpen={isMobileOpen}
        onClose={() => setIsMobileOpen(false)}
      />

      <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col transition-all duration-300">
        <NavbarAdmin onMenuClick={() => setIsMobileOpen(true)} />
        <main className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4 xl:p-5">
          {children}
        </main>
      </div>
    </div>
  );
}