import { useEffect, useState } from 'react';
import { Card, Col, Row } from 'react-bootstrap';
import { Link } from 'react-router-dom';
import { BoxArrowInRight, CalendarCheck, Gift } from 'react-bootstrap-icons';
import { ESTADO_AUSENCIA_LABELS, ESTADO_JORNADA_LABELS, type AbsenceDto, type CumpleDto, type JornadaHoyDto } from '@yorga/contracts';
import { rrhhGateway } from '../composition';
import { useAuth } from '../auth/AuthContext';
import { useRrhh } from '../rrhh/RrhhContext';
import { formatearMinutos } from '../../domain/fichaje-csv';

const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
/** "hoy 🎉", "mañana", o "el 1 ago (en 4 días)". */
function cumpleTexto(c: CumpleDto): string {
  if (c.diasHasta === 0) return '¡hoy! 🎉';
  if (c.diasHasta === 1) return 'mañana';
  const [m, d] = c.fecha.split('-');
  return `${Number(d)} ${MESES_CORTOS[Number(m) - 1]} · en ${c.diasHasta} días`;
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <Card className="h-100">
      <Card.Body className="text-center p-4">
        <div className="display-6 fw-bold text-primary">{value}</div>
        <div className="text-secondary">{label}</div>
        {hint && <div className="small text-secondary mt-1">{hint}</div>}
      </Card.Body>
    </Card>
  );
}

/**
 * AUTO-81 · Portada del módulo RRHH (antes era la parte de RRHH de la pantalla de Inicio):
 * - **Empleado** → lo primero, fichar / ver su jornada; cumpleaños y su próxima ausencia.
 * - **RRHH / Responsable** → además, las cifras de personal.
 */
