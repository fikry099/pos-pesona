const compactCurrency = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const fullCurrency = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 });
const dateLabel = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

const trendLines = [
  { key: 'revenue', label: 'Omzet', color: '#059669' },
  { key: 'costs', label: 'Biaya', color: '#f97316' },
  { key: 'netProfit', label: 'Laba bersih', color: '#7c3aed' },
];

const expenseCategoryLabels = {
  HPP: 'Modal HPP',
  OPERATIONAL: 'Operasional',
  BUMBU_TAMBAHAN: 'Bumbu & sembako',
  GAJI: 'Gaji',
  LAINNYA: 'Lain-lain',
};

const expenseCategoryColors = {
  HPP: '#f97316',
  OPERATIONAL: '#ef4444',
  BUMBU_TAMBAHAN: '#f59e0b',
  GAJI: '#8b5cf6',
  LAINNYA: '#64748b',
};

const getDateLabel = (date) => dateLabel.format(new Date(`${date}T00:00:00.000Z`));
const formatCurrency = (value) => `Rp ${fullCurrency.format(value)}`;

function TrendChart({ data }) {
  const hasActivity = data.some((day) => day.revenue || day.cogs || day.expenses);
  if (!hasActivity) {
    return (
      <div className="flex h-[260px] items-center justify-center rounded-2xl bg-slate-50 text-sm text-gray-400">
        Belum ada data keuangan pada periode ini
      </div>
    );
  }

  const values = data.flatMap((day) => [day.revenue, day.cogs + day.expenses, day.netProfit]);
  const rawMin = Math.min(0, ...values);
  const rawMax = Math.max(0, ...values);
  const range = rawMax - rawMin || 1;
  const minValue = rawMin < 0 ? rawMin - range * 0.08 : 0;
  const maxValue = rawMax + range * 0.08 || 1;
  const viewWidth = 720;
  const viewHeight = 270;
  const plot = { left: 68, right: 18, top: 20, bottom: 42 };
  const plotWidth = viewWidth - plot.left - plot.right;
  const plotHeight = viewHeight - plot.top - plot.bottom;
  const xFor = (index) => plot.left + (data.length === 1
    ? plotWidth / 2
    : (index / (data.length - 1)) * plotWidth);
  const yFor = (value) => plot.top
    + ((maxValue - value) / (maxValue - minValue)) * plotHeight;
  const labelStep = Math.max(1, Math.ceil(data.length / 7));
  const labelIndexes = data
    .map((_, index) => index)
    .filter((index) => index % labelStep === 0 || index === data.length - 1);
  const gridLines = Array.from({ length: 5 }, (_, index) => {
    const ratio = index / 4;
    return {
      y: plot.top + ratio * plotHeight,
      value: maxValue - ratio * (maxValue - minValue),
    };
  });

  return (
    <div className="overflow-x-auto">
      <svg
        viewBox={`0 0 ${viewWidth} ${viewHeight}`}
        role="img"
        aria-label="Grafik omzet, biaya, dan laba bersih harian"
        className="h-[260px] w-full min-w-[560px]"
      >
        {gridLines.map((line) => (
          <g key={line.y}>
            <line
              x1={plot.left}
              x2={viewWidth - plot.right}
              y1={line.y}
              y2={line.y}
              stroke={line.value <= 0 ? '#cbd5e1' : '#f1f5f9'}
              strokeDasharray={line.value <= 0 ? undefined : '4 5'}
            />
            <text
              x={plot.left - 10}
              y={line.y + 4}
              textAnchor="end"
              className="fill-gray-400"
              fontSize="10"
            >
              Rp {compactCurrency.format(line.value)}
            </text>
          </g>
        ))}

        {trendLines.map((line) => {
          const path = data.map((day, index) => {
            const value = line.key === 'costs' ? day.cogs + day.expenses : day[line.key];
            return `${index === 0 ? 'M' : 'L'} ${xFor(index)} ${yFor(value)}`;
          }).join(' ');

          return (
            <g key={line.key}>
              <path
                d={path}
                fill="none"
                stroke={line.color}
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {data.map((day, index) => {
                const value = line.key === 'costs' ? day.cogs + day.expenses : day[line.key];
                return (
                  <circle
                    key={`${line.key}-${day.date}`}
                    cx={xFor(index)}
                    cy={yFor(value)}
                    r="3.5"
                    fill="white"
                    stroke={line.color}
                    strokeWidth="2"
                  >
                    <title>{`${getDateLabel(day.date)} · ${line.label}: ${formatCurrency(value)}`}</title>
                  </circle>
                );
              })}
            </g>
          );
        })}

        {labelIndexes.map((index) => (
          <text
            key={data[index].date}
            x={xFor(index)}
            y={viewHeight - 12}
            textAnchor="middle"
            className="fill-gray-400"
            fontSize="10"
          >
            {getDateLabel(data[index].date)}
          </text>
        ))}
      </svg>
    </div>
  );
}

