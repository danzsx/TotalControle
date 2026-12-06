import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

try {
  const savedTheme = localStorage.getItem('total_controle_theme');
  if (savedTheme === 'dark') {
    document.documentElement.classList.add('dark');
  }
} catch {
  // Ignore storage access errors in restricted environments
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

