import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Alert, Button, Card, Form, Spinner } from 'react-bootstrap';
import { BoxSeamFill } from 'react-bootstrap-icons';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { authGateway } from '../composition';

/** Marco común de las pantallas sin sesión (mismo aspecto que el login). */
function Marco({ titulo, texto, children }: { titulo: string; texto: string; children: ReactNode }) {
  return (
    <div className="login-screen">
      <Card className="login-card">
        <Card.Body className="p-4">
          <div className="login-brand mb-3">
            <BoxSeamFill className="me-2" />
            <span>Coolway</span>
            <span className="brand-chip">Yorga</span>
          </div>
          <h1 className="h5 mb-1">{titulo}</h1>
          <p className="text-secondary small mb-4">{texto}</p>
          {children}
          <div className="text-center mt-3">
            <Link to="/login" className="small">Volver al acceso</Link>
          </div>
        </Card.Body>
      </Card>
    </div>
  );
}

/** AUTO-86 · «¿Has olvidado tu contraseña?»: pide el enlace por correo. */
export function RecuperarPage() {
  const location = useLocation();
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '');
  const [correo, setCorreo] = useState<boolean | null>(null);
  const [enviado, setEnviado] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    authGateway.olvidoInfo().then((i) => setCorreo(i.correo), () => setCorreo(false));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await authGateway.pedirEnlace(email);
      setEnviado(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (correo === false) {
    return (
      <Marco titulo="Contraseña olvidada" texto="Este panel no puede mandar correos todavía.">
        <Alert variant="info" className="small mb-0">Pide a un administrador que te ponga una contraseña nueva desde Usuarios.</Alert>
      </Marco>
    );
  }
  if (enviado) {
    return (
      <Marco titulo="Revisa tu correo" texto={`Si ${email} tiene acceso al panel, te hemos mandado un enlace.`}>
        <Alert variant="success" className="small mb-0">
          El enlace caduca en una hora y sirve una sola vez. Si no te llega, mira en correo no deseado o pide otro.
        </Alert>
      </Marco>
    );
  }
  return (
    <Marco titulo="Contraseña olvidada" texto="Te mandamos un enlace para poner una contraseña nueva.">
      {error && <Alert variant="danger" className="py-2 small">{error}</Alert>}
      <Form onSubmit={onSubmit}>
        <Form.Group className="mb-4">
          <Form.Label className="small">Email</Form.Label>
          <Form.Control type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </Form.Group>
        <Button type="submit" className="btn-brand w-100" disabled={busy || correo === null}>
          {busy ? <><Spinner as="span" size="sm" animation="border" className="me-2" /> Enviando…</> : 'Mandarme el enlace'}
        </Button>
      </Form>
    </Marco>
  );
}

/** AUTO-86 · Pantalla del enlace del correo: pone la contraseña nueva. */
export function RestablecerPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') ?? '';
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [error, setError] = useState('');
  const [hecho, setHecho] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (nueva !== repetida) return setError('Las dos contraseñas no coinciden.');
    setBusy(true);
    try {
      await authGateway.restablecer(token, nueva);
      setHecho(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (hecho) {
    return (
      <Marco titulo="Contraseña cambiada" texto="Ya puedes entrar con tu contraseña nueva.">
        <Button className="btn-brand w-100" onClick={() => navigate('/login', { replace: true })}>Ir al acceso</Button>
      </Marco>
    );
  }
  return (
    <Marco titulo="Contraseña nueva" texto="Escríbela dos veces. Mínimo 6 caracteres.">
      {!token && <Alert variant="warning" className="py-2 small">Falta el enlace. Ábrelo desde el correo o pide otro.</Alert>}
      {error && (
        <Alert variant="danger" className="py-2 small">
          {error} {/enlace/.test(error) && <Link to="/recuperar">Pedir otro enlace</Link>}
        </Alert>
      )}
      <Form onSubmit={onSubmit}>
        <Form.Group className="mb-3">
          <Form.Label className="small">Contraseña nueva</Form.Label>
          <Form.Control type="password" autoComplete="new-password" minLength={6} value={nueva} onChange={(e) => setNueva(e.target.value)} required autoFocus />
        </Form.Group>
        <Form.Group className="mb-4">
          <Form.Label className="small">Repítela</Form.Label>
          <Form.Control type="password" autoComplete="new-password" minLength={6} value={repetida} onChange={(e) => setRepetida(e.target.value)} required />
        </Form.Group>
        <Button type="submit" className="btn-brand w-100" disabled={busy || !token}>
          {busy ? <><Spinner as="span" size="sm" animation="border" className="me-2" /> Guardando…</> : 'Guardar contraseña'}
        </Button>
      </Form>
    </Marco>
  );
}
