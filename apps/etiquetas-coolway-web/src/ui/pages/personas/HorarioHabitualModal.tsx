import { useEffect, useState, type FormEvent } from 'react';
import { Alert, Button, Form, Modal, Spinner, Table } from 'react-bootstrap';
import type { DiaHabitualDto, HorarioHabitualDto } from '@yorga/contracts';
import { jornadaGateway } from '../../composition';
import { DIAS_LARGOS, horaDeMin, horasTexto, minDeHora } from '../../../domain/jornada';

/** Una fila del formulario (texto tal cual lo escribe la persona). */
interface Fila {
  trabaja: boolean;
  desde: string;
  hasta: string;
  horas: string;
  descanso: string;
}

const VACIA: Fila = { trabaja: false, desde: '08:00', hasta: '08:00', horas: '8:00', descanso: '60' };

function aFilas(dias: DiaHabitualDto[]): Fila[] {
  return [1, 2, 3, 4, 5, 6, 7].map((d) => {
    const x = dias.find((y) => y.diaSemana === d);
    return x ? { trabaja: true, desde: horaDeMin(x.entradaDesde), hasta: horaDeMin(x.entradaHasta), horas: horaDeMin(x.netoMin).replace(/^0(\d)/, '$1'), descanso: String(x.descansoMin) } : { ...VACIA };
  });
}

/** Del formulario a los días que se mandan; `null` + motivo si alguna hora está mal escrita. */
export function filasADias(filas: Fila[]): { dias: DiaHabitualDto[] } | { error: string } {
  const dias: DiaHabitualDto[] = [];
  for (let i = 0; i < 7; i++) {
    const f = filas[i];
    if (!f.trabaja) continue;
    const desde = minDeHora(f.desde);
    const hasta = minDeHora(f.hasta || f.desde);
    const neto = minDeHora(f.horas);
    const descanso = Number(f.descanso || 0);
    if (desde == null || hasta == null || neto == null || !Number.isFinite(descanso)) return { error: `Revisa las horas del ${DIAS_LARGOS[i]}.` };
    dias.push({ diaSemana: i + 1, entradaDesde: desde, entradaHasta: hasta, netoMin: neto, descansoMin: Math.round(descanso) });
  }
  return { dias };
}

/**
 * AUTO-49 · Horario habitual de una persona o de un departamento: por día, la franja de entrada (desde/hasta; iguales
 * = hora fija), las horas del día y el descanso. Cubre los días sin turno en el cuadrante (oficinas).
 */
export function HorarioHabitualModal({
  titulo,
  dueno,
  onClose,
  onSaved,
}: {
  titulo: string;
  dueno: { employeeId: number } | { departmentId: number };
  onClose: () => void;
  onSaved?: (msg: string) => void;
}) {
  const [datos, setDatos] = useState<HorarioHabitualDto | null>(null);
  const [filas, setFilas] = useState<Fila[]>(aFilas([]));
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const clave = JSON.stringify(dueno);

  useEffect(() => {
    jornadaGateway
      .horarioHabitual(dueno)
      .then((d) => {
        setDatos(d);
        // Si hereda el del departamento, se parte de ese (para ajustar solo lo que cambie).
        setFilas(aFilas(d.dias.length ? d.dias : d.heredado?.dias ?? []));
      })
      .catch((e) => setError((e as Error).message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const cambiar = (i: number, cambio: Partial<Fila>) => setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, ...cambio } : f)));
  const copiarLunes = () => setFilas((fs) => fs.map((f, j) => (j > 0 && j < 5 ? { ...fs[0] } : f)));

  const guardar = async (e: FormEvent | null, quitar = false) => {
    e?.preventDefault();
    const r = quitar ? { dias: [] } : filasADias(filas);
    if ('error' in r) return setError(r.error);
    setGuardando(true);
    setError('');
    try {
      await jornadaGateway.guardarHorarioHabitual(dueno, r.dias);
      onSaved?.(r.dias.length ? `Horario habitual de ${titulo} guardado.` : `Horario habitual de ${titulo} quitado.`);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal show onHide={onClose} centered size="lg">
      <Form onSubmit={(e) => guardar(e)}>
        <Modal.Header closeButton>
          <Modal.Title className="h6">Horario habitual · {titulo}</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <p className="small text-secondary">
            Se aplica los días que no tengan turno en el cuadrante (no en festivos ni en ausencias aprobadas). Si la entrada «desde» y
            «hasta» son distintas, es una franja flexible: se puede entrar dentro de ella y el día acaba al cumplir las horas.
          </p>
          {datos?.heredado && !datos.dias.length && (
            <Alert variant="info" className="small py-2">
              Ahora usa el horario de su departamento ({datos.heredado.departamento}), que ves abajo. Si lo guardas, pasa a tener uno propio que sustituye entero al del departamento.
            </Alert>
          )}
          {error && <Alert variant="danger" className="small py-2">{error}</Alert>}
          {!datos && !error ? (
            <Spinner animation="border" size="sm" />
          ) : (
            <Table size="sm" className="align-middle mb-2">
              <thead>
                <tr className="small text-secondary">
                  <th>Día</th>
                  <th>Entrada desde</th>
                  <th>Entrada hasta</th>
                  <th>Horas del día</th>
                  <th>Descanso (min)</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((f, i) => (
                  <tr key={i}>
                    <td>
                      <Form.Check id={`hh-${i}`} label={DIAS_LARGOS[i]} checked={f.trabaja} onChange={(e) => cambiar(i, { trabaja: e.target.checked })} />
                    </td>
                    <td><Form.Control size="sm" type="time" aria-label={`Entrada desde el ${DIAS_LARGOS[i]}`} disabled={!f.trabaja} value={f.desde} onChange={(e) => cambiar(i, { desde: e.target.value })} /></td>
                    <td><Form.Control size="sm" type="time" aria-label={`Entrada hasta el ${DIAS_LARGOS[i]}`} disabled={!f.trabaja} value={f.hasta} onChange={(e) => cambiar(i, { hasta: e.target.value })} /></td>
                    <td><Form.Control size="sm" inputMode="numeric" placeholder="8:00" aria-label={`Horas del ${DIAS_LARGOS[i]}`} disabled={!f.trabaja} value={f.horas} onChange={(e) => cambiar(i, { horas: e.target.value })} /></td>
                    <td><Form.Control size="sm" type="number" min={0} step={15} aria-label={`Descanso del ${DIAS_LARGOS[i]}`} disabled={!f.trabaja} value={f.descanso} onChange={(e) => cambiar(i, { descanso: e.target.value })} /></td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
          <div className="d-flex justify-content-between align-items-center small">
            <Button size="sm" variant="link" className="px-0" onClick={copiarLunes}>Copiar el lunes de martes a viernes</Button>
            {datos && <span className="text-secondary">Máximo {horasTexto(datos.maxMinDia)} al día</span>}
          </div>
        </Modal.Body>
        <Modal.Footer>
          {datos && datos.dias.length > 0 && (
            <Button variant="outline-danger" className="me-auto" disabled={guardando} onClick={() => guardar(null, true)}>Quitar horario habitual</Button>
          )}
          <Button variant="outline-secondary" onClick={onClose}>Cancelar</Button>
          <Button type="submit" className="btn-brand" disabled={guardando || !datos}>{guardando ? 'Guardando…' : 'Guardar'}</Button>
        </Modal.Footer>
      </Form>
    </Modal>
  );
}
