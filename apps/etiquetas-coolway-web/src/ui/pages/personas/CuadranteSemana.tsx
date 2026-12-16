import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Badge, Button, ButtonGroup, Form, Modal, Spinner, Table } from 'react-bootstrap';
import { CalendarCheck, ChevronLeft, ChevronRight, Copy, Key, ShieldExclamation } from 'react-bootstrap-icons';
import type { CenterDto, CuadranteDto, RrhhRole, TurnoDto } from '@yorga/contracts';
import { jornadaGateway } from '../../composition';
import { HorarioHabitualModal } from './HorarioHabitualModal';
import { DIAS_CORTOS, diasDeSemana, fechaCorta, horaDeMin, horasTexto, hoyEn, lunesDe, netoTurno, sumarDias, textoTurno, turnoDeHoras } from '../../../domain/jornada';

type Persona = CuadranteDto['personas'][number];
type Edicion = { persona: Persona; fecha: string; entrada: string; salida: string; descanso: string; motivos: string[] };

/**
 * AUTO-46 · Cuadrante semanal: el encargado pone el turno de cada persona de su equipo para cada día (o libre).
 * Al guardar, la API comprueba apertura de la tienda, horas del contrato, convenio y descanso; si no cabe, se enseña
 * el motivo en la propia celda. Los días pasados no se tocan (eso lo corrige RRHH sobre los fichajes).
 */
