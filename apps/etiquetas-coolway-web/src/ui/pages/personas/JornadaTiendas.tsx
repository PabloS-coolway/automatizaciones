import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Col, Form, Row, Spinner, Table } from 'react-bootstrap';
import { Clipboard, PlusLg, Tablet, Trash } from 'react-bootstrap-icons';
import type { CenterDto, HorarioTiendaDto, TabletDto } from '@yorga/contracts';
import { jornadaGateway } from '../../composition';
import { DIAS_LARGOS, etiquetaZona, fechaCorta, horaDeMin, hoyEn, minDeHora, ZONAS_HABITUALES } from '../../../domain/jornada';

type TramoTexto = { abre: string; cierra: string };

/** Tramos de la API → texto de los inputs de hora. */
const aTexto = (h: HorarioTiendaDto): TramoTexto[][] => h.semanal.map((d) => d.tramos.map((t) => ({ abre: horaDeMin(t.abre), cierra: horaDeMin(t.cierra) })));

/** Texto de los inputs → tramos de la API (o el primer error). */
function aTramos(dias: TramoTexto[][]): { semanal: { diaSemana: number; tramos: { abre: number; cierra: number }[] }[] } | { error: string } {
  const semanal: { diaSemana: number; tramos: { abre: number; cierra: number }[] }[] = [];
  for (let i = 0; i < 7; i++) {
    const tramos: { abre: number; cierra: number }[] = [];
    for (const t of dias[i]) {
      const abre = minDeHora(t.abre);
      const cierra = t.cierra === '00:00' ? 1440 : minDeHora(t.cierra);
      if (abre == null || cierra == null) return { error: `El ${DIAS_LARGOS[i]} tiene una hora sin rellenar.` };
      tramos.push({ abre, cierra });
    }
    semanal.push({ diaSemana: i + 1, tramos });
  }
  return { semanal };
}

const textoTramos = (tramos: { abre: number; cierra: number }[]) => tramos.map((t) => `${horaDeMin(t.abre)}–${horaDeMin(t.cierra)}`).join(' y ');

/**
 * AUTO-46 · Horario de apertura, zona horaria, excepciones, control de jornada y tablets de cada tienda.
 * RRHH/Admin lo gestionan todo; el encargado de una tienda ve la suya y puede poner excepciones de apertura y tablets.
 */
