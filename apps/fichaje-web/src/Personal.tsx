import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { FichajeHoyDto, Marcaje, SemanaFichajeDto } from '@yorga/contracts';
import { api, ErrorApi, sesion, ubicacion } from './api';
import { avisoActivo, ETIQUETA_ESTADO, ETIQUETA_MARCAJE, fechaCorta, fechaLarga, HECHO_MARCAJE, horaEnZona, horasTexto, ORDEN_MARCAJES, esPin, textoAviso, textoTurno } from './dominio';

type Vista = 'hoy' | 'semana' | 'pin';

/** Entrar con el usuario del panel (una vez por móvil: la sesión dura 30 días). */
export function Entrar({ onDentro, motivo }: { onDentro: () => void; motivo?: string }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(motivo ?? '');
  const [ocupado, setOcupado] = useState(false);

  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    setError('');
    try {
      await api.entrar(email.trim(), password);
      onDentro();
    } catch (err) {
      const e2 = err as ErrorApi;
      setError(e2.status === 401 ? 'Correo o contraseña incorrectos.' : e2.message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <main className="pantalla centrada">
      <form className="tarjeta" onSubmit={enviar}>
        <h1>Fichar</h1>
        <p className="suave">Entra con el mismo usuario del panel. No tendrás que volver a entrar en este móvil durante 30 días.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <label>
          Correo
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Contraseña
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="principal" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
      </form>
    </main>
  );
}

/**
 * AUTO-46 · Pantalla única del móvil: estado, turno de hoy, horas del día y de la semana, solo los botones posibles
 * y el motivo cuando no deja fichar. La hora la pone el servidor.
 */
export function Personal({ onSalir }: { onSalir: (motivo?: string) => void }) {
  const [vista, setVista] = useState<Vista>('hoy');
  const [hoy, setHoy] = useState<FichajeHoyDto | null>(null);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState('');
  const [ocupado, setOcupado] = useState<Marcaje | null>(null);
  const [ahora, setAhora] = useState(new Date());

  const tratar = useCallback(
    (err: unknown) => {
      const e = err as ErrorApi;
      // 401: la sesión caducó → a entrar. 403: usuario desactivado o ficha de baja → a entrar, diciendo por qué.
      if (e.status === 401 || e.status === 403) {
        sesion.borrar();
        onSalir(e.status === 403 ? e.message : undefined);
        return;
      }
      setHecho('');
      setError(e.message);
    },
    [onSalir],
  );

  const cargar = useCallback(() => {
    api.hoy().then(setHoy).catch(tratar);
  }, [tratar]);

  useEffect(() => {
    cargar();
    // Refresca cada 30 s: horas en curso y aviso de fin de turno.
    const t = setInterval(() => {
      setAhora(new Date());
      if (document.visibilityState === 'visible') cargar();
    }, 30000);
    return () => clearInterval(t);
  }, [cargar]);

  const marcar = async (m: Marcaje) => {
    setOcupado(m);
    setError('');
    setHecho('');
    try {
      const geo = m === 'IN' || m === 'OUT' ? await ubicacion() : undefined;
      const r = await api.marcar(m, geo);
      setHoy(r);
      const ultimo = r.fichajes[r.fichajes.length - 1];
      setHecho(`${HECHO_MARCAJE[m]} a las ${ultimo ? horaEnZona(ultimo.at, ultimo.timeZone) : '—'}.`);
    } catch (err) {
      tratar(err);
    } finally {
      setOcupado(null);
    }
  };

  const salir = () => {
    sesion.borrar();
    onSalir();
  };

  return (
    <main className="pantalla">
      <header className="cabecera">
        <div>
          <strong>{hoy?.nombre ?? '…'}</strong>
          <span className="suave">{[hoy?.empresa, hoy?.centro].filter(Boolean).join(' · ')}</span>
        </div>
        <button className="enlace" onClick={salir}>Salir</button>
      </header>

      <nav className="pestanas" aria-label="Secciones">
        <button aria-current={vista === 'hoy'} onClick={() => setVista('hoy')}>Hoy</button>
        <button aria-current={vista === 'semana'} onClick={() => setVista('semana')}>Mi semana</button>
        <button aria-current={vista === 'pin'} onClick={() => setVista('pin')}>PIN de la tablet</button>
      </nav>

      {vista === 'hoy' && (
        <section>
          {!hoy ? (
            error ? <p className="error" role="alert">{error}</p> : <p className="suave">Cargando…</p>
          ) : (
            <>
              <p className="fecha">{fechaLarga(hoy.fecha)}</p>
              <p className={`estado estado-${hoy.estado.toLowerCase()}`}>{ETIQUETA_ESTADO[hoy.estado]}</p>

              {hoy.aviso && avisoActivo(hoy.aviso, ahora) && <p className="aviso" role="status">⏰ {textoAviso(hoy.aviso, ahora)}</p>}
              {error && <p className="error" role="alert">{error}</p>}
              {hecho && <p className="ok" role="status">✓ {hecho}</p>}

              <div className="botones">
                {ORDEN_MARCAJES.filter((m) => hoy.posibles.includes(m)).map((m) => (
                  <button key={m} className={`marcaje marcaje-${m.toLowerCase()}`} disabled={ocupado !== null} onClick={() => marcar(m)}>
                    {ocupado === m ? 'Fichando…' : ETIQUETA_MARCAJE[m]}
                  </button>
                ))}
              </div>

              <dl className="datos">
                <div>
                  <dt>Turno de hoy</dt>
                  <dd>{hoy.turno ? textoTurno(hoy.turno) : hoy.excepcion ? `Sin turno · excepción: ${hoy.excepcion}` : 'Sin turno'}</dd>
                </div>
                {hoy.aperturaHoy !== 'sin horario' && (
                  <div>
                    <dt>Tienda hoy</dt>
                    <dd>{hoy.aperturaHoy}</dd>
                  </div>
                )}
                <div>
                  <dt>Hoy llevas</dt>
                  <dd>{horasTexto(hoy.minutosHoy)}</dd>
                </div>
                <div>
                  <dt>Esta semana</dt>
                  <dd>
                    {horasTexto(hoy.minutosSemana)} <span className="suave">de {horasTexto(hoy.minutosSemanaCorresponden)}</span>
                  </dd>
                </div>
              </dl>

              {hoy.fichajes.length > 0 && (
                <ul className="lista" aria-label="Fichajes de hoy">
                  {hoy.fichajes
                    .filter((f) => f.kind in ETIQUETA_MARCAJE)
                    .map((f) => (
                      <li key={f.id}>
                        <span>{ETIQUETA_MARCAJE[f.kind]}</span>
                        <span>{horaEnZona(f.at, f.timeZone)}</span>
                      </li>
                    ))}
                </ul>
              )}
              {!hoy.control && <p className="suave pie">Tu tienda aún no tiene activado el control de jornada.</p>}
            </>
          )}
        </section>
      )}

      {vista === 'semana' && <MiSemana onError={tratar} />}
      {vista === 'pin' && <MiPin tienePin={hoy?.tienePin ?? false} onHecho={cargar} onError={tratar} />}
    </main>
  );
}

function MiSemana({ onError }: { onError: (e: unknown) => void }) {
  const [semana, setSemana] = useState<SemanaFichajeDto | null>(null);
  useEffect(() => {
    api.semana().then(setSemana).catch(onError);
  }, [onError]);
  if (!semana) return <p className="suave">Cargando…</p>;
  const total = semana.dias.reduce((s, d) => s + d.minutosTrabajados, 0);
  return (
    <section>
      <ul className="lista semana" aria-label="Mi semana">
        {semana.dias.map((d) => (
          <li key={d.fecha}>
            <span className="dia">{fechaCorta(d.fecha)}</span>
            <span>{d.turno ? textoTurno(d.turno) : <span className="suave">libre</span>}</span>
            <span className="suave">{d.minutosTrabajados ? horasTexto(d.minutosTrabajados) : ''}</span>
          </li>
        ))}
      </ul>
      <p className="pie">
        Trabajado: <strong>{horasTexto(total)}</strong> de {horasTexto(semana.minutosSemanaCorresponden)}
      </p>
    </section>
  );
}

function MiPin({ tienePin, onHecho, onError }: { tienePin: boolean; onHecho: () => void; onError: (e: unknown) => void }) {
  const [pin, setPin] = useState('');
  const [repite, setRepite] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const enviar = async (e: FormEvent) => {
    e.preventDefault();
    setMsg('');
    setError('');
    if (!esPin(pin)) return setError('El PIN tiene que tener entre 4 y 6 cifras.');
    if (pin !== repite) return setError('Los dos PIN no coinciden.');
    try {
      await api.ponerPin(pin);
      setPin('');
      setRepite('');
      setMsg('PIN guardado. Úsalo con tu número de empleado en la tablet de tu tienda.');
      onHecho();
    } catch (err) {
      const e2 = err as ErrorApi;
      if (e2.status === 400) setError(e2.message);
      else onError(err);
    }
  };
  return (
    <section>
      <form className="tarjeta" onSubmit={enviar}>
        <p className="suave">{tienePin ? 'Ya tienes PIN. Puedes cambiarlo aquí.' : 'Aún no tienes PIN para fichar en la tablet de la tienda.'}</p>
        {error && <p className="error" role="alert">{error}</p>}
        {msg && <p className="ok" role="status">✓ {msg}</p>}
        <label>
          Nuevo PIN (4 a 6 cifras)
          <input inputMode="numeric" autoComplete="off" type="password" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
        </label>
        <label>
          Repite el PIN
          <input inputMode="numeric" autoComplete="off" type="password" maxLength={6} value={repite} onChange={(e) => setRepite(e.target.value.replace(/\D/g, ''))} />
        </label>
        <button className="principal">Guardar PIN</button>
      </form>
    </section>
  );
}
