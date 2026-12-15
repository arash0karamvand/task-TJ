import React from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource/vazirmatn/300.css';
import '@fontsource/vazirmatn/400.css';
import '@fontsource/vazirmatn/500.css';
import '@fontsource/vazirmatn/600.css';
import '@fontsource/vazirmatn/700.css';

import '@/shared/styles/tokens.css';
import '@/shared/styles/global.css';
import '@/shared/styles/ui.css';
import '@/shared/styles/layout.css';
import '@/shared/styles/pages.css';
import '@/shared/styles/workspace.css';

import Providers from '@/app/providers';
import App from '@/app/App';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <Providers>
      <App />
    </Providers>
  </React.StrictMode>,
);
