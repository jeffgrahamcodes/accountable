import '@fontsource/instrument-sans/400.css';
import '@fontsource/instrument-sans/500.css';
import '@fontsource/instrument-sans/600.css';
import '@fontsource/instrument-sans/700.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/600.css';
import './styles/tokens.css';
import './styles/global.css';

import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { Toaster } from 'sonner';
import { forgetOnSessionEnd, makeQueryClient } from './api/queryClient';
import { App } from './App';

const queryClient = makeQueryClient();
forgetOnSessionEnd(queryClient);

// No <StrictMode>: Accountable always runs on Vite's dev server, where StrictMode
// renders every component twice. At full volume that doubled the time for a
// dropped card's totals to change on the board.
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <BrowserRouter>
      <App />
    </BrowserRouter>
    <Toaster position="bottom-right" duration={3500} />
  </QueryClientProvider>,
);
