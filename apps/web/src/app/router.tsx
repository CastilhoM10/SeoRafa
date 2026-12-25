import { createBrowserRouter, type RouteObject } from 'react-router';
import { RootLayout } from './RootLayout';
import { HomePage } from '@/pages/public/HomePage';
import { NotFoundPage } from '@/pages/public/NotFoundPage';

/** Dev-only pages (dropped from production builds by the `import.meta.env.DEV` check). */
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: '_ui',
        lazy: async () => ({
          Component: (await import('@/pages/dev/UiShowcasePage')).UiShowcasePage,
        }),
      },
    ]
  : [];

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      { index: true, element: <HomePage /> },
      ...devRoutes,
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
