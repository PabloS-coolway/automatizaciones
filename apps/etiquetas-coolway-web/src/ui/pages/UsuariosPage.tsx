import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert, Badge, Button, Card, Form, Spinner } from 'react-bootstrap';
import { FileEarmarkExcel, KeyFill, PersonPlus, PersonVcard } from 'react-bootstrap-icons';
import type { RoleDto, UserDto } from '@yorga/contracts';
import { rolesGateway, usersGateway, rrhhGateway } from '../composition';
import { useAuth } from '../auth/AuthContext';
import { useRrhh } from '../rrhh/RrhhContext';
import { Column, DataTable, useMemoryTable } from '../components/table';
import { ImportUsuariosModal } from './ImportUsuariosModal';

export function UsuariosPage() {
  const { user: me, hasFeature } = useAuth();
  // AUTO-48 · Quien gestiona la plantilla ve si cada usuario tiene ficha de RRHH y puede crearla desde aquí.
  const { puedeGestionar } = useRrhh();
  /** IDs de usuario SIN ficha de empleado (`null` = no se sabe o no te toca verlo: no se pinta la columna). */
  const [sinFicha, setSinFicha] = useState<Set<number> | null>(null);
  const [users, setUsers] = useState<UserDto[]>([]);
  // REQ-006 · Los roles ya no son fijos: se cargan para el desplegable de alta y el cambio de rol por fila.
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);

  // Alta
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('');
  const [crearFicha, setCrearFicha] = useState(true); // al alta, crear también su ficha de empleado
  const [creating, setCreating] = useState(false);

  const activos = useMemo(() => roles.filter((r) => r.active), [roles]);
  const roleName = (key: string) => roles.find((r) => r.key === key)?.name ?? key;

  const load = useCallback(() => {
    setLoading(true);
    // Si falla la consulta de fichas, la página sigue funcionando como siempre (sin la columna).
    const fichas = puedeGestionar ? rrhhGateway.usuariosSinFicha().then((xs) => new Set(xs.map((x) => x.id))).catch(() => null) : Promise.resolve(null);
    Promise.all([usersGateway.list(), rolesGateway.list(), fichas])
      .then(([us, rs, sf]) => {
        setUsers(us);
        setRoles(rs);
        setSinFicha(sf);
        setRole((cur) => cur || rs.find((r) => r.active)?.key || '');
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [puedeGestionar]);

  useEffect(() => load(), [load]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setCreating(true);
    try {
      const u = await usersGateway.create({ email, name, password, role });
      let msg = `Usuario ${u.email} creado.`;
      // Al alta, opcionalmente se crea también su ficha de empleado (RRHH), enlazada por correo.
      if (crearFicha) {
        try {
          await rrhhGateway.crearEmpleado({ email: u.email, fullName: u.name });
          msg += ' Ficha de empleado creada; RRHH puede completar sus datos.';
        } catch (fe) {
          msg += ` (No se pudo crear la ficha de empleado: ${(fe as Error).message})`;
        }
      }
      setNotice(msg);
      setEmail('');
      setName('');
      setPassword('');
      setRole(activos[0]?.key ?? '');
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function patch(id: number, data: { role?: string; active?: boolean }, ok: string) {
    setError('');
    setNotice('');
    setBusyId(id);
    try {
      await usersGateway.update(id, data);
      setNotice(ok);
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  /** AUTO-48 · Crea la ficha de empleado de un usuario que ya existe (nombre y correo; RRHH completa el resto). */
  async function crearFichaDe(u: UserDto) {
    setError('');
    setNotice('');
    setBusyId(u.id);
    try {
      await rrhhGateway.crearEmpleado({ email: u.email, fullName: u.name });
      setNotice(`Ficha de ${u.email} creada; RRHH puede completar sus datos en Personas.`);
      load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  async function resetPassword(u: UserDto) {
    const pwd = window.prompt(`Nueva contraseña para ${u.email} (mínimo 6 caracteres):`);
    if (pwd == null) return;
    if (pwd.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setError('');
    setNotice('');
    setBusyId(u.id);
    try {
      await usersGateway.resetearPassword(u.id, pwd);
      setNotice(`Contraseña de ${u.email} actualizada.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  // El valor CRUDO (`value`) es lo que se ordena y se filtra; `render` sólo decide cómo se ve.
  const columns = useMemo<Column<UserDto>[]>(
    () => [
      {
        key: 'name',
        label: 'nombre',
        value: (u) => u.name,
        render: (u) => (
          <>
            {u.name} {u.id === me?.id && <span className="text-secondary small">(tú)</span>}
          </>
        ),
      },
      { key: 'email', label: 'email', value: (u) => u.email },
      {
        key: 'role',
        label: 'rol',
        value: (u) => u.role,
        render: (u) => <Badge bg={u.role === 'admin' ? 'primary' : 'secondary'}>{roleName(u.role)}</Badge>,
      },
      {
        key: 'active',
        label: 'estado',
        value: (u) => (!u.active ? 'inactivo' : u.bajaRrhh ? 'de baja en RRHH' : 'activo'),
        render: (u) =>
          u.active && u.bajaRrhh ? (
            <Badge bg="warning-subtle" text="warning-emphasis" title="Su ficha de RRHH está de baja: no puede entrar">de baja en RRHH</Badge>
          ) : u.active ? (
            <Badge bg="success-subtle" text="success">activo</Badge>
          ) : (
            <Badge bg="secondary-subtle" text="secondary">inactivo</Badge>
          ),
      },
      ...(sinFicha
        ? [
            {
              key: 'ficha',
              label: 'ficha RRHH',
              value: (u: UserDto) => (sinFicha.has(u.id) ? 'no' : 'sí'),
              render: (u: UserDto) =>
                sinFicha.has(u.id) ? (
                  <span className="d-inline-flex gap-2 align-items-center text-nowrap">
                    <Badge bg="warning-subtle" text="warning-emphasis">no</Badge>
                    <Button size="sm" variant="outline-primary" className="text-nowrap" disabled={busyId === u.id} title="Crear su ficha de empleado" onClick={() => crearFichaDe(u)}>
                      <PersonVcard className="me-1" />
                      Crear ficha
                    </Button>
                  </span>
                ) : (
                  <Badge bg="success-subtle" text="success">sí</Badge>
                ),
            } satisfies Column<UserDto>,
          ]
        : []),
      {
        key: 'acciones',
        label: 'acciones',
        align: 'end',
        sortable: false,
        filter: 'none',
        value: () => '',
        render: (u) => {
          const isMe = u.id === me?.id;
          const busy = busyId === u.id;
          return (
            <div className="d-inline-flex gap-2 align-items-center">
              <Form.Select
                size="sm"
                style={{ width: 'auto' }}
                value={u.role}
                disabled={busy || isMe}
                title={isMe ? 'No puedes cambiar tu propio rol' : 'Cambiar rol'}
                aria-label={`Rol de ${u.email}`}
                onChange={(e) => patch(u.id, { role: e.target.value }, `${u.email} ahora es ${roleName(e.target.value)}.`)}
              >
                {activos.map((r) => (
                  <option key={r.key} value={r.key}>{r.name}</option>
                ))}
                {/* Si el rol actual del usuario no está entre los activos, se muestra igual para no perderlo. */}
                {!activos.some((r) => r.key === u.role) && <option value={u.role}>{roleName(u.role)}</option>}
              </Form.Select>
              {hasFeature('usuarios.password') && (
                <Button size="sm" variant="outline-secondary" disabled={busy} title="Resetear contraseña" onClick={() => resetPassword(u)}>
                  <KeyFill />
                </Button>
              )}
              <Button
                size="sm"
                variant={u.active ? 'outline-danger' : 'outline-success'}
                disabled={busy || isMe}
                title={isMe ? 'No puedes desactivarte' : u.active ? 'Desactivar' : 'Activar'}
                onClick={() => patch(u.id, { active: !u.active }, `${u.email} ${u.active ? 'desactivado' : 'activado'}.`)}
              >
                {u.active ? 'desactivar' : 'activar'}
              </Button>
            </div>
          );
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [me?.id, busyId, roles, hasFeature, sinFicha],
  );

  const tabla = useMemoryTable(users, columns);
  const [importar, setImportar] = useState(false);

  return (
    <div className="page page-wide">
      <header className="page-head mb-4 d-flex justify-content-between align-items-start gap-3">
        <div>
          <h1 className="h4 mb-1">Usuarios</h1>
          <p className="text-secondary mb-0">Da de alta y gestiona quién accede a la herramienta.</p>
        </div>
        <Button variant="outline-secondary" onClick={() => setImportar(true)}><FileEarmarkExcel className="me-1" /> Importar Excel</Button>
      </header>

      {error && <Alert variant="danger" onClose={() => setError('')} dismissible>⚠ {error}</Alert>}
      {notice && <Alert variant="success" onClose={() => setNotice('')} dismissible>{notice}</Alert>}

      <Card className="mb-4">
        <Card.Body className="p-4">
          <Card.Title className="mb-3">Nuevo usuario</Card.Title>
          <Form onSubmit={onCreate}>
            <div className="row g-3 align-items-end">
              <div className="col-md-3">
                <Form.Label className="small">Nombre</Form.Label>
                <Form.Control value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="col-md-3">
                <Form.Label className="small">Email</Form.Label>
                <Form.Control type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
              </div>
              <div className="col-md-3">
                <Form.Label className="small">Contraseña</Form.Label>
                <Form.Control
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  minLength={6}
                  required
                />
              </div>
              <div className="col-md-2">
                <Form.Label className="small">Rol</Form.Label>
                <Form.Select value={role} onChange={(e) => setRole(e.target.value)} required>
                  {activos.map((r) => (
                    <option key={r.key} value={r.key}>{r.name}</option>
                  ))}
                </Form.Select>
              </div>
              <div className="col-md-1">
                <Button type="submit" className="btn-brand w-100" disabled={creating} title="Crear usuario">
                  {creating ? <Spinner as="span" size="sm" animation="border" /> : <PersonPlus />}
                </Button>
              </div>
            </div>
            <Form.Check
              className="mt-3"
              id="u-crear-ficha"
              label="Crear también su ficha de empleado (RRHH) — recomendado"
              checked={crearFicha}
              onChange={(e) => setCrearFicha(e.target.checked)}
            />
          </Form>
        </Card.Body>
      </Card>

      <Card>
        <Card.Body className="p-4">
          <div className="d-flex justify-content-between align-items-center mb-3">
            <Card.Title className="mb-0">Usuarios ({users.length})</Card.Title>
            {loading && <Spinner as="span" size="sm" animation="border" />}
          </div>
          <DataTable model={tabla} allRows={users} rowKey={(u) => String(u.id)} empty="Ningún usuario cumple el filtro." />
        </Card.Body>
      </Card>

      {importar && <ImportUsuariosModal onClose={() => setImportar(false)} onImported={load} />}
    </div>
  );
}
