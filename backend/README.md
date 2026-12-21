# Backend POS Pesona

1. Copy `.env.example` to `.env`, then set the MySQL connection, a private `JWT_SECRET` with at least 32 characters, and the allowed frontend origin.
2. Apply schema changes with `npx prisma migrate deploy`.
3. Start the API with `npm run dev`.
4. To seed a fresh database, set `SEED_OWNER_PASSWORD` and `SEED_CASHIER_PASSWORD`, then run `npx prisma db seed`. Seeding clears existing POS data.

Product photos uploaded through owner menu management are limited to JPG, PNG, or WebP files up to 5 MB. Files are stored under `uploads/products`; keep that directory persistent and backed up in deployments. The database stores only each image's relative URL.

Deleting a menu from owner management is a soft delete: it disappears from the catalog, POS, stock lists, and forecast, while its transaction and stock history remains available for reports.

## Riwayat transaksi kasir

The cashier history page uses `GET /api/transactions/history` with server-side filters for invoice/customer search, status, order source, payment method, and date range. Pagination defaults to 20 rows and is capped at 100; date ranges use WITA and results are ordered newest first. The endpoint returns only summary fields, with database indexes for date ordering and the most common status/source filters.

The cashier sidebar uses `GET /api/transactions/pending-count` to refresh the number of unapproved landing-page orders without downloading the full transaction list. It is restricted to the `KASIR` role and indexed by order source and status.

Kasir dapat mengambil rincian untuk cetak ulang melalui `GET /api/transactions/:id/receipt`; endpoint ini juga dibatasi untuk role `KASIR`.

Checkout POS menyimpan nominal uang diterima dan kembalian untuk pembayaran tunai; nominal yang diterima tidak boleh kurang dari total transaksi. Pembayaran QRIS POS menyimpan total sebagai nilai dibayar dan kembalian nol. Terapkan migrasi Prisma terbaru sebelum menggunakan perubahan ini.

## Grafik dashboard keuangan owner

`GET /api/expenses/analytics/trend?days=7` mengembalikan tren harian omzet, HPP, pengeluaran, dan laba bersih dalam rentang 7, 30, atau 90 hari. Hari bisnis mengikuti zona waktu WITA. Omzet dan HPP hanya menghitung transaksi lunas yang tidak dibatalkan; rincian kategori biaya berasal dari pengeluaran yang dicatat di pembukuan. Pembelian pada modul Bahan & Resep belum otomatis dihitung sebagai pengeluaran.

## Prediksi stok menu

Owner can request a next-day menu-portion forecast from `GET /api/predictions/stock`. The endpoint returns the target date and estimates demand and restock needs for each menu in the Asia/Makassar timezone. Ridge regression requires at least 56 days of history and eight days with sales; a 14-day moving-average fallback is used when at least three sales days are available. With less data, the API reports insufficient history instead of inventing a forecast.

The suggested restock quantity only covers the next-day forecast demand shortfall against current menu stock. Supplier lead time and safety stock are not modeled yet. The initial seed does not create sales history and clears existing POS data, so use real transaction history or a separate development fixture to demonstrate forecasts.

### Additive forecast demo data

For a local demo database, add tagged completed sales with `npm run seed:forecast-demo` after setting `FORECAST_DEMO_DATA=true`. The script only accepts a local database host, refuses production mode, does not delete existing records, and will not add a second fixture if `DEMO-FORECAST-` transactions already exist. Demo sales are labeled `DEMO - Prediksi Stok`; they affect sales and financial reports but do not change current menu stock. The `component` category is excluded from generated sales.

## Bahan baku dan resep

Owner dapat mengelola bahan, mencatat pembelian/penerimaan, membuat resep per menu, menyesuaikan stok, dan melihat 100 mutasi terbaru melalui `/api/ingredients`. Endpoint ini hanya dapat diakses role `OWNER`. Setelah menambahkan migrasi, jalankan `npx prisma migrate deploy` sebelum memakai halaman owner **Bahan & Resep**.

Stok bahan disimpan terpisah dari `Product.stock`, yang tetap mewakili porsi menu siap jual. Satuan dasar bahan/resep adalah gram, mililiter, atau pcs; pembelian mendukung konversi kg ke g dan liter ke ml. Pembelian, perubahan stok, serta mutasinya dicatat dalam satu transaksi database.

Pemakaian resep hanya berlaku setelah resep diaktifkan. Bahan POS dikurangi saat checkout; bahan pre-order landing page dikurangi saat pesanan mulai diproses atau langsung diselesaikan. Jika stok bahan tidak cukup, perubahan status/transaksi dibatalkan agar stok tidak negatif. Pemakaian tidak dikembalikan ketika pesanan yang telah diproses dibatalkan; stok menu pre-order tetap mengikuti alur reservasi dan pengembalian yang sudah ada.

Biaya resep adalah estimasi berdasarkan rata-rata tertimbang biaya pembelian per satuan dasar. Fitur ini tidak mengubah `Product.cogs` maupun laporan keuangan yang memakai HPP menu saat ini. Pembelian dari halaman Bahan & Resep belum otomatis membuat pengeluaran kas di pembukuan.

## WhatsApp bot dan laporan Gemini

Konfigurasikan `FONNTE_TOKEN`, `FONNTE_WEBHOOK_SECRET`, `OWNER_WHATSAPP`, dan `GEMINI_API_KEY` pada `.env`. Fonnte mengirim webhook ke `POST /api/whatsapp/webhook` dengan `sender` dan `message`; sertakan secret sebagai header `x-fonnte-secret` atau query `secret` pada URL webhook. Endpoint menolak request jika secret belum dikonfigurasi atau tidak cocok, agar payload `sender` tidak dapat dipalsukan untuk mengakses data owner. Nomor owner mendapat jawaban berbasis transaksi selesai hari ini (WITA) dan inventori; pengirim lain hanya mendapat informasi katalog menu, harga, dan ketersediaan.

`POST /api/notifications/daily-brief` mengirim laporan harian ke `OWNER_WHATSAPP` dan memerlukan bearer token pengguna dengan role `OWNER`. Omzet hanya menjumlahkan transaksi berstatus `COMPLETED` dan pembayaran yang tidak `CANCELLED`. Stok menipis dihitung dari bahan baku aktif yang berada di bawah `minimumStock`.

Pesan owner yang jelas mencatat belanja bahan akan membuat catatan `Expense` dan `IngredientPurchase` dalam satu transaksi. Stok `Ingredient`, biaya rata-rata, dan mutasi `PURCHASE` hanya diperbarui jika bahan aktif, jumlah, dan satuan cocok; jumlah kg/liter dikonversi ke satuan dasar. Jika nominal tidak jelas, bot meminta klarifikasi tanpa menyimpan apa pun. Jika nominal jelas tetapi bahan/jumlah tidak dapat dicocokkan, pengeluaran tetap dicatat dan balasan menyebutkan bahwa stok tidak berubah. Pembelian dari chat owner ini masuk ke laporan pengeluaran.

### Fixture data bahan untuk demo lokal

Untuk database development yang inventori bahannya masih kosong, fixture opsional dapat ditambahkan dengan PowerShell:

```powershell
$env:INGREDIENT_DEMO_DATA = "true"
npm run seed:ingredient-demo
```

Fixture ini hanya menerima database lokal `pos_pesona`, bersifat idempoten, dan menolak berjalan jika data bahan/resep lain sudah ada. Catatan pembeliannya diberi label contoh, sehingga bukan bukti pembelian aktual. Takaran resep dibuat nonaktif sampai dikonfirmasi dengan dapur; aktifkan setelah jumlah per porsi benar.
