import { useEffect, useState } from 'react';
import { Alert, Button, Card, Form, Spinner, Table } from 'react-bootstrap';
import type { ConvenioDto, LimitesConvenioDto } from '@yorga/contracts';
import { jornadaGateway, rrhhGateway } from '../../composition';

/** Valores generales si el convenio no tiene límites puestos (los mismos que aplica la API). */
const GENERALES = { maxMinDia: 540, maxMinSemana: 2400, descansoMinEntreJornadas: 720, margenMinEntrada: 10 };

type Fila = { horasDia: string; horasSemana: string; horasDescanso: string; margen: string };

const aHoras = (min: number | null) => (min == null ? '' : String(Math.round((min / 60) * 100) / 100));
const deHoras = (txt: string): number | null => (txt.trim() === '' ? null : Math.round(Number(txt.replace(',', '.')) * 60));

/**
 * AUTO-46 · Límites de jornada de cada convenio: máximo diario y semanal, descanso entre jornadas y margen para
 * fichar antes del turno. Vacío = el valor general (9 h / 40 h / 12 h / 10 min).
 */
export function LimitesConvenios() {
  const [convenios, setConvenios] = useState<ConvenioDto[]>([]);
  const [filas, setFilas] = useState<Record<number, Fila>>({});
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  useEffect(() => {
    rrhhGateway
      .listConvenios()
      .then(async (cv) => {
        setConvenios(cv);
        const limites = await Promise.all(cv.map((c) => jornadaGateway.limites(c.id)));
        const f: Record<number, Fila> = {};
        cv.forEach((c, i) => {
          const l = limites[i];
          f[c.id] = { horasDia: aHoras(l.maxMinDia), horasSemana: aHoras(l.maxMinSemana), horasDescanso: aHoras(l.descansoMinEntreJornadas), margen: l.margenMinEntrada == null ? '' : String(l.margenMinEntrada) };
        });
        setFilas(f);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setCargando(false));
  }, []);

  const guardar = (c: ConvenioDto) => {
    const f = filas[c.id];
    const dto: LimitesConvenioDto = {
      maxMinDia: deHoras(f.horasDia),
      maxMinSemana: deHoras(f.horasSemana),
      descansoMinEntreJornadas: deHoras(f.horasDescanso),
      margenMinEntrada: f.margen.trim() === '' ? null : Number(f.margen),
    };
    if (Object.values(dto).some((v) => v != null && !Number.isFinite(v))) return setError('Revisa los números.');
    jornadaGateway
      .guardarLimites(c.id, dto)
      .then(() => {
        setError('');
        setAviso(`Límites del convenio «${c.name}» guardados. Se aplican al momento en los turnos y fichajes de sus zonas.`);
      })
      .catch((e) => setError((e as Error).message));
  };

  if (cargando) return <Spinner animation="border" size="sm" />;

  const campo = (id: number, k: keyof Fila, placeholder: string, label: string) => (
    <Form.Control size="sm" inputMode="decimal" value={filas[id]?.[k] ?? ''} placeholder={placeholder} aria-label={label} onChange={(e) => setFilas({ ...filas, [id]: { ...filas[id], [k]: e.target.value } })} style={{ width: 90 }} />
  );

  return (
    <Card>
      <Card.Body>
        <Card.Title className="h6">Límites de jornada por convenio</Card.Title>
        <p className="small text-secondary">
          En horas (se admiten decimales: 7,5 = 7 h 30). El margen, en minutos. Si dejas un campo vacío se usa el valor general:{' '}
          {GENERALES.maxMinDia / 60} h al día, {GENERALES.maxMinSemana / 60} h a la semana, {GENERALES.descansoMinEntreJornadas / 60} h de descanso y {GENERALES.margenMinEntrada} min de margen.
        </p>
        {error && <Alert variant="danger" onClose={() => setError('')} dismissible>⚠ {error}</Alert>}
        {aviso && <Alert variant="success" onClose={() => setAviso('')} dismissible>{aviso}</Alert>}
        {convenios.length === 0 ? (
          <p className="small text-secondary mb-0">No hay convenios. Créalos en «Maestros → Convenios».</p>
        ) : (
          <Table size="sm" className="align-middle">
            <thead>
              <tr className="small"><th>Convenio</th><th>Máx. al día (h)</th><th>Máx. a la semana (h)</th><th>Descanso entre jornadas (h)</th><th>Margen antes del turno (min)</th><th /></tr>
            </thead>
            <tbody>
              {convenios.map((c) => (
                <tr key={c.id}>
                  <td>{c.name}</td>
                  <td>{campo(c.id, 'horasDia', '9', `Máximo diario de ${c.name}`)}</td>
                  <td>{campo(c.id, 'horasSemana', '40', `Máximo semanal de ${c.name}`)}</td>
                  <td>{campo(c.id, 'horasDescanso', '12', `Descanso de ${c.name}`)}</td>
                  <td>{campo(c.id, 'margen', '10', `Margen de ${c.name}`)}</td>
                  <td className="text-end"><Button size="sm" variant="outline-primary" onClick={() => guardar(c)}>Guardar</Button></td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </Card.Body>
    </Card>
  );
}