function ExpenseBreakdown({ items }) {
  const visibleItems = items.filter((item) => item.amount > 0);
  const total = visibleItems.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="flex flex-1 flex-col justify-center gap-6">
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl bg-slate-50 p-5 text-sm text-gray-500">
          Belum ada biaya tercatat pada periode ini.
        </div>
      ) : (
        <>
          <div>
            <p className="text-xs font-semibold text-gray-400">Total HPP dan pengeluaran</p>
            <p className="mt-1 text-2xl font-black tracking-tight text-gray-900">{formatCurrency(total)}</p>
          </div>

          <div
            role="img"
            aria-label={`Komposisi biaya, total ${formatCurrency(total)}`}
            className="flex h-4 overflow-hidden rounded-full bg-slate-100"
          >
            {visibleItems.map((item) => (
              <span
                key={item.category}
                title={`${expenseCategoryLabels[item.category] || item.category}: ${formatCurrency(item.amount)}`}
                style={{
                  width: `${(item.amount / total) * 100}%`,
                  backgroundColor: expenseCategoryColors[item.category] || '#94a3b8',
                }}
              />
            ))}
          </div>

          <div className="space-y-4">
            {visibleItems.map((item) => {
              const percentage = (item.amount / total) * 100;
              return (
                <div key={item.category} className="flex items-center justify-between gap-3 text-xs">
                  <span className="flex min-w-0 items-center gap-2 font-semibold text-gray-600">
                    <span
                      className="h-3 w-3 shrink-0 rounded-sm"
                      style={{ backgroundColor: expenseCategoryColors[item.category] || '#94a3b8' }}
                    />
                    <span className="truncate">{expenseCategoryLabels[item.category] || item.category}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block font-bold text-gray-800">{formatCurrency(item.amount)}</span>
                    <span className="text-[10px] text-gray-400">{percentage.toFixed(1)}% dari biaya</span>
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default function FinancialCharts({
  daily = [],
  expenseByCategory = [],
  days,
  loading,
  error,
  onDaysChange,
}) {
  return (
    <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
      <div className="space-y-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm xl:col-span-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-gray-900">Tren keuangan</h2>
            <p className="mt-1 text-xs text-gray-500">Omzet, biaya, dan laba bersih per hari</p>
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-gray-500">
            Periode
            <select
              value={days}
              onChange={(event) => onDaysChange(Number(event.target.value))}
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-2 text-xs font-bold text-gray-700 outline-none focus:border-red-400"
              aria-label="Pilih periode grafik keuangan"
            >
              <option value={7}>7 hari</option>
              <option value={30}>30 hari</option>
              <option value={90}>90 hari</option>
            </select>
          </label>
        </div>

        {error ? (
          <div role="alert" className="flex h-[260px] items-center justify-center rounded-2xl bg-red-50 px-4 text-center text-sm font-medium text-red-700">
            {error}
          </div>
        ) : loading ? (
          <div className="h-[260px] animate-pulse rounded-2xl bg-slate-50" />
        ) : (
          <TrendChart data={daily} />
        )}

        <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-gray-100 pt-4">
          {trendLines.map((line) => (
            <span key={line.key} className="flex items-center gap-2 text-xs font-semibold text-gray-500">
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: line.color }} />
              {line.label}
            </span>
          ))}
        </div>
        <p className="text-[11px] leading-relaxed text-gray-400">
          Biaya mencakup HPP menu dan pengeluaran yang dicatat di pembukuan. Pembelian bahan pada menu Bahan & Resep belum otomatis masuk ke pengeluaran ini.
        </p>
      </div>

      <div className="flex min-h-[360px] flex-col gap-4 rounded-3xl border border-gray-100 bg-white p-5 shadow-sm">
        <div>
          <h2 className="text-sm font-extrabold text-gray-900">Komposisi biaya</h2>
          <p className="mt-1 text-xs text-gray-500">HPP dan kategori pengeluaran pada periode terpilih</p>
        </div>
        {error ? (
          <div role="alert" className="flex h-48 items-center justify-center rounded-2xl bg-red-50 px-4 text-center text-sm font-medium text-red-700">
            Grafik komposisi biaya belum dapat dimuat.
          </div>
        ) : loading ? (
          <div className="flex h-48 animate-pulse items-center justify-center rounded-2xl bg-slate-50" />
        ) : (
          <ExpenseBreakdown items={expenseByCategory} />
        )}
      </div>
    </section>
  );
}
