import { apiGet } from '@/lib/api';
import { startCheckoutAction } from '@/app/actions';

interface BillingStatus {
  configured: boolean;
  status: string;
  currentPeriodEnd: string | null;
}

const STATUS_LABEL: Record<string, string> = {
  TRIALING: 'Em avaliação',
  ACTIVE: 'Ativa',
  PAST_DUE: 'Pagamento em atraso',
  CANCELED: 'Cancelada',
};

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<{ success?: string; canceled?: string; error?: string }>;
}) {
  const sp = await searchParams;
  const status = await apiGet<BillingStatus>('/billing/status');
  const active = status.status === 'ACTIVE';

  return (
    <div className="grid" style={{ gap: 20, maxWidth: 560 }}>
      {sp.success ? <Banner ok>Subscrição ativada. Obrigado!</Banner> : null}
      {sp.canceled ? <Banner>Pagamento cancelado.</Banner> : null}
      {sp.error ? <Banner>Não foi possível iniciar o pagamento.</Banner> : null}

      <div className="card">
        <p className="label">Subscrição</p>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <span className="stat" style={{ fontSize: 22 }}>
            {STATUS_LABEL[status.status] ?? status.status}
          </span>
          <span className={`badge ${active ? 'ok' : 'off'}`}>{active ? 'OK' : '—'}</span>
        </div>
        {status.currentPeriodEnd ? (
          <p className="muted">
            Renova em {new Date(status.currentPeriodEnd).toLocaleDateString('pt-PT')}
          </p>
        ) : null}

        {!status.configured ? (
          <p className="muted" style={{ marginTop: 16 }}>
            A faturação está em modo de pré-visualização. Configure as chaves do Stripe
            (<code>STRIPE_SECRET_KEY</code>, <code>STRIPE_PRICE_ID</code>) no servidor para
            ativar pagamentos reais.
          </p>
        ) : (
          <form action={startCheckoutAction} style={{ marginTop: 16 }}>
            <button className="btn" type="submit">
              {active ? 'Gerir subscrição' : 'Subscrever'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

function Banner({ children, ok }: { children: React.ReactNode; ok?: boolean }) {
  return (
    <div
      className="card"
      style={{
        borderColor: ok ? 'var(--success)' : 'var(--danger)',
        color: ok ? 'var(--success)' : 'var(--danger)',
      }}
    >
      {children}
    </div>
  );
}
