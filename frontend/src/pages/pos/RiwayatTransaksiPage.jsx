import { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  History,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import AdminLayout from '../../components/common/AdminLayout';
import ReceiptPrint from '../../components/pos/ReceiptPrint';
import api from '../../api/client';

const initialFilters = {
  search: '',
  status: '',
  orderSource: '',
  paymentMethod: '',
  dateFrom: '',
  dateTo: '',
};

const pageSizeOptions = [10, 20, 50, 100];
const currencyFormatter = new Intl.NumberFormat('id-ID');
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Makassar',
});

const sourceLabels = {
  POS: 'Kasir POS',
  LANDING_PAGE: 'Landing Page',
  GRAB_FOOD: 'GrabFood',
  SHOPEE_FOOD: 'ShopeeFood',
  GO_FOOD: 'GoFood',
};

const statusLabels = {
  PENDING: 'Menunggu',
  APPROVED: 'Disetujui',
  PROCESSING: 'Diproses',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dibatalkan',
};

const statusStyles = {
  PENDING: 'bg-amber-50 text-amber-700',
  APPROVED: 'bg-blue-50 text-blue-700',
  PROCESSING: 'bg-violet-50 text-violet-700',
  COMPLETED: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-red-50 text-red-700',
};

const inputClassName = 'w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none transition focus:border-red-300 focus:ring-2 focus:ring-red-100';

