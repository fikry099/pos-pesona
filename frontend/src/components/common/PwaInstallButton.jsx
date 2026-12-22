import { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import Swal from 'sweetalert2';

export default function PwaInstallButton({ appName, className = '', compact = false }) {
  const [installPrompt, setInstallPrompt] = useState(null);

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
        title: `Instal ${appName}`,
        text: 'Chrome belum menyediakan dialog instalasi. Buka URL ini di tab Chrome, bukan dari jendela PWA yang sudah terpasang, lalu tekan tombol ini lagi. Jika Chrome hanya membuka aplikasi lama, tutup aplikasi tersebut dan muat ulang halaman.',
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
          title: `${appName} terpasang`,
          text: 'Aplikasi siap digunakan dari perangkat Anda.',
          confirmButtonColor: '#DC2626',
        });
      }
    } catch (error) {
      console.error('[PWA installation]', error);
      Swal.fire({
        icon: 'error',
        title: 'Gagal membuka instalasi',
        text: `Coba instal ${appName} melalui menu browser.`,
        confirmButtonColor: '#DC2626',
      });
    }
  };

  return (
    <button
      type="button"
      onClick={handleInstall}
      aria-label={`Instal ${appName}`}
      title={`Instal ${appName}`}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[10px] font-bold text-red-700 transition hover:border-red-300 hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-500/30 sm:text-xs ${className}`}
    >
      <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span className={compact ? 'hidden sm:inline' : ''}>Instal {appName}</span>
    </button>
  );
}
