import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NoteMe — Backoffice',
  description: 'NoteMe restaurant admin & billing',
};

// Apply the saved theme before paint to avoid a flash.
const themeScript = `
(function(){try{var t=localStorage.getItem('noteme-theme');
if(!t){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}
document.documentElement.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
