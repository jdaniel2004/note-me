import { apiGet } from '@/lib/api';
import { formatCents } from '@noteme/shared';

interface Analytics {
  from: string;
  to: string;
  revenueCents: number;
  ordersCount: number;
  itemsSold: number;
  paymentsByMethod: { method: string; amountCents: number }[];
  topProducts: { name: string; quantity: number }[];
}

function isoDate(d: string): string {
  return d.slice(0, 10);
}

export default async function Dashboard({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const sp = await searchParams;
  const qs = new URLSearchParams();
  if (sp.from) qs.set('from', new Date(sp.from).toISOString());
  if (sp.to) qs.set('to', new Date(`${sp.to}T23:59:59`).toISOString());
  const a = await apiGet<Analytics>(`/admin/analytics${qs.toString() ? `?${qs}` : ''}`);

  return (
    <div className="grid" style={{ gap: 20 }}>
      <form className="row" style={{ gap: 12, flexWrap: 'wrap' }}>
        <div className="field" style={{ margin: 0 }}>
          <label className="label">De</label>
          <input className="input" type="date" name="from" defaultValue={isoDate(a.from)} />
        </div>
        <div className="field" style={{ margin: 0 }}>
          <label className="label">Até</label>
          <input className="input" type="date" name="to" defaultValue={isoDate(a.to)} />
        </div>
        <button className="btn" type="submit" style={{ alignSelf: 'flex-end' }}>
          Aplicar
        </button>
      </form>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <Stat label="Receita" value={formatCents(a.revenueCents)} />
        <Stat label="Pedidos" value={String(a.ordersCount)} />
        <Stat label="Itens vendidos" value={String(a.itemsSold)} />
      </div>

      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <div className="card">
          <p className="label">Pagamentos por método</p>
          {a.paymentsByMethod.length === 0 ? (
            <p className="muted">Sem dados no período</p>
          ) : (
            <table>
              <tbody>
                {a.paymentsByMethod.map((p) => (
                  <tr key={p.method}>
                    <td>{p.method}</td>
                    <td style={{ textAlign: 'right' }}>{formatCents(p.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card">
          <p className="label">Produtos mais vendidos</p>
          {a.topProducts.length === 0 ? (
            <p className="muted">Sem dados no período</p>
          ) : (
            <table>
              <tbody>
                {a.topProducts.map((p) => (
                  <tr key={p.name}>
                    <td>{p.name}</td>
                    <td style={{ textAlign: 'right' }}>{p.quantity}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="label">{label}</p>
      <p className="stat">{value}</p>
    </div>
  );
}
