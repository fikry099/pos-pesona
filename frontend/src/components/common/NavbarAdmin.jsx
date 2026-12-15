import { User, Calendar, Menu } from 'lucide-react';

export default function NavbarAdmin({ onMenuClick }) {
  let user = {};
  try {
    user = JSON.parse(localStorage.getItem('user') || '{}');
  } catch {
    localStorage.removeItem('user');
    localStorage.removeItem('token');
  }

  const todayFormatted = new Date().toLocaleDateString('id-ID', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-gray-200 bg-white px-3 py-3.5 shadow-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-2 text-sm font-bold text-gray-500">
        <button
          type="button"
          onClick={onMenuClick}
          className="shrink-0 rounded-lg p-2 text-gray-600 hover:bg-gray-100 md:hidden"
          aria-label="Buka navigasi"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Calendar className="h-4 w-4 shrink-0 text-red-600" />
        <span className="truncate">
          Hari ini: <span className="text-gray-800">{todayFormatted}</span>
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-2 rounded-xl border border-gray-200/80 bg-gray-50 px-2 py-1.5 text-sm sm:gap-2.5 sm:px-3.5">
        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        <User className="hidden h-3.5 w-3.5 text-gray-400 sm:block" />
        <span className="hidden font-extrabold text-gray-800 sm:inline">{user.name || 'User'}</span>
        <span className="rounded-md bg-red-50 px-2 py-0.5 text-xs font-black uppercase text-red-600">
          {user.role}
        </span>
      </div>
    </header>
  );
}