import { useState, useEffect } from 'react';
import NavbarPublic from '../../components/landing/NavbarPublic';
import HeroSection from '../../components/landing/HeroSection';
import DiscoverMenu from '../../components/landing/DiscoverMenu';
import HomeExperience from '../../components/landing/HomeExperience';
import RevealOnScroll from '../../components/landing/RevealOnScroll';
import FooterPublic from '../../components/landing/FooterPublic';
import CartDrawer from '../../components/landing/CartDrawer';
import VariantModal from '../../components/landing/VariantModal';
import FloatingCart from '../../components/common/FloatingCart';
import api from '../../api/client';
import { changeCartVariant, mergeCartItem } from '../../utils/cart';
import Swal from 'sweetalert2';

export default function LandingPage() {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [cart, setCart] = useState([]);
  const [isCartOpen, setIsCartOpen] = useState(false);

  // State Modal Pilih Varian & Potongan Ayam
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [isVariantOpen, setIsVariantOpen] = useState(false);

  useEffect(() => {
    let isMounted = true;
    const fetchProducts = async () => {
      try {
        const res = await api.get('/products');
        if (res.data.success && isMounted) {
          setProducts(res.data.data);
        }
      } catch (err) {
        if (isMounted) console.error('Gagal mengambil menu:', err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchProducts();
    return () => { isMounted = false; };
  }, []);

  // Handler 1: Buka Modal Varian saat tombol + Pesan diklik
  const handleOpenVariant = (product) => {
    setSelectedProduct(product);
    setIsVariantOpen(true);
  };

  // Handler 2: Tambah ke Keranjang dari Modal Varian
  const handleAddToCartFromModal = (newItem) => {
    const alreadyReserved = cart
      .filter((item) => item.productId === newItem.productId)
      .reduce((total, item) => total + item.qty, 0);
    if (alreadyReserved + newItem.qty > newItem.maxStock) {
      Swal.fire({ icon: 'warning', title: 'Stok Tidak Mencukupi', text: 'Jumlah pesanan melebihi stok tersedia.' });
      return;
    }
    setCart((prev) => mergeCartItem(prev, newItem));
  };

  // Handler 3: Update Qty di Modal Checkout
  const updateQty = (productId, variantPiece, delta) => {
    if (delta > 0) {
      const currentProductQty = cart
        .filter((item) => item.productId === productId)
        .reduce((total, item) => total + item.qty, 0);
      const maxStock = cart.find((item) => item.productId === productId)?.maxStock || 0;
      if (currentProductQty + delta > maxStock) {
        Swal.fire({ icon: 'warning', title: 'Stok Tidak Mencukupi' });
        return;
      }
    }
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId && item.variantPiece === variantPiece) {
            const newQty = item.qty + delta;
            return newQty > 0 ? { ...item, qty: newQty } : null;
          }
          return item;
        })
        .filter(Boolean)
    );
  };

  // Handler 4: Update Potongan Ayam di Modal Checkout
  const updateVariant = (productId, currentVariant, variantPiece) => {
    setCart((prev) => changeCartVariant(prev, productId, currentVariant, variantPiece));
  };

  const totalCartCount = cart.reduce((acc, item) => acc + item.qty, 0);

  return (
    <div className="min-h-screen bg-white flex flex-col font-sans relative">
      {/* Navbar Header */}
      <NavbarPublic cartCount={totalCartCount} onOpenCart={() => setIsCartOpen(true)} />
      
      {/* Main Content */}
      <main className="flex-1">
        <HeroSection />
        <RevealOnScroll>
          <DiscoverMenu products={products} loading={loading} onAddToCart={handleOpenVariant} variant="carousel" />
        </RevealOnScroll>
        <HomeExperience />
      </main>

      {/* Footer */}
      <FooterPublic />

      {/* Tombol Keranjang Melayang di Kanan Bawah */}
      <FloatingCart cart={cart} onClick={() => setIsCartOpen(true)} />

      {/* Modal 1: Pilih Potongan Ayam & Jumlah Porsi */}
      <VariantModal
        key={`${selectedProduct?.id || 'none'}-${isVariantOpen}`}
        isOpen={isVariantOpen}
        onClose={() => setIsVariantOpen(false)}
        product={selectedProduct}
        onAddToCart={handleAddToCartFromModal}
      />

      {/* Modal 2: Checkout Pre-Order Utama */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        updateQty={updateQty}
        updateVariant={updateVariant}
        clearCart={() => setCart([])}
      />
    </div>
  );
}