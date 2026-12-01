import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './estilos.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Solo para poder instalarla en la pantalla de inicio: el service worker no guarda fichajes ni respuestas.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/fichar/sw.js', { scope: '/fichar/' }).catch(() => undefined);
}
