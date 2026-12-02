import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, Mail, ShieldCheck, Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { extractErrorMessage } from '../api/client.js';
import { BrandLockup, BrandEmblem } from '../components/BrandMark.jsx';
import FormError from '../components/FormError.jsx';
import { loginSchema } from '../validations/schemas.js';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState(null);
  const [verPassword, setVerPassword] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  });

  const redirigirPorRol = (rol) => {
    const rutas = {
      ADMIN: '/staff/admin',
      CAJA: '/staff/caja',
      COCINA: '/staff/cocina',
      MOZO: '/staff/mozo',
    };
    navigate(rutas[rol] || '/staff/login', { replace: true });
  };

  const onSubmit = async (values) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password);
      redirigirPorRol(user.rol);
    } catch (err) {
      setServerError(extractErrorMessage(err, 'Credenciales inválidas.'));
    }
  };

  return (
    <div className="grid min-h-screen bg-[#FAF7F2] lg:grid-cols-12">
      {/* Panel izquierdo */}
      <div className="relative hidden flex-col justify-between overflow-hidden bg-[#171412] p-12 text-[#FAF7F2] lg:col-span-5 lg:flex">
        <img
          src="/images/platos/lomo-saltado.jpg"
          alt="Gastronomía El Buen Sabor"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-20"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#171412]/95 via-[#251416]/90 to-[#171412]/95" />

        <div className="relative z-10">
          <BrandLockup theme="dark" size="md" subtitle="Sistema Interno de Gestión" />
        </div>

        <div className="relative z-10 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#B8863B]/40 bg-[#B8863B]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#D5AB67]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Personal Autorizado
          </span>
          <h1 className="font-display text-4xl font-semibold leading-tight">
            Excelencia operativa en nuestros{' '}
            <span className="italic text-[#D5AB67]">3 pisos</span> y cocina.
          </h1>
          <p className="text-sm leading-relaxed text-stone-300">
            Coordina comandas pagadas en Cocina KDS, atención y reservas por piso, validación de
            pagos en Caja con emisión de Boletas y Facturas, y analítica comercial.
          </p>
        </div>

        <div className="relative z-10 border-t border-white/10 pt-5 text-xs text-stone-400">
          Autenticación con JWT, control de acceso por roles (RBAC) y encriptación bcrypt.
        </div>
      </div>

      {/* Panel derecho: formulario de acceso corporativo */}
      <div className="flex items-center justify-center p-6 sm:p-10 lg:col-span-7">
        <div className="w-full max-w-md space-y-6">
          <div className="text-center lg:text-left">
            <div className="mb-3 flex justify-center lg:hidden">
              <BrandEmblem size={46} variant="burgundy" />
            </div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9A6E2D]">
              Portal Corporativo
            </p>
            <h2 className="font-display mt-1 text-4xl font-semibold text-[#171412]">
              Iniciar Sesión
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              Ingresa con tu correo asignado y contraseña de personal.
            </p>
          </div>

          <div className="rounded-3xl border border-[#E8E1D7] bg-white p-7 shadow-sm">
            <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                  <input
                    type="email"
                    autoComplete="email"
                    {...register('email')}
                    placeholder="nombre@elbuensabor.pe"
                    className={`w-full rounded-xl border bg-[#FAF7F2]/60 py-2.5 pr-3.5 pl-10 text-sm transition focus:bg-white focus:outline-none ${
                      errors.email
                        ? 'border-[#7C1D24] ring-1 ring-[#7C1D24]/25'
                        : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                    }`}
                  />
                </div>
                <FormError error={errors.email} />
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                  Contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-3 left-3.5 h-4 w-4 text-stone-400" />
                  <input
                    type={verPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    {...register('password')}
                    placeholder="••••••••"
                    className={`w-full rounded-xl border bg-[#FAF7F2]/60 py-2.5 pr-10 pl-10 text-sm transition focus:bg-white focus:outline-none ${
                      errors.password
                        ? 'border-[#7C1D24] ring-1 ring-[#7C1D24]/25'
                        : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                    }`}
                  />
                  <button
                    type="button"
                    aria-label={verPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    onClick={() => setVerPassword((v) => !v)}
                    className="absolute top-2.5 right-3 rounded-lg p-1 text-stone-400 transition hover:text-stone-700"
                  >
                    {verPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                <FormError error={errors.password} />
              </div>

              {serverError && (
                <div className="rounded-xl border border-[#E9C6C8] bg-[#FBF2F2] px-3.5 py-2.5 text-xs font-semibold text-[#7C1D24]">
                  {serverError}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full rounded-full bg-[#7C1D24] py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#FAF7F2] shadow-sm transition hover:bg-[#5C141A] disabled:cursor-not-allowed disabled:bg-stone-300"
              >
                {isSubmitting ? 'Verificando acceso...' : 'Ingresar al Sistema'}
              </button>
            </form>

            <div className="mt-5 border-t border-[#F0EAE0] pt-4 text-center">
              <p className="text-[11px] text-stone-400">
                Acceso exclusivo para Administración, Caja, Cocina y Salón.
              </p>
              <Link
                to="/"
                className="mt-2 inline-flex items-center gap-1.5 text-xs font-bold text-[#7C1D24] transition hover:text-[#5C141A]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver al portal público
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
