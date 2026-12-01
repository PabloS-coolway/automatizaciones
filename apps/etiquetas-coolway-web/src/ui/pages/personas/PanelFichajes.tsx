import { useEffect, useState } from 'react';
import { Alert, Badge, Button, Card, Form, Modal, Spinner } from 'react-bootstrap';
import { PencilSquare, ShieldExclamation } from 'react-bootstrap-icons';
import { ESTADO_JORNADA_LABELS, type PanelFichajeDto } from '@yorga/contracts';
import { jornadaGateway, rrhhGateway } from '../../composition';
import { formatearMinutos } from '../../../domain/fichaje-csv';
import { CorreccionModal } from './CorreccionModal';

/** Fecha local de hoy en YYYY-MM-DD (para corregir la jornada en curso desde "fichados ahora"). */
function hoyISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const VARIANTE_ESTADO: Record<string, string> = { TRABAJANDO: 'success', EN_PAUSA: 'warning' };

/**
 * REQ-008 Fase 2 (Slice 2) · Cuadro de mando de fichajes, acotado a la rama que ve el usuario: quién está
 * fichado **ahora** y qué **jornadas quedaron sin cerrar** (últimos 7 días) — las incidencias a revisar.
 */
export function PanelFichajes() {
  const [panel, setPanel] = useState<PanelFichajeDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [corrigiendo, setCorrigiendo] = useState<{ employeeId: number; fullName: string; fecha: string } | null>(null);
  // AUTO-46 · Excepción del encargado para hoy (persona + motivo), y aviso de lo hecho.
  const [excepcion, setExcepcion] = useState<{ employeeId: number; fullName: string; motivo: string } | null>(null);
  const [aviso, setAviso] = useState('');

  const cargar = () => {
    rrhhGateway
      .panelFichajes()
      .then(setPanel)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(cargar, []);

  if (loading) return <Spinner animation="border" size="sm" />;
  if (error) return <Alert variant="danger">⚠ {error}</Alert>;
  if (!panel) return null;

  // AUTO-46 · Dos tipos de incidencia: días anteriores sin cerrar (la de siempre) y «sigue trabajando pasado su turno».
  const sinCerrar = panel.incidencias.filter((i) => (i.tipo ?? 'SIN_CERRAR') === 'SIN_CERRAR');
  const pasados = panel.incidencias.filter((i) => i.tipo === 'PASADO_TURNO');

  return (
    <div className="row g-4">
      {aviso && <div className="col-12"><Alert variant="success" onClose={() => setAviso('')} dismissible>{aviso}</Alert></div>}
      {pasados.length > 0 && (
        <div className="col-12">
          <Card border="danger">
            <Card.Body>
              <Card.Title className="h6 mb-3">Siguen trabajando pasado su turno ({pasados.length})</Card.Title>
              <ul className="list-unstyled mb-0">
                {pasados.map((i) => (
                  <li key={`p-${i.employeeId}`} className="d-flex justify-content-between align-items-center py-1 border-bottom">
                    <span>{i.fullName} <span className="text-secondary small">· {i.detalle}</span></span>
                    <span className="d-flex gap-2">
                      <Button size="sm" variant="outline-warning" title="Abrir excepción para hoy" onClick={() => setExcepcion({ employeeId: i.employeeId, fullName: i.fullName, motivo: '' })}><ShieldExclamation /></Button>
                      <Button size="sm" variant="outline-secondary" title="Revisar y corregir" onClick={() => setCorrigiendo({ employeeId: i.employeeId, fullName: i.fullName, fecha: i.fecha })}><PencilSquare /></Button>
                    </span>
                  </li>
                ))}
              </ul>
              <p className="small text-secondary mt-2 mb-0">La jornada no se cierra sola: el registro tiene que decir la hora real a la que se va. Si hace falta que siga, ábrele una excepción.</p>
            </Card.Body>
          </Card>
        </div>
      )}
      <div className="col-12 col-lg-6">
        <Card>
          <Card.Body>
            <Card.Title className="h6 mb-3">Fichados ahora ({panel.ahora.length})</Card.Title>
            {panel.ahora.length === 0 ? (
              <p className="text-secondary small mb-0">Nadie de tu equipo está fichado ahora mismo.</p>
            ) : (
              <ul className="list-unstyled mb-0">
                {panel.ahora.map((a) => (
                  <li key={a.employeeId} className="d-flex justify-content-between align-items-center py-1 border-bottom">
                    <span>
                      {a.fullName}{' '}
                      <Badge bg={`${VARIANTE_ESTADO[a.estado]}-subtle`} text={VARIANTE_ESTADO[a.estado]}>
                        {ESTADO_JORNADA_LABELS[a.estado]}
                      </Badge>
                    </span>
                    <span className="d-flex align-items-center gap-2">
                      <span className="text-secondary">{formatearMinutos(a.minutosTrabajados)}</span>
                      <Button size="sm" variant="outline-warning" title="Abrir excepción para hoy" onClick={() => setExcepcion({ employeeId: a.employeeId, fullName: a.fullName, motivo: '' })}>
                        <ShieldExclamation />
                      </Button>
                      <Button size="sm" variant="outline-secondary" title="Corregir jornada de hoy" onClick={() => setCorrigiendo({ employeeId: a.employeeId, fullName: a.fullName, fecha: hoyISO() })}>
                        <PencilSquare />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card.Body>
        </Card>
      </div>

      <div className="col-12 col-lg-6">
        <Card border={sinCerrar.length > 0 ? 'warning' : undefined}>
          <Card.Body>
            <Card.Title className="h6 mb-3">Jornadas sin cerrar ({sinCerrar.length})</Card.Title>
            {sinCerrar.length === 0 ? (
              <p className="text-secondary small mb-0">Sin incidencias en los últimos 7 días. 👌</p>
            ) : (
              <ul className="list-unstyled mb-0">
                {sinCerrar.map((i) => (
                  <li key={`${i.employeeId}-${i.fecha}`} className="d-flex justify-content-between align-items-center py-1 border-bottom">
                    <span>{i.fullName}</span>
                    <span className="d-flex align-items-center gap-2">
                      <span className="text-secondary">{i.fecha}</span>
                      <Button size="sm" variant="outline-secondary" title="Revisar y corregir" onClick={() => setCorrigiendo({ employeeId: i.employeeId, fullName: i.fullName, fecha: i.fecha })}>
                        <PencilSquare />
                      </Button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card.Body>
        </Card>
      </div>

      <Modal show={!!excepcion} onHide={() => setExcepcion(null)} centered>
        {excepcion && (
          <Form
            onSubmit={(e) => {
              e.preventDefault();
              jornadaGateway
                .abrirExcepcion(excepcion.employeeId, hoyISO(), excepcion.motivo)
                .then(() => {
                  setAviso(`Excepción abierta hoy para ${excepcion.fullName}. Queda registrada con su motivo.`);
                  setExcepcion(null);
                  cargar();
                })
                .catch((err) => setError((err as Error).message));
            }}
          >
            <Modal.Header closeButton><Modal.Title className="h6">Excepción para hoy · {excepcion.fullName}</Modal.Title></Modal.Header>
            <Modal.Body>
              <p className="small">Hoy podrá fichar fuera de su turno o del horario de la tienda y por encima de las horas de su contrato. No salta el máximo diario del convenio ni el descanso mínimo.</p>
              <Form.Group><Form.Label className="small">Motivo (obligatorio)</Form.Label><Form.Control required value={excepcion.motivo} placeholder="p. ej. inventario" onChange={(e) => setExcepcion({ ...excepcion, motivo: e.target.value })} /></Form.Group>
            </Modal.Body>
            <Modal.Footer><Button type="submit" className="btn-brand">Abrir excepción</Button></Modal.Footer>
          </Form>
        )}
      </Modal>

      {corrigiendo && (
        <CorreccionModal
          employeeId={corrigiendo.employeeId}
          fullName={corrigiendo.fullName}
          fecha={corrigiendo.fecha}
          onClose={() => setCorrigiendo(null)}
          onCorregido={cargar}
        />
      )}
    </div>
  );
}
