import { useState } from 'react';
import { sesion } from './api';
import { Entrar, Personal } from './Personal';
import { Tablet } from './Tablet';

/** `/fichar/tablet` → fichadero de tienda; el resto → app del móvil de cada trabajador. */
export function App({ ruta = location.pathname }: { ruta?: string }) {
  const esTablet = /\/fichar\/tablet\/?$/.test(ruta);
  const [dentro, setDentro] = useState(Boolean(sesion.token()));
  const [motivo, setMotivo] = useState<string | undefined>();
  if (esTablet) return <Tablet />;
  if (!dentro) return <Entrar motivo={motivo} onDentro={() => { setMotivo(undefined); setDentro(true); }} />;
  return <Personal onSalir={(m) => { setMotivo(m); setDentro(false); }} />;
}
