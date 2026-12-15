import { useEffect, useRef, useState } from 'react';
import { Plus, Check, Search } from 'lucide-react';
import { getProductDescription, getProductImageUrl } from '../../utils/productImage';

export default function DiscoverMenu({ products = [], loading = false, onAddToCart, variant = 'grid' }) {
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [carouselOffset, setCarouselOffset] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const carouselOffsetRef = useRef(0);
  const carouselRef = useRef(null);

  // Ekstrak Kategori Unik
  const categories = ['ALL', ...new Set(products.map((p) => p.category).filter(Boolean))];

  // Filter Logic
  const filteredProducts = products.filter((p) => {
    const matchCategory = selectedCategory === 'ALL' || p.category === selectedCategory;
    const matchSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase());
    return matchCategory && matchSearch;
  });
  const displayedProducts = variant === 'carousel' ? products : filteredProducts;

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setPrefersReducedMotion(mediaQuery.matches);
    updatePreference();
    mediaQuery.addEventListener('change', updatePreference);
    return () => mediaQuery.removeEventListener('change', updatePreference);
  }, []);

  useEffect(() => {
    if (variant !== 'carousel') return undefined;

    const viewport = carouselRef.current?.parentElement;
    if (!viewport) return undefined;

    let previousWidth = viewport.getBoundingClientRect().width;
    const resizeObserver = new ResizeObserver((entries) => {
      const nextWidth = entries[0]?.contentRect.width;
      if (nextWidth === undefined || Math.abs(nextWidth - previousWidth) < 1) return;

      previousWidth = nextWidth;
      carouselOffsetRef.current = 0;
      setCarouselOffset(0);
    });

    resizeObserver.observe(viewport);
    return () => resizeObserver.disconnect();
  }, [displayedProducts.length, variant]);

  useEffect(() => {
    if (variant !== 'carousel' || carouselPaused || prefersReducedMotion || displayedProducts.length < 2) {
      return undefined;
    }

    let timer;
    const updateOffset = (offset) => {
      carouselOffsetRef.current = offset;
      setCarouselOffset(offset);
    };
    const scheduleNextStep = () => {
      timer = window.setTimeout(() => {
        const track = carouselRef.current;
        const group = track?.querySelector('.menu-marquee-group');
        const firstCard = group?.firstElementChild;
        if (!track || !group || !firstCard) return;

        const gap = Number.parseFloat(window.getComputedStyle(group).columnGap) || 0;
        const step = firstCard.getBoundingClientRect().width + gap;
        const loopWidth = group.getBoundingClientRect().width;
        const nextOffset = carouselOffsetRef.current + step;

        if (nextOffset >= loopWidth - 1) {
          updateOffset(loopWidth);
          timer = window.setTimeout(() => {
            updateOffset(0);
            scheduleNextStep();
          }, 650);
          return;
        }

        updateOffset(nextOffset);
        scheduleNextStep();
      }, 2400);
    };

    scheduleNextStep();
    return () => window.clearTimeout(timer);
  }, [carouselPaused, displayedProducts.length, prefersReducedMotion, variant]);

  const renderProductCard = (product, { carousel = false, duplicate = false } = {}) => (
    <div
      key={`${duplicate ? 'duplicate-' : ''}${product.id}`}
      className={`bg-white/95 backdrop-blur-md rounded-2xl border border-gray-100/90 ${
        carousel ? 'shadow-md' : 'shadow-xs'
      } hover:shadow-xl transition duration-300 flex justify-between group ${
        carousel ? 'flex-col p-4' : 'flex-row items-center gap-3 p-3 sm:flex-col sm:items-stretch sm:gap-0 sm:p-4'
      } ${
        carousel ? 'menu-marquee-card' : ''
      }`}
    >
      <div className={`${carousel ? '' : 'flex min-w-0 flex-1 items-center gap-3 sm:flex-col sm:items-stretch sm:gap-0'}`}>
        <div className={`${carousel ? 'h-40 w-full' : 'h-24 w-24 sm:h-48 sm:w-full'} shrink-0 rounded-xl overflow-hidden bg-orange-50 relative`}>
          <img
            src={getProductImageUrl(product)}
            alt={product.name}
            className="w-full h-full object-cover group-hover:scale-110 transition duration-500"
          />
          <span className="absolute top-2 left-2 max-w-[calc(100%-1rem)] truncate bg-white/90 backdrop-blur-md text-red-600 font-extrabold text-[9px] uppercase px-2 py-1 rounded-lg shadow-sm sm:top-2.5 sm:left-2.5 sm:text-[10px]">
            {product.category || 'Spesial'}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col sm:block">
          <h3 className="truncate font-extrabold text-gray-900 text-sm sm:text-base group-hover:text-red-600 transition">
            {product.name}
          </h3>
          <p className="text-[11px] text-gray-500 mt-1 line-clamp-1 sm:line-clamp-2 sm:text-xs">
            {getProductDescription(product)}
          </p>

          <div className={`flex items-center justify-between gap-2 ${
            carousel
              ? 'mt-auto pt-3 border-t border-gray-100 sm:mt-5'
              : 'mt-auto pt-2 sm:mt-5 sm:pt-3 sm:border-t sm:border-gray-100'
          }`}>
            <div className="min-w-0">
              <span className="hidden text-[10px] text-gray-400 sm:block">Harga Porsi</span>
              <span className="whitespace-nowrap text-sm font-black text-red-600 sm:text-base">
                Rp {product.price.toLocaleString('id-ID')}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onAddToCart(product)}
              disabled={product.stock <= 0}
              tabIndex={duplicate ? -1 : undefined}
              className={`shrink-0 rounded-xl font-bold text-xs flex items-center gap-1.5 transition ${
                carousel ? 'p-3' : 'p-2 sm:p-3'
              } ${
                product.stock > 0
                  ? 'bg-red-600 text-white hover:bg-red-700 shadow-md shadow-red-600/20'
                  : 'bg-gray-100 text-gray-400 cursor-not-allowed'
              }`}
            >
              <Plus className="w-4 h-4" />
              <span>Pesan</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <section
      id={variant === 'grid' ? 'menu-katalog' : undefined}
      className="relative py-12 bg-orange-50/40 overflow-clip"
    >
      {/* CSS Animasi Bergerak Halus Background */}
      <style>{`
        @keyframes floatingPattern {
          0% {
            background-position: 0px 0px;
          }
          50% {
            background-position: 100px 100px;
          }
          100% {
            background-position: 0px 0px;
          }
        }
        .animate-floating-pattern {
          animation: floatingPattern 40s ease-in-out infinite;
        }
      `}</style>

      {/* Pattern Overlay Logo Kepala Ayam Bergerak Animasi */}
      <div 
        className="absolute inset-0 opacity-[0.045] pointer-events-none z-0 animate-floating-pattern transform -rotate-12 scale-125"
        style={{
          backgroundImage: `url('/logo-kepala-ayam.png')`,
          backgroundRepeat: 'repeat',
          backgroundSize: '220px 220px'
        }}
      />

      <div className={`${variant === 'carousel' ? 'w-full' : 'max-w-7xl'} mx-auto px-4 sm:px-6 lg:px-8 space-y-8 relative z-10`}>
        
        {/* Section Header */}
        <div className="text-center max-w-xl mx-auto space-y-2">
          <span className="text-xs font-bold uppercase tracking-widest text-red-600 bg-red-50/90 backdrop-blur-sm px-3.5 py-1 rounded-full border border-red-100/80 shadow-2xs">
            Our Delicious Menu
          </span>
          <h2 className="text-3xl font-black text-gray-900">Discover Menu Favorit</h2>
          <p className="text-xs text-gray-500">Pilih menu santapan lezat untuk dipesan hari ini</p>
        </div>

        {loading ? (
          <div className="text-center py-20 text-gray-400">Memuat katalog menu...</div>
        ) : displayedProducts.length === 0 ? (
          <div className="text-center py-20 bg-white/90 backdrop-blur-md rounded-2xl border border-gray-100 text-gray-400 text-xs">
            Menu tidak ditemukan
          </div>
        ) : variant === 'carousel' ? (
          <div
            className="menu-marquee"
            role="region"
            aria-label="Menu favorit"
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
            onFocus={() => setCarouselPaused(true)}
            onBlur={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setCarouselPaused(false);
            }}
          >
            <div
              ref={carouselRef}
              className={`menu-marquee-track${displayedProducts.length < 2 || prefersReducedMotion ? ' menu-marquee-track-static' : ''}`}
              style={{ '--menu-marquee-offset': `${carouselOffset}px` }}
            >
              {(displayedProducts.length > 1 ? [false, true] : [false]).map((duplicate) => (
                <div
                  key={duplicate ? 'duplicate' : 'original'}
                  className="menu-marquee-group"
                  aria-hidden={duplicate}
                >
                  {displayedProducts.map((product) => renderProductCard(product, { carousel: true, duplicate }))}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 items-start">
            <div className="hidden lg:block space-y-4 bg-white/90 backdrop-blur-md p-5 rounded-2xl border border-gray-100 shadow-sm sticky top-24">
              <div className="relative">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                <input
                  type="search"
                  placeholder="Cari menu..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Cari menu"
                  className="w-full text-xs pl-9 pr-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="space-y-1">
                <p className="text-[11px] font-extrabold uppercase text-gray-400 px-3 mb-2">Kategori Menu</p>
                {categories.map((cat) => (
                  <button
                    key={cat}
                    onClick={() => setSelectedCategory(cat)}
                    className={`w-full text-left px-4 py-3 rounded-xl font-bold text-xs flex justify-between items-center transition duration-200 ${
                      selectedCategory === cat
                        ? 'bg-red-600 text-white shadow-md shadow-red-600/20'
                        : 'text-gray-600 hover:bg-orange-50 hover:text-red-600'
                    }`}
                  >
                    <span>{cat === 'ALL' ? 'Semua Menu' : cat}</span>
                    {selectedCategory === cat && <Check className="w-4 h-4" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-3">
              <div className="sticky top-20 z-30 -mx-4 space-y-3 border-y border-orange-100 bg-white/95 px-4 py-3 shadow-sm backdrop-blur-md sm:-mx-6 sm:px-6 lg:hidden">
                <div className="relative">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-3" />
                  <input
                    type="search"
                    placeholder="Cari menu..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    aria-label="Cari menu"
                    className="w-full rounded-xl border border-gray-200 bg-gray-50 py-2.5 pl-9 pr-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100"
                  />
                </div>

                <div className="menu-category-scroll flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter kategori menu">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={selectedCategory === cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`shrink-0 rounded-full border px-4 py-2 text-xs font-bold transition ${
                        selectedCategory === cat
                          ? 'border-red-600 bg-red-600 text-white shadow-sm'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-red-200 hover:text-red-600'
                      }`}
                    >
                      {cat === 'ALL' ? 'Semua' : cat}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-4 flex items-center justify-between px-1 pt-4 lg:pt-0">
                <h3 className="text-sm font-extrabold text-gray-900">
                  {searchQuery ? `Hasil untuk “${searchQuery}”` : 'Semua menu'}
                </h3>
                <span className="text-xs font-medium text-gray-500">{filteredProducts.length} menu</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredProducts.map((product) => renderProductCard(product))}
              </div>
            </div>
          </div>
        )}

      </div>
    </section>
  );
}