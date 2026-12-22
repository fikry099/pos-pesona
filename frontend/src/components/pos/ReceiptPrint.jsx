import { createPortal } from 'react-dom';
import './ReceiptPrint.css';

const currencyFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});
const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Makassar',
});

const formatCurrency = (value) => `Rp ${currencyFormatter.format(Number(value) || 0)}`;

const getAmountPaid = (transaction) => (
  transaction.amountPaid
  ?? transaction.paidAmount
  ?? transaction.cashReceived
  ?? (
    transaction.paymentMethod === 'QRIS' && transaction.paymentStatus === 'PAID'
      ? transaction.totalAmount
      : null
  )
);

const getChange = (transaction) => (
  transaction.change
  ?? transaction.changeAmount
  ?? (
    transaction.paymentMethod === 'QRIS' && transaction.paymentStatus === 'PAID'
      ? 0
      : null
  )
);

const optionalAmount = (transaction, keys) => {
  const value = keys.map((key) => transaction[key]).find((amount) => amount !== undefined && amount !== null);
  return Number.isFinite(Number(value)) && Number(value) > 0 ? Number(value) : null;
};

export default function ReceiptPrint({ transaction, paperWidth }) {
  if (!transaction) return null;

  const configuredWidth = paperWidth
    || (import.meta.env.VITE_RECEIPT_PAPER_WIDTH === '80mm' ? '80mm' : '58mm');
  const isWidePaper = configuredWidth === '80mm';
  const details = Array.isArray(transaction.details) ? transaction.details : [];
  const amountPaid = getAmountPaid(transaction);
  const change = getChange(transaction);
  const missingPaymentLabel = transaction.paymentStatus === 'PAID'
    ? 'Belum dicatat'
    : 'Belum lunas';
  const discount = optionalAmount(transaction, ['discountAmount', 'discount']);
  const tax = optionalAmount(transaction, ['taxAmount', 'tax']);
  const storeName = import.meta.env.VITE_STORE_NAME || 'Ayam Geprek Pesona';
  const storeAddress = import.meta.env.VITE_STORE_ADDRESS;
  const storeContact = import.meta.env.VITE_STORE_CONTACT;

  return createPortal(
    <article
      id="receipt-print-root"
      className={`receipt-print-root${isWidePaper ? ' receipt-paper-80' : ''}`}
      style={{ '--receipt-width': configuredWidth }}
      aria-hidden="true"
    >
      <header className="receipt-header">
        <img className="receipt-logo" src="/logo.png" alt="" />
        <h1>{storeName}</h1>
        {storeAddress && <p>{storeAddress}</p>}
        {storeContact && <p>{storeContact}</p>}
      </header>

      <div className="receipt-divider" />

      <dl className="receipt-metadata">
        <div><dt>No. Nota</dt><dd>{transaction.invoiceNo || '-'}</dd></div>
        <div>
          <dt>Tanggal</dt>
          <dd>
            {transaction.createdAt
              ? dateFormatter.format(new Date(transaction.createdAt))
              : '-'}
          </dd>
        </div>
        <div><dt>Kasir</dt><dd>{transaction.cashier?.name || transaction.cashierName || 'Kasir'}</dd></div>
        <div>
          <dt>Pembayaran</dt>
          <dd>{transaction.paymentMethod === 'CASH' ? 'Tunai' : transaction.paymentMethod || '-'}</dd>
        </div>
      </dl>

      <div className="receipt-divider" />

      <section className="receipt-items" aria-label="Daftar item">
        {details.map((item, index) => {
          const itemName = item.product?.name || item.name || 'Menu';
          const variant = item.variantPiece && !['Standard', 'Standar'].includes(item.variantPiece)
            ? ` - ${item.variantPiece}`
            : '';
          const subtotal = item.subtotal ?? (Number(item.price) * Number(item.qty));

          return (
            <div className="receipt-item" key={item.id || `${itemName}-${index}`}>
              <p className="receipt-item-name">{itemName}{variant}</p>
              <div className="receipt-item-detail">
                <span>{item.qty} x {formatCurrency(item.price)}</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
            </div>
          );
        })}
      </section>

      <div className="receipt-divider" />

      <dl className="receipt-totals">
        {discount !== null && (
          <div><dt>Diskon</dt><dd>-{formatCurrency(discount)}</dd></div>
        )}
        {tax !== null && (
          <div><dt>Pajak</dt><dd>{formatCurrency(tax)}</dd></div>
        )}
        <div className="receipt-total">
          <dt>Total</dt>
          <dd>{formatCurrency(transaction.totalAmount)}</dd>
        </div>
        <div>
          <dt>{transaction.paymentMethod === 'CASH' ? 'Tunai diterima' : 'Dibayar'}</dt>
          <dd>
            {amountPaid === null ? missingPaymentLabel : formatCurrency(amountPaid)}
          </dd>
        </div>
        <div>
          <dt>Kembalian</dt>
          <dd>
            {change === null ? missingPaymentLabel : formatCurrency(change)}
          </dd>
        </div>
      </dl>

      {transaction.status === 'CANCELLED' && (
        <p className="receipt-cancelled">TRANSAKSI DIBATALKAN</p>
      )}

      <div className="receipt-divider" />
      <footer className="receipt-footer">
        <p>Terima kasih atas kunjungan Anda!</p>
        <p>Selamat menikmati</p>
      </footer>
    </article>,
    document.body,
  );
}