export function JornadaTiendas({ centros, puedeGestionar, miCentroId }: { centros: CenterDto[]; puedeGestionar: boolean; miCentroId: number | null }) {
  const visibles = useMemo(() => (puedeGestionar ? centros : centros.filter((c) => c.id === miCentroId)), [centros, puedeGestionar, miCentroId]);
  const [centerId, setCenterId] = useState<number | null>(visibles[0]?.id ?? null);
  const [horario, setHorario] = useState<HorarioTiendaDto | null>(null);
  const [dias, setDias] = useState<TramoTexto[][]>([]);
  const [tablets, setTablets] = useState<TabletDto[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [enlace, setEnlace] = useState('');

  // Formularios
  const [zonaNueva, setZonaNueva] = useState('Atlantic/Canary');
  const [zonaDesde, setZonaDesde] = useState(hoyEn());
  const [exc, setExc] = useState({ fecha: '', cerrado: false, abre1: '', cierra1: '', abre2: '', cierra2: '', motivo: '' });
  const [nombreTablet, setNombreTablet] = useState('');

  const cargar = useCallback(() => {
    if (centerId == null) return;
    setCargando(true);
    Promise.all([jornadaGateway.horario(centerId), jornadaGateway.tablets()])
      .then(([h, t]) => {
        setHorario(h);
        setDias(aTexto(h));
        setTablets(t.filter((x) => x.centerId === centerId));
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setCargando(false));
  }, [centerId]);

  useEffect(() => cargar(), [cargar]);

  const hecho = (texto: string) => {
    setError('');
    setAviso(texto);
  };
  const fallo = (e: unknown) => {
    setAviso('');
    setError((e as Error).message);
  };

  if (visibles.length === 0) return <Alert variant="light" className="border">No tienes ninguna tienda a tu cargo.</Alert>;

  const cambiarTramo = (d: number, i: number, campo: keyof TramoTexto, valor: string) =>
    setDias((prev) => prev.map((tr, di) => (di !== d ? tr : tr.map((t, ti) => (ti === i ? { ...t, [campo]: valor } : t)))));
  const anadirTramo = (d: number) => setDias((prev) => prev.map((tr, di) => (di === d && tr.length < 2 ? [...tr, { abre: '', cierra: '' }] : tr)));
  const quitarTramo = (d: number, i: number) => setDias((prev) => prev.map((tr, di) => (di === d ? tr.filter((_, ti) => ti !== i) : tr)));

  const guardarHorario = () => {
    if (centerId == null) return;
    const r = aTramos(dias);
    if ('error' in r) return fallo(new Error(r.error));
    jornadaGateway
      .guardarHorario(centerId, r.semanal)
      .then((h) => {
        setHorario(h);
        setDias(aTexto(h));
        hecho('Horario de apertura guardado.');
      })
      .catch(fallo);
  };

  const cambiarZona = (e: FormEvent) => {
    e.preventDefault();
    if (centerId == null) return;
    jornadaGateway
      .cambiarZona(centerId, zonaNueva, zonaDesde)
      .then((r) => {
        hecho(
          `Zona cambiada a ${zonaNueva} desde el ${fechaCorta(r.desde)}. Los fichajes ya hechos conservan la hora con la que se ficharon.` +
            (r.turnosAfectados ? ` Hay ${r.turnosAfectados} turnos ya puestos desde esa fecha: mantienen su hora local en la zona nueva.` : ''),
        );
        cargar();
      })
      .catch(fallo);
  };

  const guardarExcepcion = (e: FormEvent) => {
    e.preventDefault();
    if (centerId == null) return;
    const tramos: { abre: number; cierra: number }[] = [];
    if (!exc.cerrado) {
      for (const [a, c] of [[exc.abre1, exc.cierra1], [exc.abre2, exc.cierra2]] as const) {
        if (!a && !c) continue;
        const abre = minDeHora(a);
        const cierra = c === '00:00' ? 1440 : minDeHora(c);
        if (abre == null || cierra == null) return fallo(new Error('Revisa las horas de la excepción.'));
        tramos.push({ abre, cierra });
      }
    }
    jornadaGateway
      .guardarExcepcion(centerId, { fecha: exc.fecha, cerrado: exc.cerrado, tramos, motivo: exc.motivo || null })
      .then((h) => {
        setHorario(h);
        setExc({ fecha: '', cerrado: false, abre1: '', cierra1: '', abre2: '', cierra2: '', motivo: '' });
        hecho('Excepción de apertura guardada.');
      })
      .catch(fallo);
  };

  const borrarExcepcion = (fecha: string) => {
    if (centerId == null) return;
    jornadaGateway.borrarExcepcion(centerId, fecha).then((h) => {
      setHorario(h);
      hecho('Excepción quitada.');
    }).catch(fallo);
  };

  const cambiarControl = (activo: boolean) => {
    if (centerId == null) return;
    jornadaGateway
      .controlTienda(centerId, activo)
      .then((r) => {
        hecho(
          activo
            ? r.sinTurnosEstaSemana.length
              ? `Control activado. ⚠ Estas personas no tienen turnos esta semana y no podrán fichar la entrada: ${r.sinTurnosEstaSemana.join(', ')}.`
              : 'Control de jornada activado para toda la tienda.'
            : 'Control de jornada desactivado: se ficha como antes.',
        );
        cargar();
      })
      .catch(fallo);
  };

  const crearTablet = (e: FormEvent) => {
    e.preventDefault();
    if (centerId == null) return;
    jornadaGateway
      .crearTablet(centerId, nombreTablet)
      .then((t) => {
        setEnlace(`${location.origin}${t.enlace}`);
        setNombreTablet('');
        hecho('');
        cargar();
      })
      .catch(fallo);
  };

  return (
    <div>
      {error && <Alert variant="danger" onClose={() => setError('')} dismissible>⚠ {error}</Alert>}
      {aviso && <Alert variant="success" onClose={() => setAviso('')} dismissible>{aviso}</Alert>}

      <Form.Group className="mb-3" style={{ maxWidth: 420 }} controlId="jornada-tienda">
        <Form.Label className="small text-secondary mb-1">Tienda</Form.Label>
        <Form.Select value={centerId ?? ''} onChange={(e) => { setCenterId(Number(e.target.value)); setEnlace(''); setAviso(''); }}>
          {visibles.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Form.Select>
      </Form.Group>

      {cargando || !horario ? (
        <Spinner animation="border" size="sm" />
      ) : (
        <Row className="g-4">
          <Col xs={12} xl={7}>
            <Card>
              <Card.Body>
                <Card.Title className="h6">Horario de apertura</Card.Title>
                <p className="small text-secondary">Hasta dos tramos por día (horario partido). Un día sin tramos = cerrado. Si la tienda no tiene ningún horario, no limita el fichaje.</p>
                <Table size="sm" className="align-middle mb-2">
                  <tbody>
                    {dias.map((tramos, d) => (
                      <tr key={d}>
                        <td className="text-capitalize" style={{ width: 110 }}>{DIAS_LARGOS[d]}</td>
                        <td>
                          {tramos.length === 0 && <span className="text-secondary small me-2">cerrada</span>}
                          {tramos.map((t, i) => (
                            <span key={i} className="d-inline-flex align-items-center gap-1 me-3 mb-1">
                              <Form.Control size="sm" type="time" value={t.abre} disabled={!puedeGestionar} onChange={(e) => cambiarTramo(d, i, 'abre', e.target.value)} aria-label={`Abre ${DIAS_LARGOS[d]}`} style={{ width: 110 }} />
                              –
                              <Form.Control size="sm" type="time" value={t.cierra} disabled={!puedeGestionar} onChange={(e) => cambiarTramo(d, i, 'cierra', e.target.value)} aria-label={`Cierra ${DIAS_LARGOS[d]}`} style={{ width: 110 }} />
                              {puedeGestionar && <Button size="sm" variant="link" className="text-danger p-0" onClick={() => quitarTramo(d, i)} aria-label="Quitar tramo"><Trash /></Button>}
                            </span>
                          ))}
                          {puedeGestionar && tramos.length < 2 && (
                            <Button size="sm" variant="link" className="p-0" onClick={() => anadirTramo(d)}><PlusLg /> tramo</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                {puedeGestionar && <Button className="btn-brand" size="sm" onClick={guardarHorario}>Guardar horario</Button>}
              </Card.Body>
            </Card>

            <Card className="mt-4">
              <Card.Body>
                <Card.Title className="h6">Excepciones de apertura</Card.Title>
                <p className="small text-secondary">Un horario distinto o el cierre en una fecha concreta (Black Friday, inventario, domingo de apertura). Manda sobre el horario semanal y sobre los festivos.</p>
                {horario.excepciones.length > 0 && (
                  <Table size="sm" className="align-middle">
                    <tbody>
                      {horario.excepciones.map((e) => (
                        <tr key={e.fecha}>
                          <td style={{ width: 90 }}>{fechaCorta(e.fecha)}</td>
                          <td>{e.cerrado ? <Badge bg="secondary">cerrada</Badge> : textoTramos(e.tramos)}</td>
                          <td className="text-secondary small">{e.motivo}</td>
                          <td className="text-end"><Button size="sm" variant="link" className="text-danger p-0" onClick={() => borrarExcepcion(e.fecha)} aria-label="Quitar excepción"><Trash /></Button></td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
                <Form onSubmit={guardarExcepcion} className="d-flex flex-wrap align-items-end gap-2">
                  <Form.Group><Form.Label className="small mb-0">Fecha</Form.Label><Form.Control size="sm" type="date" required value={exc.fecha} onChange={(e) => setExc({ ...exc, fecha: e.target.value })} /></Form.Group>
                  <Form.Check className="mb-1" type="checkbox" id="exc-cerrado" label="Cerrada" checked={exc.cerrado} onChange={(e) => setExc({ ...exc, cerrado: e.target.checked })} />
                  {!exc.cerrado && (
                    <>
                      <Form.Group><Form.Label className="small mb-0">Abre</Form.Label><Form.Control size="sm" type="time" value={exc.abre1} onChange={(e) => setExc({ ...exc, abre1: e.target.value })} /></Form.Group>
                      <Form.Group><Form.Label className="small mb-0">Cierra</Form.Label><Form.Control size="sm" type="time" value={exc.cierra1} onChange={(e) => setExc({ ...exc, cierra1: e.target.value })} /></Form.Group>
                      <Form.Group><Form.Label className="small mb-0">Abre (2.º)</Form.Label><Form.Control size="sm" type="time" value={exc.abre2} onChange={(e) => setExc({ ...exc, abre2: e.target.value })} /></Form.Group>
                      <Form.Group><Form.Label className="small mb-0">Cierra (2.º)</Form.Label><Form.Control size="sm" type="time" value={exc.cierra2} onChange={(e) => setExc({ ...exc, cierra2: e.target.value })} /></Form.Group>
                    </>
                  )}
                  <Form.Group className="flex-grow-1"><Form.Label className="small mb-0">Motivo</Form.Label><Form.Control size="sm" value={exc.motivo} placeholder="p. ej. Black Friday" onChange={(e) => setExc({ ...exc, motivo: e.target.value })} /></Form.Group>
                  <Button type="submit" size="sm" variant="outline-primary">Guardar excepción</Button>
                </Form>
              </Card.Body>
            </Card>
          </Col>

          <Col xs={12} xl={5}>
            <Card>
              <Card.Body>
                <Card.Title className="h6">Zona horaria</Card.Title>
                <p className="mb-2">
                  <strong>{horario.zona}</strong> <span className="text-secondary">({etiquetaZona(horario.zona)})</span>
                </p>
                <Table size="sm" className="small mb-3">
                  <thead><tr><th>Desde</th><th>Zona</th><th>Quién</th></tr></thead>
                  <tbody>
                    {horario.zonas.map((z) => (
                      <tr key={z.desde}><td>{z.desde === '2000-01-01' ? 'siempre' : fechaCorta(z.desde)}</td><td>{z.timeZone}</td><td className="text-secondary">{z.actorEmail === 'migracion-auto-46' ? 'inicial' : z.actorEmail}</td></tr>
                    ))}
                  </tbody>
                </Table>
                {puedeGestionar && (
                  <Form onSubmit={cambiarZona} className="d-flex flex-wrap align-items-end gap-2">
                    <Form.Group className="flex-grow-1"><Form.Label className="small mb-0">Nueva zona</Form.Label>
                      <Form.Select size="sm" value={zonaNueva} onChange={(e) => setZonaNueva(e.target.value)}>
                        {ZONAS_HABITUALES.map((z) => <option key={z.zona} value={z.zona}>{z.nombre}</option>)}
                      </Form.Select>
                    </Form.Group>
                    <Form.Group><Form.Label className="small mb-0">Vale desde</Form.Label><Form.Control size="sm" type="date" required value={zonaDesde} onChange={(e) => setZonaDesde(e.target.value)} /></Form.Group>
                    <Button type="submit" size="sm" variant="outline-primary">Cambiar zona</Button>
                  </Form>
                )}
                <p className="small text-secondary mt-2 mb-0">Cada fichaje guarda la zona con la que se hizo: cambiar la zona no altera las horas ya fichadas.</p>
              </Card.Body>
            </Card>

            <Card className="mt-4">
              <Card.Body>
                <Card.Title className="h6">Control de jornada</Card.Title>
                <Form.Check
                  type="switch"
                  id="control-tienda"
                  disabled={!puedeGestionar}
                  checked={horario.controlJornada}
                  onChange={(e) => cambiarControl(e.target.checked)}
                  label={horario.controlJornada ? 'Activado: se aplica el cuadrante, el horario y los límites al fichar' : 'Desactivado: se ficha como antes'}
                />
                <p className="small text-secondary mt-2 mb-0">Actívalo cuando la tienda tenga su cuadrante de la semana. Cada persona puede tener su propio ajuste en «Cuadrante».</p>
              </Card.Body>
            </Card>

            <Card className="mt-4">
              <Card.Body>
                <Card.Title className="h6"><Tablet className="me-1" />Tablets de fichaje</Card.Title>
                {enlace && (
                  <Alert variant="warning" className="small">
                    <strong>Abre este enlace en la tablet de la tienda.</strong> Solo se enseña ahora: si lo pierdes, desactiva la tablet y crea otra.
                    <div className="d-flex gap-2 mt-2">
                      <Form.Control size="sm" readOnly value={enlace} onFocus={(e) => e.currentTarget.select()} aria-label="Enlace de la tablet" />
                      <Button size="sm" variant="outline-secondary" onClick={() => navigator.clipboard?.writeText(enlace)} aria-label="Copiar enlace"><Clipboard /></Button>
                    </div>
                  </Alert>
                )}
                {tablets.length === 0 ? (
                  <p className="small text-secondary">Esta tienda aún no tiene tablets.</p>
                ) : (
                  <Table size="sm" className="small align-middle">
                    <tbody>
                      {tablets.map((t) => (
                        <tr key={t.id}>
                          <td>{t.nombre}</td>
                          <td>{t.activa ? <Badge bg="success">activa</Badge> : <Badge bg="secondary">desactivada</Badge>}</td>
                          <td className="text-secondary">{t.ultimoUso ? `último uso ${new Date(t.ultimoUso).toLocaleString('es-ES')}` : 'sin usar'}</td>
                          <td className="text-end">{t.activa && <Button size="sm" variant="outline-danger" onClick={() => jornadaGateway.desactivarTablet(t.id).then(() => { hecho(`Tablet «${t.nombre}» desactivada: ya no puede fichar.`); cargar(); }).catch(fallo)}>Desactivar</Button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </Table>
                )}
                <Form onSubmit={crearTablet} className="d-flex gap-2">
                  <Form.Control size="sm" placeholder="Nombre (p. ej. Caja 1)" value={nombreTablet} onChange={(e) => setNombreTablet(e.target.value)} />
                  <Button type="submit" size="sm" className="btn-brand text-nowrap">Activar tablet</Button>
                </Form>
              </Card.Body>
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
}
