import { apiGet } from '@/lib/api';
import { createUserAction, setUserActiveAction } from '@/app/actions';

interface User {
  id: string;
  name: string;
  email: string;
  active: boolean;
  roleId: string | null;
  role: string | null;
}
interface Role {
  id: string;
  name: string;
  permissions: { key: string }[];
}

export default async function UsersPage() {
  const [users, roles] = await Promise.all([
    apiGet<User[]>('/admin/users'),
    apiGet<Role[]>('/admin/roles'),
  ]);

  return (
    <div className="grid" style={{ gap: 20 }}>
      <div className="card">
        <p className="label">Utilizadores</p>
        <table>
          <thead>
            <tr>
              <th>Nome</th>
              <th>Email</th>
              <th>Função</th>
              <th>Estado</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td>
                <td className="muted">{u.email}</td>
                <td>{u.role ?? '—'}</td>
                <td>
                  <span className={`badge ${u.active ? 'ok' : 'off'}`}>
                    {u.active ? 'Ativo' : 'Inativo'}
                  </span>
                </td>
                <td style={{ textAlign: 'right' }}>
                  <form action={setUserActiveAction}>
                    <input type="hidden" name="userId" value={u.id} />
                    <input type="hidden" name="active" value={u.active ? 'false' : 'true'} />
                    <button className="btn secondary" type="submit">
                      {u.active ? 'Desativar' : 'Ativar'}
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card">
        <p className="label">Novo utilizador</p>
        <form
          action={createUserAction}
          className="grid"
          style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px,1fr))', alignItems: 'end' }}
        >
          <div className="field">
            <label className="label">Nome</label>
            <input className="input" name="name" required />
          </div>
          <div className="field">
            <label className="label">Email</label>
            <input className="input" name="email" type="email" required />
          </div>
          <div className="field">
            <label className="label">Palavra-passe</label>
            <input className="input" name="password" type="password" minLength={6} required />
          </div>
          <div className="field">
            <label className="label">Função</label>
            <select className="select" name="roleId" defaultValue="">
              <option value="">— sem função —</option>
              {roles.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          <button className="btn" type="submit">
            Criar
          </button>
        </form>
      </div>
    </div>
  );
}
