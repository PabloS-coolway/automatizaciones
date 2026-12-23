import { NavLink, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  BoxArrowRight,
  BoxSeamFill,
  HouseDoorFill,
  Key,
  PersonCircle,
  QuestionCircle,
} from 'react-bootstrap-icons';
import { useState } from 'react';
import { Button } from 'react-bootstrap';
import { ThemeSwitcher } from './ThemeSwitcher';
import type { Theme } from '../useTheme';
import { useAuth } from '../auth/AuthContext';
import { CambiarPasswordModal } from '../auth/CambiarPasswordModal';
import { useRrhh } from '../rrhh/RrhhContext';
import { appsVisibles, moduloDeRuta, modulosVisibles, pantallasVisibles } from '../../domain/modulos';
import { ICONO_MODULO, ICONO_PANTALLA } from '../modulos-iconos';

export function Sidebar({ theme, setTheme }: { theme: Theme; setTheme: (t: Theme) => void }) {
  const { user, logout, hasFeature } = useAuth();
  const { esEmpleado, avisosNoLeidos } = useRrhh();
  const [cambiarPass, setCambiarPass] = useState(false);
  const { pathname } = useLocation();
  const acceso = { hasFeature, esEmpleado };
  const modulos = modulosVisibles(acceso);
  // AUTO-81 · Si sólo tiene un módulo y ninguna app, no hay portada a la que volver.
  const tienePortada = modulos.length > 1 || appsVisibles(acceso).length > 0;
  const actual = moduloDeRuta(pathname);

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <BoxSeamFill className="me-2" />
        <span>Grupo Yorga</span>
      </div>

      <nav className="sidebar-nav">
        {tienePortada && (
          <div className="nav-group">
            <NavLink to="/inicio" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
              <span className="nav-ico">{actual ? <ArrowLeft /> : <HouseDoorFill />}</span>
              <span className="nav-label">Inicio</span>
            </NavLink>
          </div>
        )}
        {/* Fuera de un módulo (portada, guía) el menú lista los módulos; dentro, sólo las pantallas del módulo. */}
        {actual ? (
          <div className="nav-group">
            <div className="nav-group-title">{actual.nombre}</div>
            {pantallasVisibles(actual, acceso).map((n) => (
              <NavLink key={n.to} to={n.to} end className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                <span className="nav-ico">{ICONO_PANTALLA[n.to]}</span>
                <span className="nav-label">{n.label}</span>
                {n.badgeAvisos && avisosNoLeidos > 0 && <span className="badge bg-danger rounded-pill ms-auto">{avisosNoLeidos}</span>}
              </NavLink>
            ))}
          </div>
        ) : (
          modulos.length > 0 && (
            <div className="nav-group">
              <div className="nav-group-title">Módulos</div>
              {modulos.map((m) => (
                <NavLink key={m.key} to={m.inicio ?? pantallasVisibles(m, acceso)[0].to} className="nav-item">
                  <span className="nav-ico">{ICONO_MODULO[m.key]}</span>
                  <span className="nav-label">{m.nombre}</span>
                </NavLink>
              ))}
            </div>
          )
        )}
        <div className="nav-group">
          <NavLink to="/guia" className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-ico"><QuestionCircle /></span>
            <span className="nav-label">Guía de uso</span>
          </NavLink>
        </div>
      </nav>

      <div className="sidebar-foot">
        {user && (
          <div className="sidebar-user">
            <PersonCircle className="sidebar-user-ico" />
            <div className="sidebar-user-info">
              <div className="sidebar-user-name">{user.name}</div>
              <div className="sidebar-user-role">{user.role}</div>
            </div>
            <Button
              variant="link"
              size="sm"
              className="sidebar-logout"
              onClick={() => setCambiarPass(true)}
              title="Cambiar contraseña"
              aria-label="Cambiar contraseña"
            >
              <Key />
            </Button>
            <Button
              variant="link"
              size="sm"
              className="sidebar-logout"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
            >
              <BoxArrowRight />
            </Button>
          </div>
        )}
        <ThemeSwitcher theme={theme} setTheme={setTheme} />
        <div className="mt-2">Grupo Yorga · Automatizaciones</div>
      </div>
      {cambiarPass && <CambiarPasswordModal onClose={() => setCambiarPass(false)} />}
    </aside>
  );
}
