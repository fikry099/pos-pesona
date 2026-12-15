import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Package, RefreshCw, TrendingUp } from 'lucide-react';
import AdminLayout from '../../components/common/AdminLayout';
import api from '../../api/client';
import { getProductImageUrl } from '../../utils/productImage';

const quantityFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  timeZone: 'Asia/Makassar',
});
const getForecastError = (error) => (
  error.response?.data?.message || error.message || 'Gagal mengambil prediksi stok.'
);

const modelLabels = {
  RIDGE_REGRESSION: 'Regresi ridge',
  MOVING_AVERAGE: 'Rata-rata 14 hari',
  INSUFFICIENT_HISTORY: 'Belum cukup data',
};

const isFiniteNumberOrNull = (value) => (
  value === null || (typeof value === 'number' && Number.isFinite(value))
);

const requestForecast = async () => {
  const response = await api.get('/predictions/stock');
  if (!response.data.success) {
    throw new Error(response.data.message || 'Gagal mengambil prediksi stok.');
  }

  const data = response.data.data;
  const hasValidItems = Array.isArray(data?.items) && data.items.every((item) => (
    item
    && Number.isFinite(item.currentStock)
    && isFiniteNumberOrNull(item.predictedDemandTomorrow)
    && isFiniteNumberOrNull(item.projectedStockTomorrow)
    && isFiniteNumberOrNull(item.recommendedRestockQtyTomorrow)
  ));

  if (!hasValidItems || typeof data.targetDate !== 'string') {
    throw new Error(
      'Format prediksi dari server belum sesuai. Perbarui atau mulai ulang backend, lalu muat ulang halaman.',
    );
  }

  return data;
};

