import { useCallback, useEffect, useMemo, useState } from 'react';
import Swal from 'sweetalert2';
import {
  ArrowLeft,
  Archive,
  Boxes,
  ClipboardList,
  Clock3,
  ChevronRight,
  Plus,
  ReceiptText,
  RefreshCw,
  Save,
  Utensils,
  X,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import AdminLayout from '../../components/common/AdminLayout';
import api from '../../api/client';

const baseUnits = {
  GRAM: 'g',
  MILLILITER: 'ml',
  PIECE: 'pcs',
};

const purchaseUnitsByBase = {
  GRAM: ['GRAM', 'KILOGRAM'],
  MILLILITER: ['MILLILITER', 'LITER'],
  PIECE: ['PIECE'],
};

const purchaseUnitLabels = {
  GRAM: 'g',
  KILOGRAM: 'kg',
  MILLILITER: 'ml',
  LITER: 'L',
  PIECE: 'pcs',
};

const movementLabels = {
  PURCHASE: 'Pembelian masuk',
  RECIPE_CONSUMPTION: 'Pemakaian resep',
  ADJUSTMENT_IN: 'Koreksi masuk',
  ADJUSTMENT_OUT: 'Koreksi keluar',
};

const quantityFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 3 });
const currencyFormatter = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Makassar',
});

const todayInWita = () => new Intl.DateTimeFormat('en-CA', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  timeZone: 'Asia/Makassar',
}).format(new Date());

const getErrorMessage = (error) => (
  error.response?.data?.message || error.message || 'Terjadi kesalahan. Silakan coba lagi.'
);

const formatCurrency = (value) => `Rp ${currencyFormatter.format(value)}`;
const formatQuantity = (value) => quantityFormatter.format(value);

const newPurchaseLine = () => ({
  ingredientId: '',
  purchaseUnit: '',
  quantity: '',
  totalCost: '',
});

const newRecipeLine = () => ({
  ingredientId: '',
  quantity: '',
});

const modules = [
  {
    id: 'ingredients',
    label: 'Bahan baku',
    description: 'Kelola daftar bahan, pantau stok, dan lakukan koreksi persediaan.',
    icon: Boxes,
  },
  {
    id: 'purchases',
    label: 'Pembelian',
    description: 'Catat penerimaan bahan dan lihat riwayat pembelian.',
    icon: ReceiptText,
  },
  {
    id: 'recipes',
    label: 'Resep menu',
    description: 'Atur bahan dan takaran untuk setiap menu.',
    icon: Utensils,
  },
  {
    id: 'movements',
    label: 'Riwayat mutasi',
    description: 'Tinjau perubahan stok bahan yang sudah tercatat.',
    icon: ClipboardList,
  },
];

