import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { MesaProvider } from './context/MesaContext.jsx';
import { BrandEmblem } from './components/BrandMark.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';

// Carga diferida por ruta para reducir el peso inicial (especialmente al escanear QR en móvil)
const LandingPage = lazy(() => import('./pages/LandingPage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const MesaClientePage = lazy(() => import('./pages/cliente/MesaClientePage.jsx'));
const CocinaPage = lazy(() => import('./pages/cocina/CocinaPage.jsx'));
const MozoPage = lazy(() => import('./pages/mozo/MozoPage.jsx'));
const CajaPage = lazy(() => import('./pages/caja/CajaPage.jsx'));
const AdminPage = lazy(() => import('./pages/admin/AdminPage.jsx'));

const RUTA_POR_ROL = {
  ADMIN: '/staff/admin',
  CAJA: '/staff/caja',
  COCINA: '/staff/cocina',
  MOZO: '/staff/mozo',
};

function PageLoader({ text = 'Cargando El Buen Sabor...' }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF7F2] p-6 text-[#171412]">
      <BrandEmblem size={46} variant="light" />
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.2em] text-[#9A6E2D]">
        {text}
      </p>
    </div>
  );
}

function ProtectedStaffRoute({ roles, children }) {
  const { usuario, loading } = useAuth();
  if (loading) {
    return <PageLoader text="Verificando credenciales..." />;
  }
  if (!usuario) return <Navigate to="/staff/login" replace />;
  if (roles && !roles.includes(usuario.rol)) {
    return <Navigate to={RUTA_POR_ROL[usuario.rol] || '/staff/login'} replace />;
  }
  return children;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <MesaProvider>
            <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* 1. PORTAL PÚBLICO DEL RESTAURANTE (Bienvenida, 3 Pisos, Carta vista previa y Reservas) */}
              <Route path="/" element={<LandingPage />} />

              {/* 2. PORTAL CLIENTE EN MESA (Exclusivo al escanear el QR físico de cada mesa) */}
              <Route path="/mesa/:qrToken" element={<MesaClientePage />} />

              {/* 3. PORTAL INTERNO DEL PERSONAL (Totalmente separado de las vistas del cliente) */}
              <Route path="/staff/login" element={<LoginPage />} />
              <Route
                path="/staff/cocina"
                element={
                  <ProtectedStaffRoute roles={['COCINA', 'ADMIN']}>
                    <CocinaPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/staff/mozo"
                element={
                  <ProtectedStaffRoute roles={['MOZO', 'ADMIN']}>
                    <MozoPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/staff/caja"
                element={
                  <ProtectedStaffRoute roles={['CAJA', 'ADMIN']}>
                    <CajaPage />
                  </ProtectedStaffRoute>
                }
              />
              <Route
                path="/staff/admin"
                element={
                  <ProtectedStaffRoute roles={['ADMIN']}>
                    <AdminPage />
                  </ProtectedStaffRoute>
                }
              />

              {/* Redirecciones internas de conveniencia para el personal */}
              <Route path="/staff" element={<Navigate to="/staff/login" replace />} />
              <Route path="/login" element={<Navigate to="/staff/login" replace />} />
              <Route path="/admin" element={<Navigate to="/staff/admin" replace />} />
              <Route path="/caja" element={<Navigate to="/staff/caja" replace />} />
              <Route path="/cocina" element={<Navigate to="/staff/cocina" replace />} />
              <Route path="/mozo" element={<Navigate to="/staff/mozo" replace />} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </MesaProvider>
      </AuthProvider>
    </BrowserRouter>
    </ErrorBoundary>
  );
}