export default function StockPredictionPage() {
  const [forecast, setForecast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const forecastDateLabel = forecast?.targetDate
    ? `besok, ${dateFormatter.format(new Date(`${forecast.targetDate}T12:00:00.000Z`))}`
    : 'besok';

  const fetchForecast = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');

    try {
      setForecast(await requestForecast());
    } catch (error) {
      setErrorMessage(getForecastError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    requestForecast()
      .then((data) => {
        if (active) setForecast(data);
      })
      .catch((error) => {
        if (active) setErrorMessage(getForecastError(error));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const summary = useMemo(() => {
    const items = forecast?.items || [];
    const availableForecasts = items.filter((item) => (
      Number.isFinite(item.predictedDemandTomorrow)
    ));
    const restockItems = availableForecasts.filter((item) => (
      Number.isFinite(item.recommendedRestockQtyTomorrow)
      && item.recommendedRestockQtyTomorrow > 0
    ));
    return {
      availableCount: availableForecasts.length,
      insufficientCount: items.length - availableForecasts.length,
      restockCount: restockItems.length,
      totalDemandTomorrow: availableForecasts.reduce(
        (total, item) => total + item.predictedDemandTomorrow,
        0,
      ),
      totalRestockQtyTomorrow: restockItems.reduce(
        (total, item) => total + item.recommendedRestockQtyTomorrow,
        0,
      ),
    };
  }, [forecast]);

  return (
    <AdminLayout>
      <div className="w-full space-y-5">
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              <TrendingUp className="h-5 w-5" />
            </span>
            <div>
              <h1 className="text-xl font-black text-gray-900">Rekomendasi Stok Menu</h1>
              <p className="mt-1 text-xs text-gray-500">
                Prediksi kebutuhan porsi untuk {forecastDateLabel}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={fetchForecast}
            disabled={loading}
            className="rounded-xl p-2.5 text-gray-500 transition hover:bg-gray-100 hover:text-red-600 disabled:cursor-wait disabled:opacity-60"
            title="Perbarui prediksi"
            aria-label="Perbarui prediksi stok"
          >
            <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {errorMessage && (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-bold">Prediksi tidak dapat dimuat</p>
              <p className="mt-1">{errorMessage}</p>
              <button
                type="button"
                onClick={fetchForecast}
                className="mt-3 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-red-700 shadow-sm hover:bg-red-100"
              >
                Coba lagi
              </button>
            </div>
          </div>
        )}

        {!errorMessage && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Menu dengan prediksi
                </p>
                <p className="mt-2 text-2xl font-black text-slate-900">
                  {loading ? '—' : `${summary.availableCount} / ${forecast?.items.length || 0}`}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  {loading
                    ? 'Berdasarkan transaksi terkonfirmasi'
                    : `${summary.insufficientCount} menu belum cukup riwayat`}
                </p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Estimasi kebutuhan besok
                </p>
                <p className="mt-2 text-2xl font-black text-blue-700">
                  {loading
                    ? '—'
                    : summary.availableCount
                      ? `${quantityFormatter.format(summary.totalDemandTomorrow)} porsi`
                      : 'Belum cukup data'}
                </p>
                <p className="mt-1 text-xs text-gray-500">{forecastDateLabel}</p>
              </div>
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">
                  Saran tambahan stok besok
                </p>
                <p className="mt-2 text-2xl font-black text-orange-600">
                  {loading
                    ? '—'
                    : summary.availableCount
                      ? `${summary.totalRestockQtyTomorrow} porsi`
                      : '—'}
                </p>
                <p className="mt-1 text-xs text-gray-500">
                  Untuk {summary.restockCount} menu yang stoknya belum mencukupi
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3 rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-xs leading-5 text-blue-900">
              <Package className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <p>
                Prediksi {forecastDateLabel} menggunakan transaksi terkonfirmasi selama maksimal
                90 hari di zona waktu WITA. Regresi ridge digunakan jika riwayat memadai; data
                yang lebih singkat memakai rata-rata 14 hari. Pesanan pending dan dibatalkan tidak
                dihitung.
                {!loading && summary.insufficientCount > 0
                  ? ` ${summary.insufficientCount} menu belum memiliki estimasi karena riwayat penjualannya belum cukup.`
                  : ''}
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="border-b border-gray-100 px-5 py-4">
                <h2 className="text-sm font-extrabold text-gray-800">Rincian kebutuhan menu besok</h2>
                <p className="mt-1 text-xs text-gray-500">
                  Estimasi dan saran stok untuk {forecastDateLabel}.
                </p>
              </div>

              {loading ? (
                <div className="flex items-center justify-center gap-2 p-12 text-sm font-medium text-gray-500">
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Menghitung prediksi stok...
                </div>
              ) : forecast?.items.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-xs text-gray-600">
                    <thead className="bg-gray-50 text-[10px] font-bold uppercase tracking-wide text-gray-400">
                      <tr>
                        <th className="px-4 py-3">Menu</th>
                        <th className="px-4 py-3 text-right">Stok saat ini</th>
                        <th className="px-4 py-3 text-right">Prediksi besok</th>
                        <th className="px-4 py-3 text-right">Proyeksi sisa besok</th>
                        <th className="px-4 py-3 text-right">Saran tambah stok</th>
                        <th className="px-4 py-3">Metode / riwayat</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {forecast.items.map((item) => (
                        <tr key={item.productId} className="hover:bg-gray-50/70">
                          <td className="px-4 py-3">
                            <div className="flex min-w-48 items-center gap-3">
                              <img
                                src={getProductImageUrl(item)}
                                alt=""
                                className="h-11 w-11 rounded-lg bg-gray-100 object-cover"
                                loading="lazy"
                              />
                              <div>
                                <p className="font-bold text-gray-900">{item.name}</p>
                                <p className="mt-0.5 text-[10px] text-gray-400">
                                  {item.category || 'Tanpa kategori'}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-gray-800">
                            {quantityFormatter.format(item.currentStock)} porsi
                          </td>
                          <td className="px-4 py-3 text-right font-bold text-blue-700">
                            {!Number.isFinite(item.predictedDemandTomorrow)
                              ? '—'
                              : `${quantityFormatter.format(item.predictedDemandTomorrow)} porsi`}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-gray-700">
                            {!Number.isFinite(item.projectedStockTomorrow)
                              ? '—'
                              : `${quantityFormatter.format(item.projectedStockTomorrow)} porsi`}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {!Number.isFinite(item.recommendedRestockQtyTomorrow) ? (
                              <span className="text-gray-400">—</span>
                            ) : item.recommendedRestockQtyTomorrow > 0 ? (
                              <span className="inline-flex rounded-full bg-orange-50 px-2.5 py-1 font-extrabold text-orange-700">
                                +{item.recommendedRestockQtyTomorrow} porsi
                              </span>
                            ) : (
                              <span className="font-bold text-emerald-700">Cukup</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${
                                item.model === 'RIDGE_REGRESSION'
                                  ? 'bg-violet-50 text-violet-700'
                                  : item.model === 'MOVING_AVERAGE'
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'bg-gray-100 text-gray-500'
                              }`}
                            >
                              {modelLabels[item.model]}
                            </span>
                            <p className="mt-1 text-[10px] text-gray-400">
                              {item.salesDays} hari penjualan dari {item.historyDays} hari
                            </p>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-12 text-center">
                  <Package className="mx-auto h-8 w-8 text-gray-300" />
                  <p className="mt-3 text-sm font-bold text-gray-700">Belum ada menu untuk diprediksi</p>
                  <p className="mt-1 text-xs text-gray-500">Tambahkan menu terlebih dahulu.</p>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
