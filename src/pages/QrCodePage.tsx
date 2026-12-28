import * as React from 'react';
import QRCode from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { useApp } from '@/context/AppContext';
import { listProducts, type ProductWithStock } from '@/db/repositories/catalogRepo';
import { formatMoney } from '@/lib/money';

export function QrCodePage() {
  const { db, shop } = useApp();
  const [products, setProducts] = React.useState<ProductWithStock[]>([]);
  const [selectedId, setSelectedId] = React.useState('');
  const [qrDataUrl, setQrDataUrl] = React.useState<string | null>(null);

  const currency = shop?.currency ?? 'PKR';

  React.useEffect(() => {
    if (!db || !shop) return;
    void listProducts(db, shop.id).then((list) => {
      setProducts(list);
      if (list[0]) setSelectedId((prev) => prev || list[0]!.id);
    });
  }, [db, shop]);

  const selected = products.find((p) => p.id === selectedId) ?? null;

  React.useEffect(() => {
    if (!selected) {
      setQrDataUrl(null);
      return;
    }
    const payload = selected.barcode || selected.sku;
    void QRCode.toDataURL(payload, { width: 260, margin: 2 }).then(setQrDataUrl);
  }, [selected]);

  const handleDownload = () => {
    if (!qrDataUrl || !selected) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `qr-${selected.sku}.png`;
    a.click();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold text-[var(--text-primary)]">QR Codes</h1>
        <p className="text-sm text-[var(--text-secondary)]">
          Generate, export, and print real QR code labels for products in your catalog.
        </p>
      </div>

      {products.length === 0 ? (
        <Card className="p-10 text-center text-sm text-[var(--text-secondary)]">
          Add products first in the Products module to generate QR labels.
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-5 p-4 space-y-2 max-h-[460px] overflow-y-auto">
            {products.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedId(p.id)}
                className={`w-full rounded-xl p-3 text-left transition cursor-pointer ${
                  p.id === selectedId
                    ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                    : 'clay-raised hover:bg-[var(--surface)]'
                }`}
              >
                <div className="text-xs font-semibold">{p.name}</div>
                <div className="text-[10px] font-mono opacity-80">{p.sku}</div>
              </button>
            ))}
          </Card>

          <Card className="lg:col-span-7 p-6 flex flex-col items-center justify-center text-center space-y-4">
            {qrDataUrl && selected && (
              <>
                <div className="rounded-2xl bg-white p-4 shadow-sm border border-[var(--border)]">
                  <img src={qrDataUrl} alt={`QR code for ${selected.name}`} className="h-52 w-52" />
                </div>
                <div>
                  <div className="text-base font-semibold">{selected.name}</div>
                  <div className="text-xs font-mono text-[var(--text-secondary)]">
                    Code: {selected.barcode || selected.sku}
                  </div>
                  <div className="text-sm font-semibold text-[var(--accent)] mt-1">
                    {formatMoney(Number(selected.selling_price_minor), currency)}
                  </div>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={handleDownload}>
                    <Download className="h-4 w-4" />
                    Export PNG
                  </Button>
                  <Button variant="primary" onClick={() => window.print()}>
                    <Printer className="h-4 w-4" />
                    Print Label
                  </Button>
                </div>
              </>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
