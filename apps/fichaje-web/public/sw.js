/*
 * AUTO-46 · Service worker mínimo: solo para que la app se pueda instalar en la pantalla de inicio.
 * NO guarda fichajes en cola ni sirve respuestas de la API desde caché: fichar exige conexión y, sin red, la app lo
 * dice y no finge que ha fichado. Todas las peticiones van a la red.
 */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {
  /* red siempre: no se intercepta nada */
});
