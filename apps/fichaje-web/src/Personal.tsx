import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { FichajeHoyDto, Marcaje, SemanaFichajeDto } from '@yorga/contracts';
import { api, ErrorApi, sesion, ubicacion } from './api';
import { avisoActivo, ETIQUETA_ESTADO, ETIQUETA_MARCAJE, fechaCorta, fechaLarga, HECHO_MARCAJE, horaEnZona, horaDeMin, horasTexto, ORDEN_MARCAJES, textoAviso } from './dominio';
import { IcoAviso, IcoCheck, IcoHoy, IcoSalir, IcoSemana, IcoTienda, ICONO_MARCAJE } from './iconos';
import { Barra, iniciales, Marca } from './Marco';

type Vista = 'hoy' | 'semana';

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
    <main className="acceso">
      <form className="tarjeta acceso-tarjeta" onSubmit={enviar}>
        <div className="acceso-marca"><Marca /></div>
        <h1>Acceso</h1>
        <p className="suave">Entra con el mismo usuario del panel. En este móvil no tendrás que volver a entrar en 30 días.</p>
        {error && <p className="msg msg-error" role="alert">{error}</p>}
        <label>
          Correo
          <input type="email" autoComplete="username" inputMode="email" autoCapitalize="none" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Contraseña
          <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn-marca" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar'}</button>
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
    // El reloj corre cada 10 s; los datos (horas en curso, aviso de fin de turno) se refrescan cada 30 s.
    const reloj = setInterval(() => setAhora(new Date()), 10000);
    const datos = setInterval(() => {
      if (document.visibilityState === 'visible') cargar();
    }, 30000);
    return () => {
      clearInterval(reloj);
      clearInterval(datos);
    };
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
    <div className="app">
      <Barra>
        <button className="barra-boton" onClick={salir}>
          <IcoSalir /> Salir
        </button>
      </Barra>

      <main className="contenido">
        {vista === 'hoy' && (
          <>
            {!hoy ? (
              error ? <p className="msg msg-error" role="alert">{error}</p> : <p className="suave cargando">Cargando…</p>
            ) : (
              <>
                <section className="tarjeta hero">
                  <div className="quien">
                    <span className="avatar" aria-hidden="true">{iniciales(hoy.nombre)}</span>
                    <div className="quien-texto">
                      <strong>{hoy.nombre}</strong>
                      <span className="suave">{[hoy.empresa, hoy.centro].filter(Boolean).join(' · ')}</span>
                    </div>
                  </div>
                  <div className="hero-fila">
                    <div>
                      <p className="fecha">{fechaLarga(hoy.fecha)}</p>
                      <p className="reloj" aria-label="Hora de la tienda">{horaEnZona(ahora.toISOString(), hoy.zona)}</p>
                    </div>
                    <span className={`pill estado-${hoy.estado.toLowerCase()}`}>
                      <i className="punto" aria-hidden="true" />
                      {ETIQUETA_ESTADO[hoy.estado]}
                    </span>
                  </div>
                </section>

                {hoy.aviso && avisoActivo(hoy.aviso, ahora) && (
                  <p className="msg msg-aviso" role="status"><IcoAviso /><span>{textoAviso(hoy.aviso, ahora)}</span></p>
                )}
                {error && <p className="msg msg-error" role="alert">{error}</p>}
                {hecho && <p className="msg msg-ok" role="status"><IcoCheck /><span>{hecho}</span></p>}

                <div className="botones">
                  {ORDEN_MARCAJES.filter((m) => hoy.posibles.includes(m)).map((m) => {
                    const Ico = ICONO_MARCAJE[m];
                    return (
                      <button key={m} className={`marcaje marcaje-${m.toLowerCase()}`} disabled={ocupado !== null} onClick={() => marcar(m)}>
                        <Ico className="marcaje-ico" />
                        <span>{ocupado === m ? 'Fichando…' : ETIQUETA_MARCAJE[m]}</span>
                      </button>
                    );
                  })}
                </div>

                <section className="kpis">
                  <div className="kpi">
                    <span className="kpi-lbl">Hoy llevas</span>
                    <span className="kpi-val">{horasTexto(hoy.minutosHoy)}</span>
                  </div>
                  <div className="kpi">
                    <span className="kpi-lbl">Esta semana</span>
                    <span className="kpi-val">
                      {horasTexto(hoy.minutosSemana)} <small>de {horasTexto(hoy.minutosSemanaCorresponden)}</small>
                    </span>
                    <Progreso hecho={hoy.minutosSemana} total={hoy.minutosSemanaCorresponden} />
                  </div>
                </section>

                <section className="tarjeta lista">
                  <div className="fila">
                    <span className="fila-lbl">Turno de hoy</span>
                    <span className="fila-val">{hoy.turno ? <Turno t={hoy.turno} /> : hoy.excepcion ? `Sin turno · excepción: ${hoy.excepcion}` : 'Sin turno'}</span>
                  </div>
                  {hoy.aperturaHoy !== 'sin horario' && (
                    <div className="fila">
                      <span className="fila-lbl"><IcoTienda /> Tienda hoy</span>
                      <span className="fila-val">{hoy.aperturaHoy}</span>
                    </div>
                  )}
                </section>

                {hoy.fichajes.length > 0 && (
                  <section className="tarjeta lista">
                    <h2 className="lista-titulo">Fichajes de hoy</h2>
                    <ul aria-label="Fichajes de hoy">
                      {hoy.fichajes
                        .filter((f) => f.kind in ETIQUETA_MARCAJE)
                        .map((f) => {
                          const Ico = ICONO_MARCAJE[f.kind];
                          return (
                            <li key={f.id} className="fila">
                              <span className={`fila-lbl tipo-${f.kind.toLowerCase()}`}><Ico /> {ETIQUETA_MARCAJE[f.kind]}</span>
                              <span className="fila-val tabular">{horaEnZona(f.at, f.timeZone)}</span>
                            </li>
                          );
                        })}
                    </ul>
                  </section>
                )}
                {!hoy.control && <p className="suave pie">Tu tienda aún no tiene activado el control de jornada.</p>}
              </>
            )}
          </>
        )}

        {vista === 'semana' && <MiSemana hoy={hoy?.fecha} onError={tratar} />}
      </main>

      <nav className="pestanas" aria-label="Secciones">
        <button aria-current={vista === 'hoy'} onClick={() => setVista('hoy')}>
          <IcoHoy /> <span>Hoy</span>
        </button>
        <button aria-current={vista === 'semana'} onClick={() => setVista('semana')}>
          <IcoSemana /> <span>Mi semana</span>
        </button>
      </nav>
    </div>
  );
}