export default function RiwayatTransaksiPage() {
  const [transactions, setTransactions] = useState([]);
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 20,
    totalItems: 0,
    totalPages: 0,
    hasPreviousPage: false,
    hasNextPage: false,
  });
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [printingTransactionId, setPrintingTransactionId] = useState(null);
  const [receiptTransaction, setReceiptTransaction] = useState(null);

  useEffect(() => {
    let active = true;
    api.get('/transactions/history', {
      params: { ...filters, page, pageSize },
    })
      .then((response) => {
        if (!response.data.success) {
          throw new Error(response.data.message || 'Gagal mengambil riwayat transaksi.');
        }
        if (active) {
          setTransactions(response.data.data);
          setPagination(response.data.pagination);
        }
      })
      .catch((error) => {
        if (active) {
          setErrorMessage(
            error.response?.data?.message
              || error.message
              || 'Terjadi kesalahan saat mengambil transaksi.',
          );
          setTransactions([]);
          setPagination({
            page: 1,
            pageSize,
            totalItems: 0,
            totalPages: 0,
            hasPreviousPage: false,
            hasNextPage: false,
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [filters, page, pageSize, refreshKey]);

  useEffect(() => {
    if (!receiptTransaction) return undefined;
    const timer = window.setTimeout(() => window.print(), 50);
    return () => window.clearTimeout(timer);
  }, [receiptTransaction]);

  const handleFilterChange = (event) => {
    const { name, value } = event.target;
    setDraftFilters((current) => ({ ...current, [name]: value }));
  };

  const applyFilters = (event) => {
    event.preventDefault();
    setLoading(true);
    setErrorMessage('');
    setPage(1);
    setFilters({ ...draftFilters, search: draftFilters.search.trim() });
  };

  const resetFilters = () => {
    setLoading(true);
    setErrorMessage('');
    setDraftFilters({ ...initialFilters });
    setFilters({ ...initialFilters });
    setPage(1);
  };

  const refreshTransactions = () => {
    setLoading(true);
    setErrorMessage('');
    setRefreshKey((current) => current + 1);
  };

  const goToPage = (nextPage) => {
    setLoading(true);
    setErrorMessage('');
    setPage(nextPage);
  };

  const changePageSize = (event) => {
    setLoading(true);
    setErrorMessage('');
    setPage(1);
    setPageSize(Number(event.target.value));
  };

  const printReceipt = async (transactionId) => {
    setPrintingTransactionId(transactionId);
    setErrorMessage('');
    try {
      const response = await api.get(`/transactions/${encodeURIComponent(transactionId)}/receipt`);
      if (!response.data.success) {
        throw new Error(response.data.message || 'Gagal mengambil data nota.');
      }
      setReceiptTransaction(response.data.data);
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message
          || error.message
          || 'Gagal mengambil data nota.',
      );
    } finally {
      setPrintingTransactionId(null);
    }
  };

  const firstItem = pagination.totalItems === 0
    ? 0
    : ((pagination.page - 1) * pagination.pageSize) + 1;
  const lastItem = Math.min(pagination.page * pagination.pageSize, pagination.totalItems);
  const pageCount = Math.max(pagination.totalPages, 1);

  return (
    <AdminLayout>
      <div className="w-full space-y-5">
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-black text-gray-900">
              <History className="h-5 w-5 text-red-600" />
              Riwayat Transaksi Penjualan
            </h1>
            <p className="mt-1 text-sm text-gray-500">
              Cari dan filter transaksi kasir maupun pre-order.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshTransactions}
            disabled={loading}
            className="shrink-0 rounded-lg p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-600 disabled:opacity-60"
            title="Muat ulang riwayat"
            aria-label="Muat ulang riwayat transaksi"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <form
          onSubmit={applyFilters}
          className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs sm:p-5"
        >
          <div className="grid items-end gap-x-3 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
            <label className="space-y-2 text-xs font-bold text-gray-600">
              Cari invoice / pelanggan
              <span className="relative block">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="search"
                  name="search"
                  maxLength={100}
                  value={draftFilters.search}
                  onChange={handleFilterChange}
                  placeholder="Contoh: INV-2026 atau nama"
                  className={`${inputClassName} pl-9`}
                />
              </span>
            </label>

            <label className="space-y-2 text-xs font-bold text-gray-600">
              Status transaksi
              <select
                name="status"
                value={draftFilters.status}
                onChange={handleFilterChange}
                className={inputClassName}
              >
                <option value="">Semua status</option>
                {Object.entries(statusLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-xs font-bold text-gray-600">
              Sumber pesanan
              <select
                name="orderSource"
                value={draftFilters.orderSource}
                onChange={handleFilterChange}
                className={inputClassName}
              >
                <option value="">Semua sumber</option>
                {Object.entries(sourceLabels).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>

            <label className="space-y-2 text-xs font-bold text-gray-600">
              Metode pembayaran
              <select
                name="paymentMethod"
                value={draftFilters.paymentMethod}
                onChange={handleFilterChange}
                className={inputClassName}
              >
                <option value="">Semua metode</option>
                <option value="CASH">Tunai</option>
                <option value="QRIS">QRIS</option>
              </select>
            </label>

            <label className="space-y-2 text-xs font-bold text-gray-600">
              Dari tanggal
              <input
                type="date"
                name="dateFrom"
                value={draftFilters.dateFrom}
                onChange={handleFilterChange}
                className={inputClassName}
              />
            </label>

            <label className="space-y-2 text-xs font-bold text-gray-600">
              Sampai tanggal
              <input
                type="date"
                name="dateTo"
                value={draftFilters.dateTo}
                onChange={handleFilterChange}
                className={inputClassName}
              />
            </label>
            <div className="flex items-end justify-end gap-2 sm:col-span-2 xl:col-span-2">
              <button
                type="button"
                onClick={resetFilters}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-600 transition hover:bg-gray-200 disabled:opacity-60"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                <Search className="h-3.5 w-3.5" />
                Terapkan filter
              </button>
            </div>
          </div>
        </form>

        {errorMessage && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-800">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={refreshTransactions}
              className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-red-700 shadow-sm"
            >
              Coba lagi
            </button>
          </div>
        )}

        <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-4 py-3.5 sm:px-5">
            <p className="text-sm font-semibold text-gray-500" aria-live="polite">
              {loading
                ? 'Memuat transaksi...'
                : `Menampilkan ${firstItem}–${lastItem} dari ${pagination.totalItems} transaksi`}
            </p>
            <label className="flex items-center gap-2 text-sm font-semibold text-gray-500">
              Baris per halaman
              <select
                value={pageSize}
                onChange={changePageSize}
                disabled={loading}
                className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-sm text-gray-700"
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
            </label>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-sm text-gray-600">
              <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500">
                <tr>
                  <th className="p-4">No. Invoice</th>
                  <th className="p-4">Tanggal &amp; Jam</th>
                  <th className="p-4">Pelanggan</th>
                  <th className="p-4">Sumber Pesanan</th>
                  <th className="p-4">Metode Bayar</th>
                  <th className="p-4">Status</th>
                  <th className="p-4 text-right">Total Transaksi</th>
                  <th className="p-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 font-medium">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-400">
                      <span className="inline-flex items-center gap-2">
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Memuat transaksi...
                      </span>
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-gray-400">
                      Tidak ada transaksi yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : transactions.map((transaction) => (
                  <tr key={transaction.id} className="hover:bg-gray-50/60">
                    <td className="p-4 font-mono font-bold text-red-600">{transaction.invoiceNo}</td>
                    <td className="whitespace-nowrap p-4 text-gray-500">
                      {dateFormatter.format(new Date(transaction.createdAt))}
                    </td>
                    <td className="p-4">{transaction.customerName || 'Pelanggan POS'}</td>
                    <td className="p-4">
                      <span className={`rounded px-2 py-1 text-xs font-extrabold ${
                        transaction.orderSource === 'POS'
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-orange-50 text-orange-700'
                      }`}>
                        {sourceLabels[transaction.orderSource] || transaction.orderSource}
                      </span>
                    </td>
                    <td className="p-4 font-bold text-gray-700">
                      {transaction.paymentMethod === 'CASH' ? 'Tunai' : transaction.paymentMethod}
                    </td>
                    <td className="p-4">
                      <span className={`rounded-md px-2 py-1 text-xs font-black ${
                        statusStyles[transaction.status] || 'bg-gray-100 text-gray-600'
                      }`}>
                        {statusLabels[transaction.status] || transaction.status}
                      </span>
                    </td>
                    <td className="whitespace-nowrap p-4 text-right font-black text-gray-900">
                      Rp {currencyFormatter.format(transaction.totalAmount)}
                    </td>
                    <td className="p-4 text-center">
                      <button
                        type="button"
                        onClick={() => printReceipt(transaction.id)}
                        disabled={printingTransactionId !== null}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-wait disabled:opacity-60"
                        aria-label={`Cetak ulang nota ${transaction.invoiceNo}`}
                      >
                        <Printer className="h-3.5 w-3.5" />
                        {printingTransactionId === transaction.id ? 'Memuat...' : 'Cetak'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3.5 sm:px-5">
            <p className="text-sm font-semibold text-gray-500">
              Halaman {pagination.page} dari {pageCount}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goToPage(pagination.page - 1)}
                disabled={loading || !pagination.hasPreviousPage}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-bold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>
              <button
                type="button"
                onClick={() => goToPage(pagination.page + 1)}
                disabled={loading || !pagination.hasNextPage}
                className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-2 text-sm font-bold text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40"
                aria-label="Halaman berikutnya"
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <ReceiptPrint transaction={receiptTransaction} />
    </AdminLayout>
  );
}
