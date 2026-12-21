# React + Vite

## Cetak nota kasir

Nota dicetak melalui dialog browser (`window.print()`); pilih printer termal USB/Bluetooth yang tersedia di sistem operasi. Lebar default 58 mm dapat diubah menjadi 80 mm melalui `VITE_RECEIPT_PAPER_WIDTH=80mm`. Nama usaha, alamat, dan kontak opsional dapat diatur dengan `VITE_STORE_NAME`, `VITE_STORE_ADDRESS`, dan `VITE_STORE_CONTACT`.

Pembayaran tunai meminta nominal uang diterima dan menghitung kembalian otomatis; nilainya disimpan bersama transaksi untuk cetak ulang. Nota transaksi lama yang belum memiliki data tersebut menandai nilainya sebagai “Belum dicatat”. QRIS menampilkan total sebagai nilai dibayar dan kembalian Rp0.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