/** Turno en dos líneas: el horario y, debajo y en pequeño, el descanso. */
function Turno({ t }: { t: { inicio: number; fin: number; descansoMin: number; entradaHasta?: number } }) {
  // AUTO-49 · Franja flexible (oficinas): se entra dentro de la franja y el día acaba al cumplir las horas.
  if (t.entradaHasta != null) {
    const neto = t.fin - t.entradaHasta - t.descansoMin;
    return (
      <span className="turno">
        <span>{`Entrada ${horaDeMin(t.inicio)}–${horaDeMin(t.entradaHasta)}`}</span>
        <small>{horasTexto(neto)}{t.descansoMin > 0 ? ` · ${horasTexto(t.descansoMin)} de descanso` : ''}</small>
      </span>
    );
  }
  return (
    <span className="turno">
      <span>{`${horaDeMin(t.inicio)}–${horaDeMin(t.fin)}`}</span>
      {t.descansoMin > 0 && <small>{horasTexto(t.descansoMin)} de descanso</small>}
    </span>
  );
}

/** Barra de progreso de horas (verde al cumplir, nunca pasa del 100 %). */
function Progreso({ hecho, total }: { hecho: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((hecho / total) * 100)) : 0;
  return (
    <span className="progreso" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label="Horas de la semana">
      <i className={pct >= 100 ? 'lleno' : ''} style={{ width: `${pct}%` }} />
    </span>
  );
}

function MiSemana({ hoy, onError }: { hoy?: string; onError: (e: unknown) => void }) {
  const [semana, setSemana] = useState<SemanaFichajeDto | null>(null);
  useEffect(() => {
    api.semana().then(setSemana).catch(onError);
  }, [onError]);
  if (!semana) return <p className="suave cargando">Cargando…</p>;
  const total = semana.dias.reduce((s, d) => s + d.minutosTrabajados, 0);
  return (
    <>
      <section className="kpis">
        <div className="kpi kpi-ancho">
          <span className="kpi-lbl">Trabajado esta semana</span>
          <span className="kpi-val">
            {horasTexto(total)} <small>de {horasTexto(semana.minutosSemanaCorresponden)}</small>
          </span>
          <Progreso hecho={total} total={semana.minutosSemanaCorresponden} />
        </div>
      </section>
      <section className="tarjeta lista">
        <ul aria-label="Mi semana">
          {semana.dias.map((d) => (
            <li key={d.fecha} className={`fila dia${d.fecha === hoy ? ' dia-hoy' : ''}`}>
              <span className="dia-nombre">{fechaCorta(d.fecha)}</span>
              <span className="dia-turno">{d.turno ? <Turno t={d.turno} /> : <span className="suave">Libre</span>}</span>
              <span className="dia-horas tabular">{d.minutosTrabajados ? horasTexto(d.minutosTrabajados) : ''}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