export function RrhhInicioPage() {
  const { user } = useAuth();
  const { employee, esEmpleado } = useRrhh();
  const gestionaEquipo = employee != null && employee.rrhhRole !== 'EMPLEADO';

  // KPIs de personal (solo para quien gestiona equipo).
  const [activos, setActivos] = useState<number | null>(null);
  const [sinFicha, setSinFicha] = useState<number | null>(null);
  const [fichadosAhora, setFichadosAhora] = useState<number | null>(null);
  const [incidencias, setIncidencias] = useState<number | null>(null);
  const [pendientes, setPendientes] = useState<number | null>(null);
  const [jornada, setJornada] = useState<JornadaHoyDto | null>(null);
  const [cumples, setCumples] = useState<CumpleDto[]>([]);
  const [proximaAusencia, setProximaAusencia] = useState<AbsenceDto | null>(null);

  useEffect(() => {
    if (!esEmpleado) return;
    rrhhGateway.jornadaHoy().then(setJornada).catch(() => setJornada(null));
    rrhhGateway.cumpleanos().then(setCumples).catch(() => setCumples([]));
    const hoy = new Date().toISOString().slice(0, 10);
    rrhhGateway
      .misAusencias()
      .then((as) => setProximaAusencia(as.filter((a) => a.status !== 'REJECTED' && a.status !== 'CANCELLED' && a.endDate >= hoy).sort((a, b) => a.startDate.localeCompare(b.startDate))[0] ?? null))
      .catch(() => setProximaAusencia(null));
  }, [esEmpleado]);

  useEffect(() => {
    if (!gestionaEquipo) return;
    rrhhGateway.listEmpleados().then((e) => setActivos(e.filter((x) => x.active).length)).catch(() => setActivos(null));
    rrhhGateway.usuariosSinFicha().then((u) => setSinFicha(u.length)).catch(() => setSinFicha(null));
    rrhhGateway.panelFichajes().then((p) => { setFichadosAhora(p.ahora.length); setIncidencias(p.incidencias.length); }).catch(() => { setFichadosAhora(null); setIncidencias(null); });
    rrhhGateway.ausenciasPendientes().then((a) => setPendientes(a.length)).catch(() => setPendientes(null));
  }, [gestionaEquipo]);

  const num = (n: number | null) => (n == null ? '—' : n.toLocaleString('es-ES'));

  return (
    <div className="page page-wide">
      <header className="page-head mb-4">
        <h1 className="h4 mb-1">Hola, {user?.name?.split(' ')[0] ?? ''} 👋</h1>
        <p className="text-secondary mb-0">Tu jornada, tus ausencias y lo que pasa en el equipo.</p>
      </header>

      {/* Empleado: lo primero, fichar — y si está fichando, se dice. */}
      {esEmpleado && (
        <Card className={`mb-4 ${jornada && jornada.estado !== 'FUERA' ? 'border-success' : 'border-primary-subtle'}`}>
          <Card.Body className="p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
            <div className="d-flex align-items-center gap-3">
              {jornada && jornada.estado !== 'FUERA' && (
                <span className={`estado-punto ${jornada.estado === 'TRABAJANDO' ? 'trabajando' : 'pausa'}`} aria-hidden />
              )}
              <div>
                <div className="fw-semibold">
                  {jornada && jornada.estado !== 'FUERA'
                    ? <>Estás <span className={jornada.estado === 'TRABAJANDO' ? 'text-success' : 'text-warning'}>{ESTADO_JORNADA_LABELS[jornada.estado].toLowerCase()}</span></>
                    : 'Tu jornada'}
                </div>
                <div className="small text-secondary">
                  {jornada && jornada.estado !== 'FUERA'
                    ? `Llevas ${formatearMinutos(jornada.minutosTrabajados)} trabajados hoy.`
                    : 'Ficha tu entrada/salida o consulta tu historial.'}
                </div>
              </div>
            </div>
            <div className="d-flex gap-2 flex-wrap">
              <Link to="/mi-jornada" className="btn btn-brand"><BoxArrowInRight className="me-1" /> {jornada && jornada.estado !== 'FUERA' ? 'Ir a fichar' : 'Fichar'}</Link>
              <Link to="/ausencias" className="btn btn-outline-secondary"><CalendarCheck className="me-1" /> Ausencias</Link>
            </div>
          </Card.Body>
        </Card>
      )}

      {/* Empleado: cumpleaños del equipo + su próxima ausencia. */}
      {esEmpleado && (cumples.length > 0 || proximaAusencia) && (
        <Row className="g-3 mb-4">
          {cumples.length > 0 && (
            <Col xs={12} md={proximaAusencia ? 7 : 12}>
              <Card className="h-100">
                <Card.Body className="p-4">
                  <div className="d-flex align-items-center gap-2 mb-2"><Gift className="text-brand" /> <span className="fw-semibold">Próximos cumpleaños</span></div>
                  <ul className="list-unstyled mb-0">
                    {cumples.slice(0, 5).map((c) => (
                      <li key={c.id} className="d-flex justify-content-between py-1 border-bottom">
                        <span>🎂 {c.fullName} <span className="text-secondary small">({c.edad})</span></span>
                        <span className="text-secondary small">{cumpleTexto(c)}</span>
                      </li>
                    ))}
                  </ul>
                </Card.Body>
              </Card>
            </Col>
          )}
          {proximaAusencia && (
            <Col xs={12} md={cumples.length > 0 ? 5 : 12}>
              <Card className="h-100">
                <Card.Body className="p-4">
                  <div className="d-flex align-items-center gap-2 mb-2"><CalendarCheck className="text-brand" /> <span className="fw-semibold">Tu próxima ausencia</span></div>
                  <div className="mb-1">{proximaAusencia.typeName} · {proximaAusencia.startDate} → {proximaAusencia.endDate}</div>
                  <div className="text-secondary small">{proximaAusencia.dias} día/s · {ESTADO_AUSENCIA_LABELS[proximaAusencia.status]}</div>
                </Card.Body>
              </Card>
            </Col>
          )}
        </Row>
      )}

      {/* RRHH / Responsable: KPIs de personal (lo que importa). */}
      {gestionaEquipo && (
        <>
          <h2 className="h6 text-secondary mb-3">Personal</h2>
          <Row className="g-3 mb-4">
            <Col xs={6} md><Kpi label="Empleados activos" value={num(activos)} /></Col>
            <Col xs={6} md><Kpi label="Ausencias por aprobar" value={num(pendientes)} /></Col>
            <Col xs={6} md><Kpi label="Usuarios sin ficha" value={num(sinFicha)} hint="por dar de alta" /></Col>
            <Col xs={6} md><Kpi label="Jornadas sin cerrar" value={num(incidencias)} hint="últimos 7 días" /></Col>
            <Col xs={6} md><Kpi label="Fichados ahora" value={num(fichadosAhora)} /></Col>
          </Row>
        </>
      )}
    </div>
  );
}
