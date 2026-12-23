import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './layout/AppShell';
import { InicioPage } from './pages/InicioPage';
import { RrhhInicioPage } from './pages/RrhhInicioPage';
import { GuiaPage } from './pages/GuiaPage';
import { EtiquetasPage } from './pages/EtiquetasPage';
import { BaseDatosPage } from './pages/BaseDatosPage';
import { ComingSoonPage } from './pages/ComingSoonPage';
import { LoginPage } from './pages/LoginPage';
import { RecuperarPage, RestablecerPage } from './pages/RecuperarPage';
import { UsuariosPage } from './pages/UsuariosPage';
import { RolesPage } from './pages/RolesPage';
import { PodaPage } from './pages/PodaPage';
import { SurtidosPage } from './pages/SurtidosPage';
import { PersonasPage } from './pages/PersonasPage';
import { FicharPage } from './pages/FicharPage';
import { AusenciasPage } from './pages/AusenciasPage';
import { AvisosPage } from './pages/AvisosPage';
import { ActividadPage } from './pages/ActividadPage';
import { DestinosPage } from './pages/DestinosPage';
import { AuthProvider } from './auth/AuthContext';
import { RequireAuth, RequireFeature } from './auth/RequireAuth';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          {/* AUTO-86 · Sin sesión: pedir el enlace y poner contraseña nueva. */}
          <Route path="/recuperar" element={<RecuperarPage />} />
          <Route path="/restablecer" element={<RestablecerPage />} />
          <Route element={<RequireAuth />}>
            <Route element={<AppShell />}>
              <Route index element={<Navigate to="/inicio" replace />} />
              <Route path="/inicio" element={<InicioPage />} />
              <Route path="/rrhh" element={<RrhhInicioPage />} />
              <Route path="/guia" element={<GuiaPage />} />
              <Route element={<RequireFeature feature="etiquetas.ver" />}>
                <Route path="/etiquetas" element={<EtiquetasPage />} />
              </Route>
              <Route element={<RequireFeature feature="maestro.ver" />}>
                <Route path="/maestro" element={<BaseDatosPage />} />
              </Route>
              <Route path="/personas" element={<PersonasPage />} />
              <Route path="/mi-jornada" element={<FicharPage />} />
              {/* AUTO-46 · `/fichar` es ahora la app pequeña (otro sitio estático); el panel usa `/mi-jornada`. */}
              <Route path="/ausencias" element={<AusenciasPage />} />
              <Route path="/avisos" element={<AvisosPage />} />
              <Route path="/plantillas" element={<ComingSoonPage title="Plantillas de ventas" />} />
              <Route element={<RequireFeature feature="usuarios.gestionar" />}>
                <Route path="/usuarios" element={<UsuariosPage />} />
              </Route>
              <Route element={<RequireFeature feature="destinos.gestionar" />}>
                <Route path="/destinos" element={<DestinosPage />} />
              </Route>
              <Route element={<RequireFeature feature="roles.gestionar" />}>
                <Route path="/roles" element={<RolesPage />} />
              </Route>
              <Route element={<RequireFeature feature="maestro.cargar" />}>
                <Route path="/poda" element={<PodaPage />} />
                <Route path="/surtidos" element={<SurtidosPage />} />
              </Route>
              <Route element={<RequireFeature feature="actividad.ver" />}>
                <Route path="/actividad" element={<ActividadPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/inicio" replace />} />
            </Route>
          </Route>
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
