import { Outlet } from 'react-router';

export function RootLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-white/5 bg-bg-alt py-6 text-center text-sm text-muted">
        Designed por{' '}
        <a
          href="https://castilhosolutions.cloud"
          target="_blank"
          rel="noopener"
          className="text-primary hover:underline"
        >
          Castilho Solutions
        </a>
      </footer>
    </div>
  );
}
