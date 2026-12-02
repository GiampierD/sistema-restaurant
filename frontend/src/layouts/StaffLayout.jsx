import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  ChefHat,
  Receipt,
  ConciergeBell,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { BrandLockup } from '../components/BrandMark.jsx';

export default function StaffLayout({ title, subtitle, children }) {
  const { usuario, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    {
      to: '/staff/admin',
      label: 'Administración',
      desc: 'Reportes, Reservas, Carta y QR',
      icon: LayoutDashboard,
      roles: ['ADMIN'],
    },
    {
      to: '/staff/caja',
      label: 'Caja y Facturación',
      desc: 'Pagos, Boletas y Facturas',
      icon: Receipt,
      roles: ['ADMIN', 'CAJA'],
    },
    {
      to: '/staff/cocina',
      label: 'Cocina KDS',
      desc: 'Comandas y Disponibilidad',
      icon: ChefHat,
      roles: ['ADMIN', 'COCINA'],
    },
    {
      to: '/staff/mozo',
      label: 'Salón y Mozos',
      desc: '3 Pisos, Entregas y Reservas',
      icon: ConciergeBell,
      roles: ['ADMIN', 'MOZO'],
    },
  ].filter((item) => item.roles.includes(usuario?.rol));

  const iniciales = (usuario?.nombre_completo || 'EB')
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
    .toUpperCase();

  const handleLogout = () => {
    logout();
    navigate('/staff/login');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[#171412] text-stone-200">
      {/* Identidad de marca */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <BrandLockup theme="dark" size="sm" subtitle="Operaciones Internas" />
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1 text-stone-400 hover:bg-white/10 lg:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navegación autorizada */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-stone-500">
          Áreas de Trabajo
        </p>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname.startsWith(item.to);
          return (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 transition ${
                active
                  ? 'bg-[#7C1D24] text-[#FAF7F2] shadow-sm ring-1 ring-[#B8863B]/40'
                  : 'text-stone-300 hover:bg-white/6 hover:text-[#FAF7F2]'
              }`}
            >
              <div
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition ${
                  active
                    ? 'bg-[#B8863B] text-[#171412]'
                    : 'bg-white/6 text-stone-400 group-hover:text-[#D5AB67]'
                }`}
              >
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-xs font-bold">{item.label}</p>
                <p
                  className={`truncate text-[10px] ${
                    active ? 'text-[#F6ECDA]/85' : 'text-stone-500'
                  }`}
                >
                  {item.desc}
                </p>
              </div>
            </Link>
          );
        })}
      </nav>

      {/* Perfil y cierre */}
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-white/10 bg-[#241F1C] p-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#B8863B]/20 text-xs font-extrabold text-[#D5AB67] ring-1 ring-[#B8863B]/40">
            {iniciales}
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#FAF7F2]">{usuario?.nombre_completo}</p>
            <p className="truncate text-[11px] font-semibold text-[#D5AB67]">
              {usuario?.rol}
              {usuario?.pisos?.length > 0 &&
                ` · ${usuario.pisos.map((p) => `P${p.numero}`).join(', ')}`}
            </p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/5 py-2.5 text-xs font-bold text-stone-300 transition hover:border-[#7C1D24] hover:bg-[#7C1D24]/30 hover:text-white"
        >
          <LogOut className="h-3.5 w-3.5" />
          Cerrar Sesión
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#FAF7F2] text-[#171412]">
      {/* Sidebar escritorio */}
      <aside className="hidden w-64 shrink-0 lg:fixed lg:inset-y-0 lg:left-0 lg:block">
        {SidebarContent}
      </aside>

      {/* Sidebar móvil */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[82vw] shadow-2xl">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/55 backdrop-blur-xs"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      {/* Workspace */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-30 border-b border-[#E8E1D7] bg-white/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                aria-label="Abrir menú lateral"
                onClick={() => setSidebarOpen(true)}
                className="shrink-0 rounded-xl border border-[#E8E1D7] p-2 text-stone-700 hover:bg-[#FAF7F2] lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-semibold leading-none tracking-tight text-[#171412] sm:text-2xl">
                  {title}
                </h1>
                {subtitle && (
                  <p className="mt-1 truncate text-[11px] text-stone-500 sm:text-xs">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="hidden shrink-0 items-center gap-2 rounded-full border border-[#E8E1D7] bg-[#FAF7F2] px-3 py-1.5 sm:flex">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#171412] text-[10px] font-extrabold text-[#D5AB67]">
                {iniciales}
              </span>
              <div className="text-left leading-tight">
                <p className="text-[11px] font-bold text-[#171412]">{usuario?.nombre_completo}</p>
                <p className="text-[10px] font-semibold text-[#9A6E2D]">{usuario?.rol}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
