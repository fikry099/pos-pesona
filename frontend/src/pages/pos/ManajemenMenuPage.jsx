import { useEffect, useState } from 'react';
import { ImagePlus, Pencil, Plus, RefreshCw, Boxes, Trash2 } from 'lucide-react';
import Swal from 'sweetalert2';
import AdminLayout from '../../components/common/AdminLayout';
import api from '../../api/client';
import { getProductImageUrl } from '../../utils/productImage';

const emptyForm = {
  name: '',
  category: '',
  description: '',
  price: '',
  cogs: '',
  stock: '0',
};

export default function ManajemenMenuPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [deletingProductId, setDeletingProductId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [imageFile, setImageFile] = useState(null);

  const fetchProducts = async () => {
    try {
      const response = await api.get('/products/manage');
      setProducts(response.data.data);
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Memuat Menu',
        text: error.response?.data?.message || 'Terjadi kesalahan saat mengambil daftar menu.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    api.get('/products/manage')
      .then((response) => {
        if (active) setProducts(response.data.data);
      })
      .catch((error) => {
        if (active) {
          Swal.fire({
            icon: 'error',
            title: 'Gagal Memuat Menu',
            text: error.response?.data?.message || 'Terjadi kesalahan saat mengambil daftar menu.',
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const openCreateForm = () => {
    setEditingProduct(null);
    setForm(emptyForm);
    setImageFile(null);
    setIsFormOpen(true);
  };

  const openEditForm = (product) => {
    setEditingProduct(product);
    setForm({
      name: product.name,
      category: product.category || '',
      description: product.description || '',
      price: String(product.price),
      cogs: String(product.cogs),
      stock: String(product.stock),
    });
    setImageFile(null);
    setIsFormOpen(true);
  };

  const handleAddStock = async (product) => {
    const { value: quantity } = await Swal.fire({
      title: `Tambah stok ${product.name}`,
      input: 'number',
      inputLabel: `Stok saat ini: ${product.stock}`,
      inputAttributes: { min: 1, step: 1 },
      showCancelButton: true,
      confirmButtonText: 'Simpan',
      cancelButtonText: 'Batal',
      inputValidator: (value) => {
        if (!Number.isSafeInteger(Number(value)) || Number(value) <= 0) {
          return 'Masukkan jumlah bilangan bulat lebih dari nol.';
        }
      },
    });

    if (!quantity) return;
    try {
      await api.patch(`/products/${product.id}/stock`, {
        quantity: Number(quantity),
        type: 'IN',
        note: 'Penambahan stok oleh owner',
      });
      await fetchProducts();
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Memperbarui Stok',
        text: error.response?.data?.message || 'Terjadi kesalahan saat memperbarui stok.',
      });
    }
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const formData = new FormData();
    Object.entries(form).forEach(([key, value]) => {
      if (key !== 'stock' || !editingProduct) formData.append(key, value);
    });
    if (imageFile) formData.append('image', imageFile);

    try {
      setIsSaving(true);
      if (editingProduct) {
        await api.patch(`/products/${editingProduct.id}`, formData);
      } else {
        await api.post('/products', formData);
      }

      setIsFormOpen(false);
      await Swal.fire({
        icon: 'success',
        title: editingProduct ? 'Menu Diperbarui' : 'Menu Ditambahkan',
        timer: 1300,
        showConfirmButton: false,
      });
      await fetchProducts();
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Menyimpan Menu',
        text: error.response?.data?.message || 'Terjadi kesalahan saat menyimpan menu.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (product) => {
    const confirmation = await Swal.fire({
      icon: 'warning',
      title: `Hapus ${product.name}?`,
      text: 'Menu akan dihapus dari katalog dan tidak bisa dipakai untuk transaksi baru. Riwayat transaksi dan laporan lama tetap tersimpan.',
      showCancelButton: true,
      confirmButtonColor: '#DC2626',
      confirmButtonText: 'Ya, hapus menu',
      cancelButtonText: 'Batal',
    });

    if (!confirmation.isConfirmed) return;

    try {
      setDeletingProductId(product.id);
      await api.delete(`/products/${product.id}`);
      setProducts((currentProducts) => (
        currentProducts.filter((currentProduct) => currentProduct.id !== product.id)
      ));
      await Swal.fire({
        icon: 'success',
        title: 'Menu Dihapus',
        text: 'Menu tidak lagi tampil di katalog. Riwayat transaksinya tetap tersimpan.',
        timer: 1600,
        showConfirmButton: false,
      });
    } catch (error) {
      Swal.fire({
        icon: 'error',
        title: 'Gagal Menghapus Menu',
        text: error.response?.data?.message || 'Terjadi kesalahan saat menghapus menu.',
      });
    } finally {
      setDeletingProductId(null);
    }
  };

  return (
    <AdminLayout>
      <div className="w-full space-y-5">
        <div className="flex items-center justify-between rounded-2xl border border-gray-100 bg-white p-5 shadow-xs">
          <div>
            <h1 className="text-xl font-black text-gray-900">Manajemen Menu</h1>
            <p className="mt-1 text-xs text-gray-500">Kelola data dan foto menu yang tampil di katalog.</p>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                fetchProducts();
              }}
              className="rounded-xl p-2 text-gray-500 transition hover:bg-gray-100 hover:text-red-600"
              aria-label="Muat ulang daftar menu"
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-red-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Menu
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-16 text-center text-sm text-gray-400">Memuat daftar menu...</div>
        ) : products.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white py-16 text-center text-sm text-gray-400">
            Belum ada menu. Tambahkan menu pertama.
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {products.map((product) => (
              <article key={product.id} className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-xs">
                <img
                  src={getProductImageUrl(product)}
                  alt={product.name}
                  className="h-48 w-full bg-orange-50 object-cover"
                  loading="lazy"
                />
                <div className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-extrabold text-gray-900">{product.name}</h2>
                      <p className="mt-1 text-xs text-gray-500">{product.category || 'Tanpa kategori'}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEditForm(product)}
                        className="rounded-lg p-2 text-gray-500 transition hover:bg-red-50 hover:text-red-600"
                        aria-label={`Edit ${product.name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(product)}
                        disabled={deletingProductId === product.id}
                        className="rounded-lg p-2 text-gray-500 transition hover:bg-red-50 hover:text-red-600 disabled:cursor-wait disabled:opacity-50"
                        aria-label={`Hapus ${product.name}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <p className="line-clamp-2 min-h-10 text-xs text-gray-500">
                    {product.description || 'Belum ada deskripsi menu.'}
                  </p>
                  <div className="flex items-center justify-between border-t border-gray-100 pt-3 text-xs">
                    <span className="font-black text-red-600">Rp {product.price.toLocaleString('id-ID')}</span>
                    <button
                      type="button"
                      onClick={() => handleAddStock(product)}
                      className="inline-flex items-center gap-1 font-bold text-gray-500 hover:text-red-600"
                    >
                      <Boxes className="h-3.5 w-3.5" />
                      Stok: {product.stock}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSave}
            className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-black text-gray-900">
                {editingProduct ? 'Edit Menu' : 'Tambah Menu'}
              </h2>
              <button type="button" onClick={() => setIsFormOpen(false)} className="text-sm font-bold text-gray-500">
                Tutup
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-xs font-bold text-gray-700">
                Nama Menu
                <input
                  required
                  maxLength="120"
                  value={form.name}
                  onChange={(event) => setForm({ ...form, name: event.target.value })}
                  className="w-full rounded-lg border border-gray-200 p-2.5 font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-bold text-gray-700">
                Kategori
                <input
                  maxLength="80"
                  value={form.category}
                  onChange={(event) => setForm({ ...form, category: event.target.value })}
                  className="w-full rounded-lg border border-gray-200 p-2.5 font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-bold text-gray-700">
                Harga Jual (Rp)
                <input
                  required
                  type="number"
                  min="1"
                  step="1"
                  value={form.price}
                  onChange={(event) => setForm({ ...form, price: event.target.value })}
                  className="w-full rounded-lg border border-gray-200 p-2.5 font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-bold text-gray-700">
                HPP (Rp)
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  value={form.cogs}
                  onChange={(event) => setForm({ ...form, cogs: event.target.value })}
                  className="w-full rounded-lg border border-gray-200 p-2.5 font-normal"
                />
              </label>
              {!editingProduct && (
                <label className="space-y-1 text-xs font-bold text-gray-700">
                  Stok Awal
                  <input
                    required
                    type="number"
                    min="0"
                    step="1"
                    value={form.stock}
                    onChange={(event) => setForm({ ...form, stock: event.target.value })}
                    className="w-full rounded-lg border border-gray-200 p-2.5 font-normal"
                  />
                </label>
              )}
              <label className="space-y-1 text-xs font-bold text-gray-700 sm:col-span-2">
                Deskripsi
                <textarea
                  maxLength="2000"
                  rows="3"
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  className="w-full rounded-lg border border-gray-200 p-2.5 font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-bold text-gray-700 sm:col-span-2">
                Foto Menu (JPG, PNG, WebP; maks. 5 MB)
                <span className="flex items-center gap-2 rounded-lg border border-dashed border-gray-300 p-3 font-normal text-gray-500">
                  <ImagePlus className="h-5 w-5" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(event) => setImageFile(event.target.files?.[0] || null)}
                    className="min-w-0 text-xs"
                  />
                </span>
                {imageFile && <span className="block font-normal">{imageFile.name}</span>}
                {editingProduct && !imageFile && (
                  <span className="block font-normal">Foto saat ini dipertahankan jika tidak memilih foto baru.</span>
                )}
              </label>
            </div>

            <div className="flex justify-end gap-2 border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="rounded-lg bg-gray-100 px-4 py-2 text-xs font-bold text-gray-600"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                {isSaving ? 'Menyimpan...' : 'Simpan Menu'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
