import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element #root not found');
document.documentElement.dataset.textSize ??= 'normal';
document.documentElement.dataset.theme = localStorage.getItem('fh.theme') ?? 'blue';

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
