import { apiGet } from '@/lib/api';
import { updateSettingsAction } from '@/app/actions';

interface Settings {
  name: string;
  location: string;
  nif: string;
  ivaDefault: number;
  currency: string;
  locale: string;
  cancelEnabledPos: boolean;
  cancelEnabledKds: boolean;
  cancelReasonRequired: boolean;
  kdsWarnSeconds: number;
  kdsDangerSeconds: number;
}

export default async function SettingsPage() {
  const s = await apiGet<Settings>('/admin/settings');

  return (
    <form action={updateSettingsAction} className="grid" style={{ gap: 20 }}>
      <div className="card grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px,1fr))' }}>
        <h3 style={{ gridColumn: '1 / -1', margin: 0 }}>Dados legais</h3>
        <Field label="Nome do restaurante" name="name" defaultValue={s.name} />
        <Field label="Localização" name="location" defaultValue={s.location} />
        <Field label="NIF" name="nif" defaultValue={s.nif} />
        <Field label="IVA por omissão (0–1)" name="ivaDefault" type="number" step="0.01" defaultValue={String(s.ivaDefault)} />
        <Field label="Moeda" name="currency" defaultValue={s.currency} />
        <Field label="Locale" name="locale" defaultValue={s.locale} />
      </div>

      <div className="card grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px,1fr))' }}>
        <h3 style={{ gridColumn: '1 / -1', margin: 0 }}>Operação</h3>
        <Toggle label="Cancelar no POS" name="cancelEnabledPos" defaultChecked={s.cancelEnabledPos} />
        <Toggle label="Cancelar no KDS" name="cancelEnabledKds" defaultChecked={s.cancelEnabledKds} />
        <Toggle label="Motivo obrigatório" name="cancelReasonRequired" defaultChecked={s.cancelReasonRequired} />
        <Field label="KDS aviso (s)" name="kdsWarnSeconds" type="number" defaultValue={String(s.kdsWarnSeconds)} />
        <Field label="KDS alerta (s)" name="kdsDangerSeconds" type="number" defaultValue={String(s.kdsDangerSeconds)} />
      </div>

      <button className="btn" type="submit" style={{ justifySelf: 'start' }}>
        Guardar
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  defaultValue,
  type = 'text',
  step,
}: {
  label: string;
  name: string;
  defaultValue: string;
  type?: string;
  step?: string;
}) {
  return (
    <div className="field">
      <label className="label" htmlFor={name}>
        {label}
      </label>
      <input className="input" id={name} name={name} type={type} step={step} defaultValue={defaultValue} />
    </div>
  );
}

function Toggle({
  label,
  name,
  defaultChecked,
}: {
  label: string;
  name: string;
  defaultChecked: boolean;
}) {
  return (
    <label className="row" style={{ gap: 10 }}>
      <input type="checkbox" name={name} defaultChecked={defaultChecked} />
      <span>{label}</span>
    </label>
  );
}
