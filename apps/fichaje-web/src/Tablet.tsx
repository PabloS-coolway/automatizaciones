import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Marcaje, TabletEstadoDto, TabletIdentificadoDto } from '@yorga/contracts';
import { api, ErrorApi, tablet } from './api';
import { ETIQUETA_ESTADO, ETIQUETA_MARCAJE, HECHO_MARCAJE, ORDEN_MARCAJES, secretoDeHash } from './dominio';

/** Segundos que se enseña la confirmación antes de volver al inicio, y de inactividad antes de limpiar. */
export const SEGUNDOS_CONFIRMACION = 4;
export const SEGUNDOS_INACTIVIDAD = 25;

type Paso = { tipo: 'teclear' } | { tipo: 'elegir'; quien: TabletIdentificadoDto } | { tipo: 'hecho'; texto: string };

/**
 * AUTO-46 · Fichadero de tienda. Se activa una vez con el enlace que da el panel (`/fichar/tablet#secreto`); el
 * secreto se queda en la tablet y se borra de la barra de direcciones. Nadie queda con la sesión abierta: cada
 * trabajador de ESTA tienda teclea su número y su PIN, elige qué ficha y la tablet vuelve sola al inicio.
 */
export function Tablet() {
  const [estado, setEstado] = useState<TabletEstadoDto | null>(null);
  const [errorTablet, setErrorTablet] = useState('');
  const [paso, setPaso] = useState<Paso>({ tipo: 'teclear' });
  const [codigo, setCodigo] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout>>();

  const reiniciar = useCallback(() => {
    setPaso({ tipo: 'teclear' });
    setCodigo('');
    setPin('');
    setError('');
  }, []);

  /** Vuelve al inicio tras `segundos` sin hacer nada (o tras la confirmación). */
  const programar = useCallback(
    (segundos: number) => {
      clearTimeout(temporizador.current);
      temporizador.current = setTimeout(reiniciar, segundos * 1000);
    },
    [reiniciar],
  );

  useEffect(() => {
    // Activación: el secreto llega en el # del enlace; se guarda y se quita de la URL.
    const nuevo = secretoDeHash(location.hash);
    if (nuevo) {
      tablet.guardar(nuevo);
      history.replaceState(null, '', location.pathname);
    }
    if (!tablet.secreto()) {
      setErrorTablet('Esta tablet no está activada. Ábrela con el enlace que te da RRHH o el encargado desde el panel.');
      return;
    }
    api
      .tabletEstado()
      .then(setEstado)
      .catch((e: ErrorApi) => setErrorTablet(e.status === 401 ? 'Esta tablet está desactivada. Pide al encargado un enlace nuevo.' : e.message));
    return () => clearTimeout(temporizador.current);
  }, []);

  const identificar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    setError('');
    try {
      const quien = await api.tabletIdentificar(codigo.trim(), pin);
      setPaso({ tipo: 'elegir', quien });
      programar(SEGUNDOS_INACTIVIDAD);
    } catch (err) {
      setError((err as ErrorApi).message);
      setPin('');
      programar(SEGUNDOS_INACTIVIDAD);
    } finally {
      setOcupado(false);
    }
  };

  const fichar = async (m: Marcaje) => {
    setOcupado(true);
    setError('');
    try {
      const r = await api.tabletFichar(codigo.trim(), pin, m);
      setPaso({ tipo: 'hecho', texto: `${r.nombre}: ${HECHO_MARCAJE[m].toLowerCase()} a las ${r.hora}.` });
      setCodigo('');
      setPin('');
      programar(SEGUNDOS_CONFIRMACION);
    } catch (err) {
      setError((err as ErrorApi).message);
      programar(SEGUNDOS_INACTIVIDAD);
    } finally {
      setOcupado(false);
    }
  };

  if (errorTablet) {
    return (
      <main className="pantalla centrada tablet">
        <div className="tarjeta"><h1>Fichar</h1><p className="error" role="alert">{errorTablet}</p></div>
      </main>
    );
  }

  return (
    <main className="pantalla centrada tablet" onPointerDown={() => paso.tipo !== 'hecho' && programar(SEGUNDOS_INACTIVIDAD)}>
      <div className="tarjeta">
        <h1>Fichar</h1>
        <p className="suave">{estado ? estado.centro : 'Cargando…'}</p>

        {paso.tipo === 'hecho' && <p className="ok grande" role="status">✓ {paso.texto}</p>}

        {paso.tipo === 'teclear' && (
          <form onSubmit={identificar}>
            {error && <p className="error" role="alert">{error}</p>}
            <label>
              Número de empleado
              <input inputMode="numeric" autoComplete="off" required value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\s/g, ''))} />
            </label>
            <label>
              PIN
              <input inputMode="numeric" type="password" autoComplete="off" required maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
            </label>
            <button className="principal" disabled={ocupado}>{ocupado ? 'Comprobando…' : 'Continuar'}</button>
          </form>
        )}

        {paso.tipo === 'elegir' && (
          <div>
            <p>
              Hola, <strong>{paso.quien.nombre}</strong> · <span className="suave">{ETIQUETA_ESTADO[paso.quien.estado]}</span>
            </p>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="botones">
              {ORDEN_MARCAJES.filter((m) => paso.quien.posibles.includes(m)).map((m) => (
                <button key={m} className={`marcaje marcaje-${m.toLowerCase()}`} disabled={ocupado} onClick={() => fichar(m)}>
                  {ETIQUETA_MARCAJE[m]}
                </button>
              ))}
            </div>
            <button className="enlace" onClick={reiniciar}>No soy yo / cancelar</button>
          </div>
        )}
      </div>
    </main>
  );
}