export function CuadranteSemana({ centros, rol, miId }: { centros: CenterDto[]; rol: RrhhRole; miId: number }) {
  const gestiona = rol === 'RRHH' || rol === 'ADMIN';
  const [lunes, setLunes] = useState(lunesDe(hoyEn()));
  const [centro, setCentro] = useState<number | undefined>(undefined);
  const [datos, setDatos] = useState<CuadranteDto | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [edicion, setEdicion] = useState<Edicion | null>(null);
  const [excepcion, setExcepcion] = useState<{ persona: Persona; fecha: string; motivo: string } | null>(null);
  const [pin, setPin] = useState<{ persona: Persona; pin: string } | null>(null);
  // AUTO-49 · Horario habitual de la persona (oficinas: cubre los días sin turno).
  const [habitual, setHabitual] = useState<Persona | null>(null);
  const hoy = hoyEn();
  const dias = diasDeSemana(lunes);

  const cargar = useCallback(() => {
    setCargando(true);
    jornadaGateway
      .cuadrante(lunes, centro)
      .then(setDatos)
      .catch((e) => setError((e as Error).message))
      .finally(() => setCargando(false));
  }, [lunes, centro]);

  useEffect(() => cargar(), [cargar]);

  const editable = (p: Persona, fecha: string) => fecha >= hoy && (gestiona || (rol === 'MANAGER' && p.employeeId !== miId));
  const fallo = (e: unknown) => { setAviso(''); setError((e as Error).message); };
  const hecho = (t: string) => { setError(''); setAviso(t); };

  const abrirCelda = (p: Persona, fecha: string, t: TurnoDto | undefined) => {
    if (!editable(p, fecha)) return;
    setEdicion({ persona: p, fecha, entrada: t ? horaDeMin(t.inicio) : '', salida: t ? horaDeMin(t.fin) : '', descanso: t ? String(t.descansoMin) : '0', motivos: [] });
  };

  const guardarCelda = (e: FormEvent, libre = false) => {
    e.preventDefault();
    if (!edicion) return;
    const turno = libre ? null : turnoDeHoras(edicion.entrada, edicion.salida, Number(edicion.descanso || 0));
    if (!libre && !turno) return setEdicion({ ...edicion, motivos: ['Pon la hora de entrada, la de salida y los minutos de descanso.'] });
    jornadaGateway
      .guardarTurno(edicion.persona.employeeId, edicion.fecha, turno)
      .then((r) => {
        if (!r.ok) return setEdicion({ ...edicion, motivos: r.motivos });
        setEdicion(null);
        cargar();
      })
      .catch((err) => setEdicion({ ...edicion, motivos: [(err as Error).message] }));
  };

  const copiar = () => {
    jornadaGateway
      .copiarSemana(lunes)
      .then((r) => {
        const no = r.noCopiados.map((n) => `${n.nombre} el ${fechaCorta(n.fecha)}: ${n.motivos.join(' ')}`);
        hecho(`Copiados ${r.copiados} turnos a la semana del ${fechaCorta(sumarDias(lunes, 7))}.${no.length ? ` No copiados: ${no.join(' · ')}` : ''}`);
        setLunes(sumarDias(lunes, 7));
      })
      .catch(fallo);
  };

  const cambiarControl = (p: Persona, valor: string) => {
    const activo = valor === 'hereda' ? null : valor === 'si';
    jornadaGateway
      .controlPersona(p.employeeId, activo)
      .then((r) => {
        hecho(r.sinTurnosEstaSemana.length ? `Control activado para ${p.nombre}. ⚠ No tiene turnos esta semana: no podrá fichar la entrada hasta que se los pongas.` : `Control de jornada de ${p.nombre} actualizado.`);
        cargar();
      })
      .catch(fallo);
  };

  return (
    <div>
      {error && <Alert variant="danger" onClose={() => setError('')} dismissible>⚠ {error}</Alert>}
      {aviso && <Alert variant="success" onClose={() => setAviso('')} dismissible>{aviso}</Alert>}

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <ButtonGroup size="sm">
          <Button variant="outline-secondary" onClick={() => setLunes(sumarDias(lunes, -7))} aria-label="Semana anterior"><ChevronLeft /></Button>
          <Button variant="outline-secondary" onClick={() => setLunes(lunesDe(hoy))}>Esta semana</Button>
          <Button variant="outline-secondary" onClick={() => setLunes(sumarDias(lunes, 7))} aria-label="Semana siguiente"><ChevronRight /></Button>
        </ButtonGroup>
        <strong className="ms-1">Semana del {fechaCorta(lunes)} al {fechaCorta(sumarDias(lunes, 6))}</strong>
        <Form.Select size="sm" style={{ maxWidth: 260 }} value={centro ?? ''} onChange={(e) => setCentro(e.target.value ? Number(e.target.value) : undefined)} aria-label="Tienda">
          <option value="">Todas las tiendas y oficinas</option>
          {centros.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Form.Select>
        {(gestiona || rol === 'MANAGER') && (
          <Button size="sm" variant="outline-primary" className="ms-auto" onClick={copiar} title="Copia los turnos de esta semana a la siguiente (los días que ya tengan turno no se tocan)">
            <Copy className="me-1" />Copiar a la semana siguiente
          </Button>
        )}
      </div>

      {cargando || !datos ? (
        <Spinner animation="border" size="sm" />
      ) : datos.personas.length === 0 ? (
        <Alert variant="light" className="border">No hay nadie en este cuadrante.</Alert>
      ) : (
        <div className="table-responsive">
          <Table bordered size="sm" className="align-middle cuadrante">
            <thead>
              <tr className="small">
                <th style={{ minWidth: 180 }}>Persona</th>
                {dias.map((d, i) => <th key={d} className={`text-center ${d === hoy ? 'table-primary' : ''}`}>{DIAS_CORTOS[i]} {fechaCorta(d)}</th>)}
                <th className="text-center text-nowrap">Semana</th>
                {gestiona && <th className="text-center" style={{ minWidth: 170 }}>Control</th>}
              </tr>
            </thead>
            <tbody>
              {datos.personas.map((p) => {
                // AUTO-49 · Los días sin turno cubiertos por el horario habitual también cuentan en la semana.
                const total = [...p.turnos, ...p.habitual].reduce((s, t) => s + netoTurno(t), 0);
                return (
                  <tr key={p.employeeId}>
                    <td>
                      <div className="fw-semibold">{p.nombre}</div>
                      <div className="small text-secondary">{p.centro ?? 'sin tienda'}</div>
                      {(gestiona || (rol === 'MANAGER' && p.employeeId !== miId)) && (
                        <Button size="sm" variant="link" className="p-0 small" onClick={() => setHabitual(p)} title="Horario fijo que cubre los días sin turno (oficinas)">
                          <CalendarCheck className="me-1" />Horario habitual
                        </Button>
                      )}
                    </td>
                    {dias.map((d) => {
                      const t = p.turnos.find((x) => x.fecha === d);
                      const hab = t ? undefined : p.habitual.find((x) => x.fecha === d);
                      const exc = p.excepciones.find((x) => x.fecha === d);
                      const puede = editable(p, d);
                      return (
                        <td
                          key={d}
                          className={`text-center small ${puede ? 'celda-editable' : 'text-secondary'}`}
                          role={puede ? 'button' : undefined}
                          tabIndex={puede ? 0 : undefined}
                          onClick={() => abrirCelda(p, d, t)}
                          onKeyDown={(e) => e.key === 'Enter' && abrirCelda(p, d, t)}
                          aria-label={`${p.nombre}, ${d}: ${t ? textoTurno(t) : hab ? `habitual, ${textoTurno(hab)}` : 'libre'}`}
                        >
                          {t ? (
                            textoTurno(t)
                          ) : hab ? (
                            <span className="text-secondary fst-italic text-nowrap" title={`Horario habitual: ${textoTurno(hab)} (no hay turno en el cuadrante este día)`}>
                              {hab.entradaHasta != null ? `${horaDeMin(hab.inicio)}–${horaDeMin(hab.entradaHasta)}` : `${horaDeMin(hab.inicio)}–${horaDeMin(hab.fin)}`}
                              <div className="small">{hab.entradaHasta != null ? `entrada flexible · ${horasTexto(netoTurno(hab))}` : 'habitual'}</div>
                            </span>
                          ) : (
                            <span className="text-secondary">libre</span>
                          )}
                          {exc && <div><Badge bg="warning" text="dark" title={exc.motivo}>excepción: {exc.motivo}</Badge></div>}
                        </td>
                      );
                    })}
                    <td className={`text-center small text-nowrap ${total > p.minutosSemanaCorresponden ? 'text-danger' : ''}`}>
                      {horasTexto(total)} <span className="text-secondary">/ {horasTexto(p.minutosSemanaCorresponden)}</span>
                    </td>
                    {gestiona && (
                      <td className="small">
                        <Form.Select size="sm" value={p.controlJornada === null ? 'hereda' : p.controlJornada ? 'si' : 'no'} onChange={(e) => cambiarControl(p, e.target.value)} aria-label={`Control de jornada de ${p.nombre}`}>
                          <option value="hereda">Como la tienda ({p.controlEfectivo ? 'sí' : 'no'})</option>
                          <option value="si">Sí</option>
                          <option value="no">No</option>
                        </Form.Select>
                        <Button size="sm" variant="link" className="p-0 mt-1" onClick={() => setPin({ persona: p, pin: '' })}>
                          <Key className="me-1" />{p.tienePin ? 'Cambiar PIN' : 'Asignar PIN'}
                        </Button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </Table>
        </div>
      )}

      {habitual && (
        <HorarioHabitualModal titulo={habitual.nombre} dueno={{ employeeId: habitual.employeeId }} onClose={() => setHabitual(null)} onSaved={(m) => { hecho(m); cargar(); }} />
      )}

      <Modal show={!!edicion} onHide={() => setEdicion(null)} centered>
        {edicion && (
          <Form onSubmit={(e) => guardarCelda(e)}>
            <Modal.Header closeButton>
              <Modal.Title className="h6">{edicion.persona.nombre} · {fechaCorta(edicion.fecha)}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
              {edicion.motivos.length > 0 && (
                <Alert variant="danger" className="small">
                  No se puede guardar:
                  <ul className="mb-0">{edicion.motivos.map((m) => <li key={m}>{m}</li>)}</ul>
                </Alert>
              )}
              <div className="d-flex gap-2">
                <Form.Group><Form.Label className="small">Entrada</Form.Label><Form.Control type="time" required value={edicion.entrada} onChange={(e) => setEdicion({ ...edicion, entrada: e.target.value })} /></Form.Group>
                <Form.Group><Form.Label className="small">Salida</Form.Label><Form.Control type="time" required value={edicion.salida} onChange={(e) => setEdicion({ ...edicion, salida: e.target.value })} /></Form.Group>
                <Form.Group><Form.Label className="small">Descanso (min)</Form.Label><Form.Control type="number" min={0} step={15} value={edicion.descanso} onChange={(e) => setEdicion({ ...edicion, descanso: e.target.value })} /></Form.Group>
              </div>
              <p className="small text-secondary mt-2 mb-0">Si la salida es anterior a la entrada, el turno acaba al día siguiente.</p>
            </Modal.Body>
            <Modal.Footer>
              <Button variant="link" className="me-auto px-0" onClick={() => { setExcepcion({ persona: edicion.persona, fecha: edicion.fecha, motivo: '' }); setEdicion(null); }}>
                <ShieldExclamation className="me-1" />Abrir excepción este día
              </Button>
              <Button variant="outline-secondary" onClick={(e) => guardarCelda(e as unknown as FormEvent, true)}>Dejar libre</Button>
              <Button type="submit" className="btn-brand">Guardar turno</Button>
            </Modal.Footer>
          </Form>
        )}
      </Modal>

      <Modal show={!!excepcion} onHide={() => setExcepcion(null)} centered>
        {excepcion && (
          <Form onSubmit={(e) => {
            e.preventDefault();
            jornadaGateway.abrirExcepcion(excepcion.persona.employeeId, excepcion.fecha, excepcion.motivo)
              .then(() => { setExcepcion(null); hecho(`Excepción abierta para ${excepcion.persona.nombre} el ${fechaCorta(excepcion.fecha)}. Queda registrada con su motivo.`); cargar(); })
              .catch(fallo);
          }}>
            <Modal.Header closeButton><Modal.Title className="h6">Excepción · {excepcion.persona.nombre} · {fechaCorta(excepcion.fecha)}</Modal.Title></Modal.Header>
            <Modal.Body>
              <p className="small">Ese día podrá fichar sin turno, fuera de su turno o del horario de la tienda y por encima de las horas de su contrato. <strong>No</strong> salta el máximo diario del convenio ni el descanso mínimo.</p>
              <Form.Group><Form.Label className="small">Motivo (obligatorio)</Form.Label><Form.Control required value={excepcion.motivo} placeholder="p. ej. inventario" onChange={(e) => setExcepcion({ ...excepcion, motivo: e.target.value })} /></Form.Group>
            </Modal.Body>
            <Modal.Footer><Button type="submit" className="btn-brand">Abrir excepción</Button></Modal.Footer>
          </Form>
        )}
      </Modal>

      <Modal show={!!pin} onHide={() => setPin(null)} centered size="sm">
        {pin && (
          <Form onSubmit={(e) => {
            e.preventDefault();
            jornadaGateway.asignarPin(pin.persona.employeeId, pin.pin)
              .then(() => { setPin(null); hecho(`PIN de ${pin.persona.nombre} guardado. Díselo en persona: no se vuelve a enseñar.`); cargar(); })
              .catch(fallo);
          }}>
            <Modal.Header closeButton><Modal.Title className="h6">PIN de la tablet · {pin.persona.nombre}</Modal.Title></Modal.Header>
            <Modal.Body>
              <Form.Control required inputMode="numeric" pattern="\d{4,6}" maxLength={6} placeholder="4 a 6 cifras" value={pin.pin} onChange={(e) => setPin({ ...pin, pin: e.target.value.replace(/\D/g, '') })} aria-label="PIN" />
            </Modal.Body>
            <Modal.Footer><Button type="submit" className="btn-brand">Guardar PIN</Button></Modal.Footer>
          </Form>
        )}
      </Modal>
    </div>
  );
}
