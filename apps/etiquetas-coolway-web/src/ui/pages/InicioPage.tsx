import { Navigate, Link } from 'react-router-dom';
import { Card, Col, Row, Spinner } from 'react-bootstrap';
import { BoxArrowUpRight } from 'react-bootstrap-icons';
import { useAuth } from '../auth/AuthContext';
import { useRrhh } from '../rrhh/RrhhContext';
import { appsVisibles, entradaDirecta, entradaModulo, modulosVisibles } from '../../domain/modulos';
import { ICONO_APP, ICONO_MODULO } from '../modulos-iconos';

/**
 * AUTO-81 · Portada del grupo (inicio.grupoyorga.com): una tarjeta por módulo del panel al que tienes acceso y una por
 * cada app del grupo que te da tu rol. Si sólo tienes un módulo y ninguna app, te lleva directo a ese módulo.
 */
export function InicioPage() {
  const { user, hasFeature } = useAuth();
  const { esEmpleado, loading } = useRrhh();

  // Hasta saber si tiene ficha no se decide nada: si no, un empleado vería un instante la portada equivocada.
  if (loading) {
    return (
      <div className="page d-flex justify-content-center py-5">
        <Spinner animation="border" size="sm" />
      </div>
    );
  }

  const acceso = { hasFeature, esEmpleado };
  const directa = entradaDirecta(acceso);
  if (directa) return <Navigate to={directa} replace />;

  const modulos = modulosVisibles(acceso);
  const apps = appsVisibles(acceso);

  return (
    <div className="page page-wide">
      <header className="page-head mb-4">
        <h1 className="h4 mb-1">Hola, {user?.name?.split(' ')[0] ?? ''} 👋</h1>
        <p className="text-secondary mb-0">Elige a dónde quieres ir.</p>
      </header>

      {modulos.length === 0 && apps.length === 0 && (
        <Card className="mb-4">
          <Card.Body className="p-4 text-secondary">
            Todavía no tienes acceso a ningún módulo. Pídeselo al administrador del panel.
          </Card.Body>
        </Card>
      )}

      {modulos.length > 0 && (
        <>
          <h2 className="h6 text-secondary mb-3">Módulos</h2>
          <Row className="g-3 mb-4">
            {modulos.map((m) => (
              <Col xs={12} sm={6} lg={4} key={m.key}>
                <Card as={Link} to={entradaModulo(m, acceso)} className="h-100 text-decoration-none acceso-card">
                  <Card.Body className="p-4 d-flex align-items-start gap-3">
                    <div className="acceso-ico">{ICONO_MODULO[m.key]}</div>
                    <div>
                      <div className="fw-semibold">{m.nombre}</div>
                      <div className="small text-secondary">{m.desc}</div>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </>
      )}

      {apps.length > 0 && (
        <>
          <h2 className="h6 text-secondary mb-3">Apps del grupo</h2>
          <Row className="g-3">
            {apps.map((a) => (
              <Col xs={12} sm={6} lg={4} key={a.key}>
                <Card
                  as="a"
                  href={a.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="h-100 text-decoration-none acceso-card"
                >
                  <Card.Body className="p-4 d-flex align-items-start gap-3">
                    <div className="acceso-ico">{ICONO_APP[a.key]}</div>
                    <div className="flex-grow-1">
                      <div className="fw-semibold d-flex align-items-center gap-2">
                        {a.nombre}
                        <BoxArrowUpRight className="small text-secondary" aria-label="se abre en otra pestaña" />
                      </div>
                      <div className="small text-secondary">{a.desc}</div>
                    </div>
                  </Card.Body>
                </Card>
              </Col>
            ))}
          </Row>
        </>
      )}
    </div>
  );
}