export default function BahanBakuPage() {
  const location = useLocation();
  const basePath = '/owner/bahan';
  const currentPath = location.pathname.replace(/\/+$/, '');
  const activeTab = currentPath.slice(basePath.length).replace(/^\/+/, '');
  const activeModule = modules.find((module) => module.id === activeTab);
  const isOverview = !activeModule;
  const [ingredients, setIngredients] = useState([]);
  const [products, setProducts] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [showIngredientModal, setShowIngredientModal] = useState(false);
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [ingredientForm, setIngredientForm] = useState({
    name: '',
    baseUnit: 'GRAM',
    minimumStock: '',
  });
  const [purchaseForm, setPurchaseForm] = useState({
    supplierName: '',
    invoiceNo: '',
    receivedAt: todayInWita(),
    note: '',
    items: [newPurchaseLine()],
  });
  const [editingProductId, setEditingProductId] = useState('');
  const [recipeForm, setRecipeForm] = useState({
    isActive: false,
    items: [newRecipeLine()],
  });
  const [adjustingIngredient, setAdjustingIngredient] = useState(null);
  const [adjustmentForm, setAdjustmentForm] = useState({
    type: 'OUT',
    quantity: '',
    note: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const [ingredientResponse, recipeResponse, purchaseResponse, movementResponse] = await Promise.all([
        api.get('/ingredients'),
        api.get('/ingredients/recipes'),
        api.get('/ingredients/purchases'),
        api.get('/ingredients/movements'),
      ]);

      setIngredients(ingredientResponse.data.data);
      setProducts(recipeResponse.data.data.products);
      setPurchases(purchaseResponse.data.data);
      setMovements(movementResponse.data.data);
      setErrorMessage('');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    Promise.resolve().then(loadData);
  }, [loadData]);

  const lowStockCount = useMemo(
    () => ingredients.filter((ingredient) => ingredient.stock <= ingredient.minimumStock).length,
    [ingredients],
  );
  const activeRecipeCount = useMemo(
    () => products.filter((product) => product.recipe?.isActive).length,
    [products],
  );
  const editingProduct = products.find((product) => product.id === editingProductId);
  const purchaseTotal = purchaseForm.items.reduce(
    (total, item) => total + (Number(item.totalCost) || 0),
    0,
  );

  const handleCreateIngredient = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post('/ingredients', {
        ...ingredientForm,
        minimumStock: Number(ingredientForm.minimumStock) || 0,
      });
      setIngredientForm({ name: '', baseUnit: 'GRAM', minimumStock: '' });
      setShowIngredientModal(false);
      await loadData();
      await Swal.fire({
        icon: 'success',
        title: 'Bahan ditambahkan',
        text: 'Stok awal bahan adalah 0. Catat pembelian untuk menambah stok.',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'Gagal menambah bahan', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handlePurchaseHeaderChange = (event) => {
    const { name, value } = event.target;
    setPurchaseForm((current) => ({ ...current, [name]: value }));
  };

  const updatePurchaseLine = (index, key, value) => {
    setPurchaseForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => {
        if (itemIndex !== index) return item;
        if (key === 'ingredientId') {
          const ingredient = ingredients.find((entry) => entry.id === value);
          const units = ingredient ? purchaseUnitsByBase[ingredient.baseUnit] : [];
          return {
            ...item,
            ingredientId: value,
            purchaseUnit: units[0] || '',
          };
        }
        return { ...item, [key]: value };
      }),
    }));
  };

  const handleCreatePurchase = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post('/ingredients/purchases', {
        ...purchaseForm,
        items: purchaseForm.items.map((item) => ({
          ...item,
          quantity: Number(item.quantity),
          totalCost: Number(item.totalCost),
        })),
      });
      setPurchaseForm({
        supplierName: '',
        invoiceNo: '',
        receivedAt: todayInWita(),
        note: '',
        items: [newPurchaseLine()],
      });
      setShowPurchaseModal(false);
      await loadData();
      await Swal.fire({
        icon: 'success',
        title: 'Pembelian dicatat',
        text: 'Stok dan rata-rata harga bahan telah diperbarui.',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'Gagal mencatat pembelian', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const openRecipeEditor = (product) => {
    setEditingProductId(product.id);
    setRecipeForm({
      isActive: Boolean(product.recipe?.isActive),
      items: product.recipe?.items.length
        ? product.recipe.items.map((item) => ({
          ingredientId: item.ingredientId,
          quantity: String(item.quantity),
        }))
        : [newRecipeLine()],
    });
  };

  const updateRecipeLine = (index, key, value) => {
    setRecipeForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => (
        itemIndex === index ? { ...item, [key]: value } : item
      )),
    }));
  };

  const handleSaveRecipe = async (event) => {
    event.preventDefault();
    if (!editingProductId) return;
    setSaving(true);
    try {
      const items = recipeForm.items
        .filter((item) => item.ingredientId)
        .map((item) => ({
          ingredientId: item.ingredientId,
          quantity: Number(item.quantity),
        }));
      await api.put(`/ingredients/recipes/${editingProductId}`, {
        isActive: recipeForm.isActive,
        items,
      });
      setEditingProductId('');
      await loadData();
      await Swal.fire({
        icon: 'success',
        title: 'Resep tersimpan',
        text: recipeForm.isActive
          ? 'Pemakaian bahan otomatis aktif untuk transaksi berikutnya.'
          : 'Resep tersimpan tanpa mengubah stok saat penjualan.',
        timer: 1800,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'Gagal menyimpan resep', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const submitAdjustment = async (event) => {
    event.preventDefault();
    if (!adjustingIngredient) return;
    setSaving(true);
    try {
      await api.post(`/ingredients/${adjustingIngredient.id}/adjustments`, {
        ...adjustmentForm,
        quantity: Number(adjustmentForm.quantity),
      });
      setAdjustingIngredient(null);
      setAdjustmentForm({ type: 'OUT', quantity: '', note: '' });
      await loadData();
      await Swal.fire({
        icon: 'success',
        title: 'Stok bahan disesuaikan',
        timer: 1500,
        showConfirmButton: false,
      });
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'Gagal menyesuaikan stok', text: getErrorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  const handleArchiveIngredient = async (ingredient) => {
    const result = await Swal.fire({
      icon: 'warning',
      title: 'Arsipkan bahan?',
      text: `${ingredient.name} tidak muncul lagi untuk pembelian dan resep baru. Riwayatnya tetap tersimpan.`,
      showCancelButton: true,
      confirmButtonText: 'Arsipkan',
      cancelButtonText: 'Batal',
      confirmButtonColor: '#dc2626',
    });
    if (!result.isConfirmed) return;

    try {
      await api.delete(`/ingredients/${ingredient.id}`);
      await loadData();
    } catch (error) {
      await Swal.fire({ icon: 'error', title: 'Gagal mengarsipkan bahan', text: getErrorMessage(error) });
    }
  };

  return (
    <AdminLayout>
      <div className="w-full space-y-5">
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3">
            {!isOverview && (
              <Link
                to={basePath}
                aria-label="Kembali ke modul"
                title="Kembali ke modul"
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 text-gray-600 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
            )}
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
              {activeModule ? <activeModule.icon className="h-5 w-5" /> : <Boxes className="h-5 w-5" />}
            </span>
            <div>
              <h1 className="text-xl font-black text-gray-900">
                {activeModule?.label || 'Bahan Baku & Resep'}
              </h1>
              <p className="mt-1 text-sm text-gray-500">
                {activeModule?.description || 'Pilih modul untuk mengelola bahan baku, pembelian, resep, atau riwayat mutasi.'}
              </p>
            </div>
          </div>
          {isOverview || activeTab === 'movements' ? (
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="rounded-xl p-2.5 text-gray-500 transition hover:bg-gray-100 hover:text-red-600 disabled:opacity-60"
              aria-label="Muat ulang data bahan baku"
            >
              <RefreshCw className={`h-5 w-5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          ) : activeTab === 'ingredients' ? (
            <button
              type="button"
              onClick={() => setShowIngredientModal(true)}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700"
            >
              <Plus className="h-4 w-4" />
              Tambah bahan
            </button>
          ) : activeTab === 'purchases' ? (
            <button
              type="button"
              onClick={() => setShowPurchaseModal(true)}
              disabled={ingredients.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              Catat pembelian
            </button>
          ) : (
            null
          )}
        </section>

        {isOverview && <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Bahan aktif</p>
            <p className="mt-1 text-2xl font-black text-gray-900">{loading ? '...' : ingredients.length}</p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Perlu restok</p>
            <p className={`mt-1 text-2xl font-black ${lowStockCount ? 'text-amber-600' : 'text-gray-900'}`}>
              {loading ? '...' : lowStockCount}
            </p>
          </div>
          <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-xs">
            <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Resep aktif</p>
            <p className="mt-1 text-2xl font-black text-gray-900">{loading ? '...' : activeRecipeCount}</p>
          </div>
        </section>}

        {errorMessage && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-800">
            <span>{errorMessage}</span>
            <button type="button" onClick={loadData} className="rounded-lg bg-white px-3 py-2 text-sm font-bold text-red-700 shadow-sm">
              Coba lagi
            </button>
          </div>
        )}

        {isOverview ? (
          <section aria-label="Pilih modul bahan dan resep" className="grid gap-4 sm:grid-cols-2">
            {modules.map(({ id, label, description, icon: Icon }) => (
              <Link
                key={id}
                to={`${basePath}/${id}`}
                className="group flex min-h-40 items-start gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-red-200 hover:shadow-md"
              >
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 transition group-hover:bg-red-600 group-hover:text-white">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className="text-base font-extrabold text-gray-900">{label}</span>
                    <ChevronRight className="h-5 w-5 shrink-0 text-gray-400 transition group-hover:translate-x-1 group-hover:text-red-600" />
                  </span>
                  <span className="mt-2 block text-sm leading-6 text-gray-500">{description}</span>
                </span>
              </Link>
            ))}
          </section>
        ) : loading ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-gray-100 bg-white p-12 text-sm font-medium text-gray-500">
            <RefreshCw className="h-4 w-4 animate-spin" />
            Memuat data bahan baku...
          </div>
        ) : (
          <>
            {activeTab === 'ingredients' && (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xs">
                  <div className="border-b border-gray-100 px-5 py-4">
                    <h2 className="text-base font-extrabold text-gray-900">Stok bahan tersedia</h2>
                  </div>
                  {ingredients.length === 0 ? (
                    <div className="p-10 text-center text-sm text-gray-500">
                      Belum ada bahan baku. Tambahkan bahan, lalu catat pembeliannya untuk mengisi stok.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[780px] text-left text-sm text-gray-600">
                        <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500">
                          <tr>
                            <th className="p-4">Bahan</th>
                            <th className="p-4 text-right">Stok</th>
                            <th className="p-4 text-right">Minimum</th>
                            <th className="p-4 text-right">Biaya rata-rata per satuan</th>
                            <th className="p-4">Status</th>
                            <th className="p-4 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {ingredients.map((ingredient) => {
                            const isLow = ingredient.stock <= ingredient.minimumStock;
                            return (
                              <tr key={ingredient.id} className="hover:bg-gray-50/60">
                                <td className="p-4">
                                  <p className="font-bold text-gray-900">{ingredient.name}</p>
                                  <p className="mt-0.5 text-xs text-gray-500">
                                    Satuan dasar: {baseUnits[ingredient.baseUnit]}
                                  </p>
                                </td>
                                <td className="whitespace-nowrap p-4 text-right font-bold text-gray-900">
                                  {formatQuantity(ingredient.stock)} {baseUnits[ingredient.baseUnit]}
                                </td>
                                <td className="whitespace-nowrap p-4 text-right">
                                  {formatQuantity(ingredient.minimumStock)} {baseUnits[ingredient.baseUnit]}
                                </td>
                                <td className="whitespace-nowrap p-4 text-right">
                                  {ingredient.averageUnitCost === null
                                    ? 'Belum ada data'
                                    : `${formatCurrency(ingredient.averageUnitCost)} / ${baseUnits[ingredient.baseUnit]}`}
                                </td>
                                <td className="p-4">
                                  <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                    isLow ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                                  }`}>
                                    {isLow ? 'Perlu restok' : 'Aman'}
                                  </span>
                                </td>
                                <td className="whitespace-nowrap p-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAdjustingIngredient(ingredient);
                                      setAdjustmentForm({ type: 'OUT', quantity: '', note: '' });
                                    }}
                                    className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-bold text-gray-700 hover:bg-gray-50"
                                  >
                                    Koreksi
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleArchiveIngredient(ingredient)}
                                    className="ml-2 rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                    aria-label={`Arsipkan ${ingredient.name}`}
                                    title="Arsipkan bahan"
                                  >
                                    <Archive className="h-4 w-4" />
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <p className="border-t border-gray-100 px-5 py-3 text-xs text-gray-500">
                    Biaya bahan hanya dipakai untuk estimasi resep; HPP menu pada laporan tidak diubah otomatis.
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'purchases' && (
              <div className="space-y-4">
                {showPurchaseModal && (
                  <div
                    className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4"
                    onClick={(event) => {
                      if (event.target === event.currentTarget) setShowPurchaseModal(false);
                    }}
                  >
                    <form
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="purchase-modal-title"
                      onSubmit={handleCreatePurchase}
                      className="max-h-[90vh] w-full max-w-5xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h2 id="purchase-modal-title" className="text-base font-extrabold text-gray-900">
                            Catat pembelian bahan
                          </h2>
                          <p className="mt-1 text-sm text-gray-500">
                            Simpan sebagai penerimaan stok. Jumlah kg dan liter otomatis dikonversi ke satuan dasar.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPurchaseModal(false)}
                          className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                          aria-label="Tutup form pembelian"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                      Pemasok (opsional)
                      <input
                        name="supplierName"
                        maxLength={150}
                        value={purchaseForm.supplierName}
                        onChange={handlePurchaseHeaderChange}
                        placeholder="Nama toko atau pemasok"
                        className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                      />
                    </label>
                    <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                      Nomor nota (opsional)
                      <input
                        name="invoiceNo"
                        maxLength={100}
                        value={purchaseForm.invoiceNo}
                        onChange={handlePurchaseHeaderChange}
                        placeholder="Nomor pada struk"
                        className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                      />
                    </label>
                    <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                      Tanggal diterima
                      <input
                        type="date"
                        name="receivedAt"
                        required
                        value={purchaseForm.receivedAt}
                        onChange={handlePurchaseHeaderChange}
                        className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                      />
                    </label>
                    <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                      Catatan (opsional)
                      <input
                        name="note"
                        maxLength={2000}
                        value={purchaseForm.note}
                        onChange={handlePurchaseHeaderChange}
                        placeholder="Catatan penerimaan"
                        className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                      />
                    </label>
                  </div>

                  <div className="space-y-3">
                    {purchaseForm.items.map((item, index) => {
                      const ingredient = ingredients.find((entry) => entry.id === item.ingredientId);
                      const allowedUnits = ingredient ? purchaseUnitsByBase[ingredient.baseUnit] : [];
                      return (
                        <div key={`purchase-line-${index}`} className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 sm:grid-cols-2 xl:grid-cols-[minmax(180px,1.5fr)_minmax(100px,.7fr)_minmax(120px,.8fr)_minmax(150px,1fr)_auto] xl:items-end">
                          <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                            Bahan
                            <select
                              required
                              value={item.ingredientId}
                              onChange={(event) => updatePurchaseLine(index, 'ingredientId', event.target.value)}
                              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
                            >
                              <option value="">Pilih bahan</option>
                              {ingredients
                                .filter((entry) => (
                                  entry.id === item.ingredientId
                                  || !purchaseForm.items.some(
                                    (other, otherIndex) => otherIndex !== index && other.ingredientId === entry.id,
                                  )
                                ))
                                .map((entry) => (
                                  <option key={entry.id} value={entry.id}>{entry.name}</option>
                                ))}
                            </select>
                          </label>
                          <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                            Satuan beli
                            <select
                              required
                              value={item.purchaseUnit}
                              onChange={(event) => updatePurchaseLine(index, 'purchaseUnit', event.target.value)}
                              disabled={!ingredient}
                              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm disabled:bg-gray-100"
                            >
                              <option value="">Pilih</option>
                              {allowedUnits.map((unit) => (
                                <option key={unit} value={unit}>{purchaseUnitLabels[unit]}</option>
                              ))}
                            </select>
                          </label>
                          <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                            Jumlah
                            <input
                              type="number"
                              required
                              min="0.001"
                              step="0.001"
                              value={item.quantity}
                              onChange={(event) => updatePurchaseLine(index, 'quantity', event.target.value)}
                              placeholder="Contoh: 2"
                              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
                            />
                          </label>
                          <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                            Total harga (Rp)
                            <input
                              type="number"
                              required
                              min="0"
                              step="1"
                              value={item.totalCost}
                              onChange={(event) => updatePurchaseLine(index, 'totalCost', event.target.value)}
                              placeholder="Contoh: 85000"
                              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
                            />
                          </label>
                          {purchaseForm.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setPurchaseForm((current) => ({
                                ...current,
                                items: current.items.filter((_, itemIndex) => itemIndex !== index),
                              }))}
                              className="justify-self-end rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                              aria-label="Hapus baris bahan"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => setPurchaseForm((current) => ({
                          ...current,
                          items: [...current.items, newPurchaseLine()],
                        }))}
                        disabled={purchaseForm.items.length >= 50}
                        className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        <Plus className="h-4 w-4" />
                        Tambah bahan
                      </button>
                      <p className="text-sm font-bold text-gray-800">
                        Total pembelian: {formatCurrency(purchaseTotal)}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                    <button
                      type="button"
                      onClick={() => setShowPurchaseModal(false)}
                      className="rounded-xl bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-200"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={saving || ingredients.length === 0}
                      className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
                    >
                      <ReceiptText className="h-4 w-4" />
                      Simpan pembelian
                    </button>
                  </div>
                    </form>
                  </div>
                )}

                <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xs">
                  <div className="border-b border-gray-100 px-5 py-4">
                    <h2 className="text-base font-extrabold text-gray-900">Pembelian terakhir</h2>
                    <p className="mt-1 text-sm text-gray-500">Menampilkan maksimal 50 penerimaan terbaru.</p>
                  </div>
                  {purchases.length === 0 ? (
                    <div className="p-10 text-center text-sm text-gray-500">Belum ada pembelian bahan yang dicatat.</div>
                  ) : (
                    <div className="divide-y divide-gray-100">
                      {purchases.map((purchase) => (
                        <details key={purchase.id} className="group px-5 py-4">
                          <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-bold text-gray-900">{purchase.purchaseNo}</p>
                              <p className="mt-0.5 text-xs text-gray-500">
                                {dateFormatter.format(new Date(purchase.receivedAt))}
                                {purchase.supplierName ? ` · ${purchase.supplierName}` : ''}
                                {purchase.invoiceNo ? ` · Nota ${purchase.invoiceNo}` : ''}
                              </p>
                            </div>
                            <p className="font-extrabold text-gray-900">{formatCurrency(purchase.totalCost)}</p>
                          </summary>
                          <div className="mt-3 space-y-2 border-t border-gray-100 pt-3">
                            {purchase.items.map((item) => (
                              <div key={item.id} className="flex flex-wrap justify-between gap-2 text-sm text-gray-600">
                                <span>{item.ingredient.name}</span>
                                <span>
                                  {formatQuantity(item.quantity)} {purchaseUnitLabels[item.purchaseUnit]}
                                  {' → '}
                                  {formatQuantity(item.baseQuantity)} {baseUnits[item.ingredient.baseUnit]}
                                  {' · '}
                                  {formatCurrency(item.totalCost)}
                                </span>
                              </div>
                            ))}
                            {purchase.note && <p className="text-xs text-gray-500">{purchase.note}</p>}
                          </div>
                        </details>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'recipes' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-blue-100 bg-blue-50/70 p-4 text-sm leading-6 text-blue-900">
                  Resep aktif mengurangi stok bahan saat kasir mulai memproses pesanan. Untuk transaksi POS, pemakaian dicatat saat checkout. Resep baru nonaktif sampai owner mengaktifkannya. Biaya resep hanya estimasi dan tidak mengubah HPP menu.
                </div>
                {editingProductId && editingProduct && (
                  <form onSubmit={handleSaveRecipe} className="space-y-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-extrabold text-gray-900">Resep: {editingProduct.name}</h2>
                        <p className="mt-1 text-sm text-gray-500">Masukkan takaran untuk satu porsi menu dalam satuan dasar.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingProductId('')}
                        className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        aria-label="Tutup editor resep"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {recipeForm.items.map((item, index) => {
                      const chosenIngredient = ingredients.find((entry) => entry.id === item.ingredientId);
                      return (
                        <div key={`recipe-line-${index}`} className="grid gap-3 rounded-xl border border-gray-100 bg-gray-50/70 p-3 sm:grid-cols-[minmax(180px,1fr)_minmax(140px,.7fr)_auto] sm:items-end">
                          <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                            Bahan
                            <select
                              required
                              value={item.ingredientId}
                              onChange={(event) => updateRecipeLine(index, 'ingredientId', event.target.value)}
                              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
                            >
                              <option value="">Pilih bahan</option>
                              {ingredients
                                .filter((entry) => (
                                  entry.id === item.ingredientId
                                  || !recipeForm.items.some(
                                    (other, otherIndex) => otherIndex !== index && other.ingredientId === entry.id,
                                  )
                                ))
                                .map((entry) => (
                                  <option key={entry.id} value={entry.id}>{entry.name}</option>
                                ))}
                            </select>
                          </label>
                          <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                            Takaran per porsi
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                required
                                min="0.001"
                                step="0.001"
                                value={item.quantity}
                                onChange={(event) => updateRecipeLine(index, 'quantity', event.target.value)}
                                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
                              />
                              <span className="w-10 shrink-0 text-xs text-gray-500">
                                {chosenIngredient ? baseUnits[chosenIngredient.baseUnit] : 'unit'}
                              </span>
                            </div>
                          </label>
                          {recipeForm.items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setRecipeForm((current) => ({
                                ...current,
                                items: current.items.filter((_, itemIndex) => itemIndex !== index),
                              }))}
                              className="justify-self-end rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600"
                              aria-label="Hapus baris resep"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-4">
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => setRecipeForm((current) => ({
                            ...current,
                            items: [...current.items, newRecipeLine()],
                          }))}
                          disabled={recipeForm.items.length >= 50}
                          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                        >
                          <Plus className="h-4 w-4" />
                          Tambah bahan
                        </button>
                        <label className="flex items-center gap-2 text-sm font-semibold text-gray-700">
                          <input
                            type="checkbox"
                            checked={recipeForm.isActive}
                            onChange={(event) => setRecipeForm((current) => ({
                              ...current,
                              isActive: event.target.checked,
                            }))}
                            className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500"
                          />
                          Aktifkan pemakaian otomatis
                        </label>
                      </div>
                      <button
                        type="submit"
                        disabled={saving || ingredients.length === 0}
                        className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
                      >
                        <Save className="h-4 w-4" />
                        Simpan resep
                      </button>
                    </div>
                  </form>
                )}

                <div className="grid gap-3 xl:grid-cols-2">
                  {products.map((product) => (
                    <article key={product.id} className="flex flex-col justify-between gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-xs sm:flex-row sm:items-center">
                      <div>
                        <p className="font-extrabold text-gray-900">{product.name}</p>
                        <p className="mt-0.5 text-xs text-gray-500">{product.category || 'Tanpa kategori'}</p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            product.recipe?.isActive
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-gray-100 text-gray-600'
                          }`}>
                            {product.recipe?.isActive ? 'Resep aktif' : 'Belum aktif'}
                          </span>
                          <span className="text-xs text-gray-500">
                            Estimasi biaya:{' '}
                            {product.recipe?.estimatedCostPerServing === null
                              || product.recipe?.estimatedCostPerServing === undefined
                              ? 'belum tersedia'
                              : `${formatCurrency(product.recipe.estimatedCostPerServing)} / porsi`}
                          </span>
                        </div>
                        {product.recipe && (
                          <p className="mt-1 text-xs text-gray-500">
                            {product.recipe.items.length} bahan dalam resep
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => openRecipeEditor(product)}
                        disabled={ingredients.length === 0}
                        className="shrink-0 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-bold text-gray-700 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                      >
                        {product.recipe ? 'Ubah resep' : 'Atur resep'}
                      </button>
                    </article>
                  ))}
                  {products.length === 0 && (
                    <p className="rounded-xl border border-gray-100 bg-white p-8 text-center text-sm text-gray-500">
                      Belum ada menu aktif untuk dibuatkan resep.
                    </p>
                  )}
                  {ingredients.length === 0 && (
                    <p className="rounded-xl border border-amber-100 bg-amber-50 p-4 text-sm text-amber-800 xl:col-span-2">
                      Tambahkan bahan baku terlebih dahulu sebelum membuat resep.
                    </p>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'movements' && (
              <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 py-4">
                  <div>
                    <h2 className="text-base font-extrabold text-gray-900">Riwayat mutasi bahan</h2>
                    <p className="mt-1 text-sm text-gray-500">Menampilkan maksimal 100 perubahan stok terbaru.</p>
                  </div>
                  <Clock3 className="h-5 w-5 text-gray-400" />
                </div>
                {movements.length === 0 ? (
                  <div className="p-10 text-center text-sm text-gray-500">Belum ada mutasi stok bahan.</div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[850px] text-left text-sm text-gray-600">
                      <thead className="bg-gray-50 text-xs font-bold uppercase text-gray-500">
                        <tr>
                          <th className="p-4">Waktu</th>
                          <th className="p-4">Bahan</th>
                          <th className="p-4">Jenis</th>
                          <th className="p-4 text-right">Jumlah</th>
                          <th className="p-4">Referensi / Catatan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {movements.map((movement) => {
                          const isIn = ['PURCHASE', 'ADJUSTMENT_IN'].includes(movement.type);
                          return (
                            <tr key={movement.id}>
                              <td className="whitespace-nowrap p-4 text-gray-500">
                                {dateFormatter.format(new Date(movement.createdAt))}
                              </td>
                              <td className="p-4 font-bold text-gray-900">{movement.ingredient.name}</td>
                              <td className="p-4">{movementLabels[movement.type]}</td>
                              <td className={`whitespace-nowrap p-4 text-right font-bold ${
                                isIn ? 'text-emerald-700' : 'text-gray-800'
                              }`}>
                                {isIn ? '+' : '−'}{formatQuantity(movement.quantity)} {baseUnits[movement.ingredient.baseUnit]}
                              </td>
                              <td className="p-4">
                                <p>{movement.purchase?.purchaseNo || movement.transaction?.invoiceNo || 'Penyesuaian manual'}</p>
                                {movement.note && <p className="mt-0.5 text-xs text-gray-500">{movement.note}</p>}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {showIngredientModal && activeTab === 'ingredients' && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setShowIngredientModal(false);
          }}
        >
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="ingredient-modal-title"
            onSubmit={handleCreateIngredient}
            className="w-full max-w-2xl space-y-4 rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="ingredient-modal-title" className="text-lg font-extrabold text-gray-900">
                  Tambah bahan baku
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Satuan dasar dipakai untuk stok dan resep. Pembelian bisa dicatat dalam kg atau liter.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIngredientModal(false)}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                aria-label="Tutup form bahan baku"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                Nama bahan
                <input
                  required
                  maxLength={120}
                  value={ingredientForm.name}
                  onChange={(event) => setIngredientForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="Contoh: Ayam fillet"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                />
              </label>
              <label className="space-y-1.5 text-sm font-semibold text-gray-700">
                Satuan dasar
                <select
                  value={ingredientForm.baseUnit}
                  onChange={(event) => setIngredientForm((current) => ({ ...current, baseUnit: event.target.value }))}
                  className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                >
                  <option value="GRAM">Berat (g)</option>
                  <option value="MILLILITER">Volume (ml)</option>
                  <option value="PIECE">Satuan (pcs)</option>
                </select>
              </label>
              <label className="space-y-1.5 text-sm font-semibold text-gray-700 sm:col-span-2">
                Batas minimum ({baseUnits[ingredientForm.baseUnit]})
                <input
                  type="number"
                  min="0"
                  step="0.001"
                  value={ingredientForm.minimumStock}
                  onChange={(event) => setIngredientForm((current) => ({ ...current, minimumStock: event.target.value }))}
                  placeholder="0"
                  className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm outline-none focus:border-red-300 focus:ring-2 focus:ring-red-100"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setShowIngredientModal(false)}
                className="rounded-xl bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-200"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-red-700 disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                Tambah bahan
              </button>
            </div>
          </form>
        </div>
      )}

      {adjustingIngredient && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/50 p-4">
          <form
            role="dialog"
            aria-modal="true"
            aria-labelledby="ingredient-adjustment-title"
            onSubmit={submitAdjustment}
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="ingredient-adjustment-title" className="text-lg font-extrabold text-gray-900">
                  Koreksi stok: {adjustingIngredient.name}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  Stok saat ini {formatQuantity(adjustingIngredient.stock)} {baseUnits[adjustingIngredient.baseUnit]}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustingIngredient(null)}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                aria-label="Tutup koreksi stok"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <label className="block space-y-1.5 text-sm font-semibold text-gray-700">
              Arah penyesuaian
              <select
                value={adjustmentForm.type}
                onChange={(event) => setAdjustmentForm((current) => ({ ...current, type: event.target.value }))}
                className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm"
              >
                <option value="OUT">Kurangi stok (terbuang / rusak / opname)</option>
                <option value="IN">Tambah stok (hasil opname)</option>
              </select>
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-gray-700">
              Jumlah ({baseUnits[adjustingIngredient.baseUnit]})
              <input
                type="number"
                required
                min="0.001"
                step="0.001"
                value={adjustmentForm.quantity}
                onChange={(event) => setAdjustmentForm((current) => ({ ...current, quantity: event.target.value }))}
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-semibold text-gray-700">
              Alasan
              <input
                required
                maxLength={191}
                value={adjustmentForm.note}
                onChange={(event) => setAdjustmentForm((current) => ({ ...current, note: event.target.value }))}
                placeholder="Contoh: bahan rusak saat penyimpanan"
                className="w-full rounded-xl border border-gray-200 px-3 py-2.5 text-sm"
              />
            </label>
            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setAdjustingIngredient(null)}
                className="rounded-xl bg-gray-100 px-4 py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-200"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                Simpan koreksi
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
