import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert, Button, Card, Form, Spinner } from 'react-bootstrap';
import { Download } from 'react-bootstrap-icons';
import type { CompanyDto, EmployeeDto } from '@yorga/contracts';
import { rrhhGateway } from '../../composition';
import { empresasSinCif, mesAnterior, opcionesRegistro, type AmbitoRegistro } from '../../../domain/registro-horario';

const ETIQUETA_AMBITO: Record<AmbitoRegistro, string> = { empleado: 'Persona', centro: 'Centro', empresa: 'Código de empresa', sociedad: 'Sociedad (CIF)' };

/**
 * AUTO-51 · Descarga del registro horario legal (CSV para Excel): entradas y salidas de cada franja, pausas,
 * correcciones y días sin cerrar. `propio` = el trabajador descarga lo suyo; `equipo` = RRHH/Admin (persona, centro,
 * código de empresa o sociedad entera por su CIF) o el encargado (su rama).
 */
export function ExportarRegistro({ modo, gestiona = false }: { modo: 'propio' | 'equipo'; gestiona?: boolean }) {
  const inicial = mesAnterior();
  const [desde, setDesde] = useState(inicial.desde);
  const [hasta, setHasta] = useState(inicial.hasta);
  const [ambito, setAmbito] = useState<AmbitoRegistro>('empleado');
  const [id, setId] = useState('');
  const [plantilla, setPlantilla] = useState<EmployeeDto[]>([]);
  const [empresas, setEmpresas] = useState<CompanyDto[]>([]);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState('');

  useEffect(() => {
    if (modo !== 'equipo') return;
    rrhhGateway.listEmpleados().then(setPlantilla).catch((e) => setError((e as Error).message));
    if (gestiona) rrhhGateway.listEmpresas().then(setEmpresas).catch((e) => setError((e as Error).message));
  }, [modo, gestiona]);

  const opciones = useMemo(() => opcionesRegistro(plantilla, empresas), [plantilla, empresas]);
  const sinCif = empresasSinCif(empresas);
  // La sociedad entera solo la exporta RRHH/Admin; el encargado, personas o centros de su rama.
  const ambitos: AmbitoRegistro[] = gestiona ? ['empleado', 'centro', 'sociedad', 'empresa'] : ['empleado', 'centro'];

  const descargar = async (e: FormEvent) => {
    e.preventDefault();
    setOcupado(true);
    setError('');
    setHecho('');
    try {
      const nombre = await rrhhGateway.descargarRegistro(modo === 'propio' ? { desde, hasta } : { desde, hasta, ambito, ...(ambito === 'sociedad' ? { cif: id } : { id: Number(id) }) });
      setHecho(`Descargado ${nombre}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setOcupado(false);
    }
  };

  return (
    <Card className={modo === 'propio' ? 'mb-3' : ''}>
      <Card.Body>
        <Card.Title className="h6 mb-1">{modo === 'propio' ? 'Mi registro horario' : 'Exportar registro horario'}</Card.Title>
        <p className="text-secondary small mb-3">
          {modo === 'propio'
            ? 'Tus entradas, salidas y pausas de cada día, con las correcciones, en un fichero para Excel.'
            : 'El registro legal (entradas y salidas de cada franja, pausas, correcciones y días sin cerrar) en un fichero para Excel, para guardarlo fuera del sistema o entregarlo a Inspección.'}
        </p>
        {error && <Alert variant="danger" className="py-2">⚠ {error}</Alert>}
        {hecho && <Alert variant="success" className="py-2">{hecho}</Alert>}
        <Form onSubmit={descargar} className="row g-2 align-items-end">
          <Form.Group className={modo === 'equipo' ? 'col-6 col-md-2' : 'col-6 col-md-3'} controlId={`reg-desde-${modo}`}>
            <Form.Label className="small mb-1">Desde</Form.Label>
            <Form.Control type="date" size="sm" value={desde} max={hasta} onChange={(e) => setDesde(e.target.value)} required />
          </Form.Group>
          <Form.Group className={modo === 'equipo' ? 'col-6 col-md-2' : 'col-6 col-md-3'} controlId={`reg-hasta-${modo}`}>
            <Form.Label className="small mb-1">Hasta</Form.Label>
            <Form.Control type="date" size="sm" value={hasta} min={desde} onChange={(e) => setHasta(e.target.value)} required />
          </Form.Group>
          {modo === 'equipo' && (
            <>
              <Form.Group className="col-6 col-md-2" controlId="reg-ambito">
                <Form.Label className="small mb-1">Ámbito</Form.Label>
                <Form.Select size="sm" value={ambito} onChange={(e) => { setAmbito(e.target.value as AmbitoRegistro); setId(''); }}>
                  {ambitos.map((a) => <option key={a} value={a}>{ETIQUETA_AMBITO[a]}</option>)}
                </Form.Select>
              </Form.Group>
              <Form.Group className="col-12 col-md-6" controlId="reg-quien">
                <Form.Label className="small mb-1">{ETIQUETA_AMBITO[ambito]}</Form.Label>
                <Form.Select size="sm" value={id} onChange={(e) => setId(e.target.value)} required>
                  <option value="">Elige…</option>
                  {opciones[ambito].map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
                </Form.Select>
              </Form.Group>
            </>
          )}
          {ambito === 'sociedad' && sinCif.length > 0 && (
            <div className="col-12">
              <Alert variant="warning" className="py-2 small mb-0">
                Hay empresas sin CIF y su gente no entra en ninguna sociedad: {sinCif.map((c) => `${c.name} · ${c.code}`).join(', ')}. Importa el
                listado de personal para asignarles el CIF, o descárgalas por código de empresa.
              </Alert>
            </div>
          )}
          <div className={modo === 'equipo' ? 'col-12' : 'col-12 col-md-6'}>
            <Button type="submit" size="sm" variant="outline-primary" disabled={ocupado}>
              {ocupado ? <Spinner as="span" size="sm" animation="border" className="me-1" /> : <Download className="me-1" />}
              {modo === 'propio' ? 'Descargar mi registro' : 'Descargar CSV'}
            </Button>
          </div>
        </Form>
      </Card.Body>
    </Card>
  );
}
