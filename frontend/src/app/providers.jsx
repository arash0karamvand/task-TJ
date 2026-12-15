import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';

import AuthProvider from '@/features/auth/AuthContext';
import { ToastProvider } from '@/shared/ui/Toast';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 30_000,
    },
  },
});

// When the app is served from a sub-path (e.g. /takhtjamshid/ on XAMPP),
// Vite injects BASE_URL and React Router needs the same basename.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export default function Providers({ children }) {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={basename}>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
