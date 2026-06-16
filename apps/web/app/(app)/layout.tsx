import { Nav } from '@/components/Nav';
import { ThemeToggle } from '@/components/ThemeToggle';
import { logoutAction } from '@/app/actions';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ maxWidth: 1100, margin: '0 auto', padding: '20px 16px' }}>
      <header
        className="row"
        style={{ justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}
      >
        <div className="row" style={{ gap: 16 }}>
          <strong style={{ fontSize: 20 }}>NoteMe</strong>
          <Nav />
        </div>
        <div className="row" style={{ gap: 8 }}>
          <ThemeToggle />
          <form action={logoutAction}>
            <button className="btn secondary" type="submit">
              Sair
            </button>
          </form>
        </div>
      </header>
      {children}
    </div>
  );
}
