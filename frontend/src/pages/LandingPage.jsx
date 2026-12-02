import { useEffect, useState, useCallback, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Calendar,
  Clock,
  Users,
  MapPin,
  Phone,
  CheckCircle2,
  QrCode,
  Search,
  Copy,
  Check,
  Building2,
  XCircle,
  ArrowRight,
  Sparkles,
  MessageCircle,
  Share2,
} from 'lucide-react';
import { publicApi, extractErrorMessage } from '../api/client.js';
import { formatSoles } from '../utils/format.js';
import { buildMensajeReservaWhatsApp, buildWhatsAppUrl } from '../utils/whatsapp.js';
import { BrandLockup, BrandEmblem } from '../components/BrandMark.jsx';
import DishImage from '../components/DishImage.jsx';
import FormError from '../components/FormError.jsx';
import { MenuGridSkeleton } from '../components/Skeletons.jsx';
import {
  fechaHoyISO,
  reservaSchema,
  consultarReservaSchema,
  cancelarReservaSchema,
} from '../validations/schemas.js';

const HORARIOS_RESERVA = [
  '12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00',
  '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30',
];

const IMAGENES_PISO = {
  1: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=1000&q=85',
  2: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=85',
  3: 'https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=1000&q=85',
};

const AMBIENTE_SUBTITULO = {
  1: 'Cocina de Salón & Barra',
  2: 'Mesas Amplias & Brasas',
  3: 'Vista Abierta & Celebraciones',
};

const ESTADO_RESERVA_BADGE = {
  PENDIENTE: 'bg-[#FBF4E6] text-[#9A6518] ring-1 ring-[#E6CFA3]',
  CONFIRMADA: 'bg-[#ECF6F2] text-[#1E6B52] ring-1 ring-[#BFE2D5]',
  CHECKIN: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  COMPLETADA: 'bg-[#F3EDE3] text-stone-700 ring-1 ring-[#E8E1D7]',
  CANCELADA: 'bg-[#FBF2F2] text-[#7C1D24] ring-1 ring-[#E9C6C8]',
  NO_SHOW: 'bg-stone-100 text-stone-600 ring-1 ring-stone-200',
};

export default function LandingPage() {
  const [pisos, setPisos] = useState([]);
  const [restaurante, setRestaurante] = useState(null);
  const [categorias, setCategorias] = useState([]);
  const [platos, setPlatos] = useState([]);
  const [catActiva, setCatActiva] = useState('DESTACADOS');

  const [reservaTab, setReservaTab] = useState('nueva');
  const [disponibilidad, setDisponibilidad] = useState(null);
  const [errorReserva, setErrorReserva] = useState(null);
  const [reservaConfirmada, setReservaConfirmada] = useState(null);
  const [copiado, setCopiado] = useState(false);

  const [reservaEncontrada, setReservaEncontrada] = useState(null);
  const [errorConsulta, setErrorConsulta] = useState(null);
  const [msgCancel, setMsgCancel] = useState(null);

  // Formulario 1: Nueva Reserva (React Hook Form + Zod)
  const reservaForm = useForm({
    resolver: zodResolver(reservaSchema),
    mode: 'onTouched',
    defaultValues: {
      piso_id: '',
      fecha_reserva: fechaHoyISO(),
      hora_reserva: '13:00',
      cantidad_personas: 4,
      nombre_cliente: '',
      telefono: '',
      email: '',
      notas: '',
    },
  });

  // Formulario 2: Consultar Reserva
  const consultaForm = useForm({
    resolver: zodResolver(consultarReservaSchema),
    mode: 'onTouched',
    defaultValues: { codigo: '' },
  });

  // Formulario 3: Cancelar Reserva
  const cancelarForm = useForm({
    resolver: zodResolver(cancelarReservaSchema),
    mode: 'onTouched',
    defaultValues: { telefono: '' },
  });

  const watchedPisoId = reservaForm.watch('piso_id');
  const watchedFecha = reservaForm.watch('fecha_reserva');
  const watchedHora = reservaForm.watch('hora_reserva');
  const watchedPersonas = reservaForm.watch('cantidad_personas');

  useEffect(() => {
    Promise.all([publicApi.get('/pisos'), publicApi.get('/carta?soloDisponibles=true')])
      .then(([pRes, cRes]) => {
        const listaPisos = pRes.data.pisos || [];
        setPisos(listaPisos);
        setRestaurante(pRes.data.restaurante || null);
        if (listaPisos.length > 0) {
          reservaForm.setValue('piso_id', String(listaPisos[0].id));
        }
        setCategorias(cRes.data.categorias || []);
        setPlatos(cRes.data.platos || []);
      })
      .catch(() => {});
  }, [reservaForm]);

  const verificarDisponibilidad = useCallback(async () => {
    if (!watchedFecha || !watchedHora || !watchedPersonas) return;
    try {
      const { data } = await publicApi.get(
        `/reservas/disponibilidad?fecha=${watchedFecha}&hora=${watchedHora}&personas=${watchedPersonas}`
      );
      setDisponibilidad(data);
    } catch {
      setDisponibilidad(null);
    }
  }, [watchedFecha, watchedHora, watchedPersonas]);

  useEffect(() => {
    verificarDisponibilidad();
  }, [verificarDisponibilidad]);

  const onSubmitReserva = async (values) => {
    setErrorReserva(null);
    try {
      const { data } = await publicApi.post('/reservas', {
        ...values,
        piso_id: Number(values.piso_id),
        cantidad_personas: Number(values.cantidad_personas),
      });
      setReservaConfirmada(data.reserva);
      reservaForm.reset({
        piso_id: values.piso_id,
        fecha_reserva: values.fecha_reserva,
        hora_reserva: values.hora_reserva,
        cantidad_personas: values.cantidad_personas,
        nombre_cliente: '',
        telefono: '',
        email: '',
        notas: '',
      });
      verificarDisponibilidad();
    } catch (err) {
      setErrorReserva(extractErrorMessage(err, 'No se pudo completar tu reserva.'));
    }
  };

  const onSubmitConsulta = async ({ codigo }) => {
    setErrorConsulta(null);
    setMsgCancel(null);
    setReservaEncontrada(null);
    cancelarForm.reset();
    try {
      const { data } = await publicApi.get(
        `/reservas/consultar/${encodeURIComponent(codigo.trim().toUpperCase())}`
      );
      setReservaEncontrada(data.reserva);
    } catch (err) {
      setErrorConsulta(extractErrorMessage(err, 'Código de reserva no encontrado.'));
    }
  };

  const onSubmitCancelar = async ({ telefono }) => {
    if (!reservaEncontrada) return;
    setErrorConsulta(null);
    try {
      const { data } = await publicApi.patch(
        `/reservas/consultar/${encodeURIComponent(reservaEncontrada.codigo)}/cancelar`,
        { telefono }
      );
      setMsgCancel(data.mensaje);
      setReservaEncontrada((prev) => ({ ...prev, estado: 'CANCELADA' }));
      cancelarForm.reset();
    } catch (err) {
      setErrorConsulta(extractErrorMessage(err));
    }
  };

  const seleccionarPisoYReservar = (pisoId) => {
    setReservaTab('nueva');
    setReservaConfirmada(null);
    reservaForm.setValue('piso_id', String(pisoId), { shouldValidate: true });
    document.getElementById('reservar')?.scrollIntoView({ behavior: 'smooth' });
  };

  const platosPreview = useMemo(
    () =>
      catActiva === 'DESTACADOS'
        ? platos.filter((p) => p.destacado).slice(0, 6)
        : platos.filter((p) => String(p.categoria_id) === String(catActiva)).slice(0, 6),
    [platos, catActiva]
  );

  const pisoActual = pisos.find((p) => String(p.id) === String(watchedPisoId));
  const pisoDispSeleccionado = disponibilidad?.pisos?.find(
    (p) => String(p.id) === String(watchedPisoId)
  );

  const { errors: rErr, isSubmitting: rSub } = reservaForm.formState;

  return (
    <div className="min-h-screen bg-[#FAF7F2] text-[#171412]">
      {/* Navegación Editorial */}
      <nav className="sticky top-0 z-40 border-b border-[#E8E1D7]/90 bg-[#FAF7F2]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3.5">
          <a href="#" className="focus:outline-none">
            <BrandLockup theme="light" size="sm" subtitle="Alta Cocina Criolla & Parrillas" />
          </a>

          <div className="hidden items-center gap-8 text-xs font-semibold tracking-wide text-stone-600 md:flex">
            <a href="#ambientes" className="transition hover:text-[#7C1D24]">
              Nuestros 3 Pisos
            </a>
            <a href="#carta" className="transition hover:text-[#7C1D24]">
              La Carta
            </a>
            <button
              onClick={() => {
                setReservaTab('consultar');
                document.getElementById('reservar')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="transition hover:text-[#7C1D24]"
            >
              Mi Reserva
            </button>
          </div>

          <a
            href="#reservar"
            onClick={() => setReservaTab('nueva')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#7C1D24] px-4 py-2 text-xs font-bold tracking-wide text-[#FAF7F2] shadow-xs transition hover:bg-[#5C141A] sm:gap-2 sm:px-5 sm:py-2.5"
          >
            <Calendar className="h-3.5 w-3.5 text-[#D5AB67]" />
            <span>Reservar</span>
            <span className="hidden sm:inline">Mesa</span>
          </a>
        </div>
      </nav>

      {/* Hero Alta Gastronomía */}
      <header className="relative overflow-hidden bg-[#171412] text-[#FAF7F2]">
        <img
          src="/images/platos/bife-ancho.jpg"
          alt="Parrilla al carbón y gastronomía peruana"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#171412] via-[#1B1412]/88 to-[#171412]/50" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#171412] to-transparent" />

        <div className="relative mx-auto max-w-6xl px-5 pt-20 pb-28 sm:pt-28 sm:pb-32">
          <div className="max-w-2xl space-y-6">
            <div className="inline-flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.22em] text-[#D5AB67]">
              <span className="h-px w-8 bg-[#B8863B]" />
              Lima, Perú · Tres Niveles Gastronómicos
            </div>

            <h1 className="font-display text-5xl font-semibold leading-[1.06] tracking-tight sm:text-6xl lg:text-[4.25rem]">
              Tradición criolla y fuego al carbón en{' '}
              <span className="italic text-[#D5AB67]">cada mesa.</span>
            </h1>

            <p className="max-w-xl text-sm leading-relaxed text-stone-300 sm:text-base">
              Tres salones diseñados para celebrar el buen comer peruano: cocina criolla de receta
              clásica, cortes madurados a la brasa y bebidas artesanales de la casa.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <a
                href="#reservar"
                onClick={() => setReservaTab('nueva')}
                className="inline-flex items-center gap-2 rounded-full bg-[#B8863B] px-7 py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#171412] shadow-lg transition hover:bg-[#D5AB67]"
              >
                Reservar una Mesa
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#carta"
                className="inline-flex items-center gap-2 rounded-full border border-[#FAF7F2]/25 bg-white/5 px-7 py-3.5 text-xs font-bold uppercase tracking-wider text-[#FAF7F2] backdrop-blur-xs transition hover:border-[#D5AB67]/60 hover:bg-white/10"
              >
                Explorar la Carta
              </a>
            </div>
          </div>
        </div>
      </header>

      {/* Franja flotante de hospitalidad */}
      <div className="relative z-10 mx-auto -mt-12 max-w-6xl px-5">
        <div className="grid gap-4 rounded-2xl border border-[#E8E1D7] bg-white p-5 shadow-md sm:grid-cols-3 sm:divide-x sm:divide-[#EFE9E0]">
          <div className="flex items-center gap-3.5 sm:px-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F6ECDA] text-[#9A6E2D]">
              <Clock className="h-5 w-5" />
            </div>
            <div className="text-xs">
              <p className="font-bold uppercase tracking-wider text-stone-400">Horario</p>
              <p className="mt-0.5 font-semibold text-[#171412]">Lun – Dom · 11:30 a 22:30</p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 sm:px-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBF2F2] text-[#7C1D24]">
              <MapPin className="h-5 w-5" />
            </div>
            <div className="text-xs">
              <p className="font-bold uppercase tracking-wider text-stone-400">Ubicación</p>
              <p className="mt-0.5 font-semibold text-[#171412]">
                {restaurante?.address || 'Av. Gastronomía Peruana 450, Lima'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3.5 sm:px-5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3EDE3] text-[#171412]">
              <QrCode className="h-5 w-5 text-[#B8863B]" />
            </div>
            <div className="text-xs">
              <p className="font-bold uppercase tracking-wider text-stone-400">¿Ya estás en el local?</p>
              <p className="mt-0.5 font-semibold text-[#171412]">
                Escanea el QR físico de tu mesa para pedir
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* SECCIÓN 1: LOS 3 PISOS */}
      <section id="ambientes" className="mx-auto max-w-6xl px-5 py-20">
        <div className="mb-12 flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-xl">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9A6E2D]">
              Arquitectura de Salón
            </p>
            <h2 className="font-display mt-2 text-4xl font-semibold text-[#171412] sm:text-5xl">
              Tres pisos, tres experiencias
            </h2>
          </div>
          <p className="max-w-sm text-xs leading-relaxed text-stone-500">
            Cada nivel cuenta con atención dedicada de mozos y servicio ágil directo desde
            nuestra cocina y parrilla al carbón.
          </p>
        </div>

        <div className="grid gap-7 md:grid-cols-3">
          {pisos.map((piso) => (
            <article
              key={piso.id}
              className="group flex flex-col overflow-hidden rounded-2xl border border-[#E8E1D7] bg-white shadow-2xs transition duration-300 hover:-translate-y-1 hover:shadow-lg"
            >
              <div className="relative h-56 overflow-hidden bg-[#171412]">
                <img
                  src={IMAGENES_PISO[piso.numero] || IMAGENES_PISO[1]}
                  alt={piso.nombre}
                  className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#171412]/80 via-[#171412]/15 to-transparent" />
                <div className="absolute right-4 bottom-3.5 left-4 flex items-end justify-between text-white">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D5AB67]">
                      {AMBIENTE_SUBTITULO[piso.numero] || 'Salón'}
                    </p>
                    <h3 className="font-display text-2xl font-semibold leading-tight">
                      {piso.nombre}
                    </h3>
                  </div>
                  <span className="font-display text-3xl font-semibold text-[#D5AB67]/90">
                    0{piso.numero}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col p-6">
                <p className="flex-1 text-xs leading-relaxed text-stone-600">{piso.descripcion}</p>
                <div className="mt-5 flex items-center justify-between border-t border-[#F0EAE0] pt-4">
                  <span className="flex items-center gap-1.5 text-xs font-medium text-stone-500">
                    <Users className="h-3.5 w-3.5 text-[#B8863B]" />
                    Hasta {piso.capacidad_maxima} comensales/mesa
                  </span>
                  <button
                    onClick={() => seleccionarPisoYReservar(piso.id)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#7C1D24] transition hover:text-[#5C141A]"
                  >
                    Reservar
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="divider-gold mx-auto max-w-6xl" />

      {/* SECCIÓN 2: CARTA DE REFERENCIA */}
      <section id="carta" className="mx-auto max-w-6xl px-5 py-20">
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9A6E2D]">
              Selección Gastronómica
            </p>
            <h2 className="font-display mt-2 text-4xl font-semibold text-[#171412] sm:text-5xl">
              Nuestra Carta
            </h2>
            <p className="mt-1.5 text-xs text-stone-500">
              Precios en Soles (PEN) con IGV 18% incluido · Vista referencial previa a tu visita.
            </p>
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            <button
              onClick={() => setCatActiva('DESTACADOS')}
              className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                catActiva === 'DESTACADOS'
                  ? 'bg-[#171412] text-[#D5AB67]'
                  : 'border border-[#E8E1D7] bg-white text-stone-600 hover:border-[#B8863B]'
              }`}
            >
              Especialidades
            </button>
            {categorias.map((c) => (
              <button
                key={c.id}
                onClick={() => setCatActiva(String(c.id))}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
                  catActiva === String(c.id)
                    ? 'bg-[#171412] text-[#D5AB67]'
                    : 'border border-[#E8E1D7] bg-white text-stone-600 hover:border-[#B8863B]'
                }`}
              >
                {c.nombre}
              </button>
            ))}
          </div>
        </div>

        {platos.length === 0 ? (
          <MenuGridSkeleton count={6} />
        ) : (
        <div className="grid gap-5 sm:grid-cols-2">
          {platosPreview.map((plato) => (
            <div
              key={plato.id}
              className="group flex gap-4 rounded-2xl border border-[#E8E1D7] bg-white p-4 shadow-2xs transition hover:border-[#D5AB67]/80"
            >
              <DishImage
                src={plato.imagen_url}
                alt={plato.nombre}
                fallbackText={plato.nombre}
                className="h-24 w-24 shrink-0 rounded-xl sm:h-28 sm:w-28"
              />
              <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display text-xl font-semibold leading-tight text-[#171412] group-hover:text-[#7C1D24]">
                      {plato.nombre}
                    </h3>
                    <span className="tabular-nums shrink-0 text-sm font-extrabold text-[#7C1D24]">
                      {formatSoles(plato.precio)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-stone-500">
                    {plato.descripcion}
                  </p>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="rounded-full bg-[#F3EDE3] px-2.5 py-0.5 font-semibold text-stone-600">
                    {plato.categoria_nombre}
                  </span>
                  {plato.porciones > 1 && (
                    <span className="rounded-full bg-[#F6ECDA] px-2.5 py-0.5 font-bold text-[#9A6E2D]">
                      Para compartir ({plato.porciones})
                    </span>
                  )}
                  {plato.permite_termino && (
                    <span className="text-[11px] font-semibold text-[#7C1D24]">
                      · Término a elección
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
        )}
      </section>

      {/* SECCIÓN 3: ESTUDIO DE RESERVAS (React Hook Form + Zod) */}
      <section id="reservar" className="border-t border-[#E8E1D7] bg-[#F3EDE3]/60 py-20">
        <div className="mx-auto max-w-5xl px-5">
          <div className="mb-10 text-center">
            <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#9A6E2D]">
              Hospitalidad & Reservas
            </p>
            <h2 className="font-display mt-2 text-4xl font-semibold text-[#171412] sm:text-5xl">
              Reserva tu mesa en segundos
            </h2>
            <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-stone-500 sm:text-sm">
              Asignación automática de mesa disponible en el piso que elijas, con confirmación
              inmediata.
            </p>
          </div>

          <div className="overflow-hidden rounded-3xl border border-[#E8E1D7] bg-white shadow-lg">
            <div className="grid grid-cols-2 border-b border-[#E8E1D7] bg-[#FAF7F2]">
              <button
                onClick={() => setReservaTab('nueva')}
                className={`flex items-center justify-center gap-2 py-4 text-xs font-bold uppercase tracking-wider transition ${
                  reservaTab === 'nueva'
                    ? 'border-b-2 border-[#7C1D24] bg-white text-[#7C1D24]'
                    : 'text-stone-500 hover:text-[#171412]'
                }`}
              >
                <Calendar className="h-4 w-4" />
                Nueva Reserva
              </button>
              <button
                onClick={() => setReservaTab('consultar')}
                className={`flex items-center justify-center gap-2 py-4 text-xs font-bold uppercase tracking-wider transition ${
                  reservaTab === 'consultar'
                    ? 'border-b-2 border-[#7C1D24] bg-white text-[#7C1D24]'
                    : 'text-stone-500 hover:text-[#171412]'
                }`}
              >
                <Search className="h-4 w-4" />
                Consultar o Cancelar
              </button>
            </div>

            {reservaTab === 'nueva' ? (
              reservaConfirmada ? (
                <div className="p-8 sm:p-12">
                  <div className="mx-auto max-w-lg space-y-6 text-center">
                    <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#ECF6F2] text-[#1E6B52] ring-1 ring-[#BFE2D5]">
                      <CheckCircle2 className="h-8 w-8" />
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#1E6B52]">
                        Reserva Confirmada
                      </p>
                      <h3 className="font-display mt-1 text-3xl font-semibold text-[#171412]">
                        ¡Te esperamos en El Buen Sabor!
                      </h3>
                      <p className="mt-1 text-xs text-stone-500">
                        Muestra este código al llegar a nuestro salón para ubicarte en tu mesa.
                      </p>
                    </div>

                    <div className="rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2] p-6">
                      <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-stone-400">
                        Código de Reserva
                      </p>
                      <div className="mt-2 flex items-center justify-center gap-2.5">
                        <span className="font-mono text-3xl font-extrabold tracking-widest text-[#7C1D24]">
                          {reservaConfirmada.codigo}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(reservaConfirmada.codigo);
                            setCopiado(true);
                            setTimeout(() => setCopiado(false), 2000);
                          }}
                          className="rounded-lg border border-[#E8E1D7] bg-white p-2 text-stone-600 transition hover:border-[#B8863B]"
                          title="Copiar código"
                        >
                          {copiado ? (
                            <Check className="h-4 w-4 text-[#1E6B52]" />
                          ) : (
                            <Copy className="h-4 w-4" />
                          )}
                        </button>
                      </div>

                      <div className="divider-gold my-5" />

                      <div className="grid grid-cols-2 gap-4 text-left text-xs">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                            Titular
                          </span>
                          <p className="mt-0.5 font-bold text-[#171412]">
                            {reservaConfirmada.nombre_cliente}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                            Fecha y Hora
                          </span>
                          <p className="mt-0.5 font-bold text-[#171412] tabular-nums">
                            {reservaConfirmada.fecha_reserva} · {reservaConfirmada.hora_reserva}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                            Ubicación Asignada
                          </span>
                          <p className="mt-0.5 font-bold text-[#171412]">
                            Piso {reservaConfirmada.piso_numero} · {reservaConfirmada.mesa_codigo}
                          </p>
                        </div>
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400">
                            Comensales
                          </span>
                          <p className="mt-0.5 font-bold text-[#171412]">
                            {reservaConfirmada.cantidad_personas} persona(s)
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      <a
                        href={buildWhatsAppUrl(
                          buildMensajeReservaWhatsApp(reservaConfirmada, restaurante),
                          reservaConfirmada.telefono
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-full bg-[#1E8E4E] px-6 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-sm transition hover:bg-[#17743E]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Guardar en mi WhatsApp
                      </a>
                      <a
                        href={buildWhatsAppUrl(
                          buildMensajeReservaWhatsApp(reservaConfirmada, restaurante)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-full border border-[#DFD7CB] bg-white px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#171412] transition hover:border-[#1E8E4E] hover:text-[#1E8E4E]"
                      >
                        <Share2 className="h-3.5 w-3.5" />
                        Compartir
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => setReservaConfirmada(null)}
                      className="rounded-full bg-[#171412] px-7 py-3 text-xs font-bold uppercase tracking-wider text-[#D5AB67] transition hover:bg-[#241F1C]"
                    >
                      Realizar otra reserva
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid lg:grid-cols-12">
                  {/* Resumen oscuro editorial */}
                  <div className="flex flex-col justify-between bg-[#171412] p-7 text-[#FAF7F2] lg:col-span-4">
                    <div className="space-y-5">
                      <BrandEmblem size={42} variant="dark" />
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#D5AB67]">
                          Resumen de tu Visita
                        </p>
                        <h3 className="font-display mt-1 text-2xl font-semibold">
                          {pisoActual
                            ? `Piso ${pisoActual.numero} · ${pisoActual.nombre}`
                            : 'El Buen Sabor'}
                        </h3>
                      </div>

                      <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-stone-400">Fecha</span>
                          <span className="font-bold tabular-nums">{watchedFecha}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-stone-400">Hora</span>
                          <span className="font-bold tabular-nums">{watchedHora} hrs</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-stone-400">Personas</span>
                          <span className="font-bold">{watchedPersonas} comensales</span>
                        </div>
                        <div className="flex items-center justify-between border-t border-white/10 pt-2.5">
                          <span className="text-stone-400">Disponibilidad</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                              !pisoDispSeleccionado || pisoDispSeleccionado.disponible
                                ? 'bg-[#1E6B52]/30 text-emerald-300'
                                : 'bg-red-900/60 text-red-200'
                            }`}
                          >
                            {!pisoDispSeleccionado || pisoDispSeleccionado.disponible
                              ? `${pisoDispSeleccionado?.mesas_libres ?? 'Varias'} mesa(s) libre(s)`
                              : 'Sin mesas en este horario'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="mt-8 space-y-2 border-t border-white/10 pt-5 text-[11px] text-stone-400">
                      <p className="flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-[#D5AB67]" />
                        Tolerancia de llegada: 15 minutos.
                      </p>
                      <p className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 text-[#D5AB67]" />
                        Grupos mayores a 8 pers.: {restaurante?.phone || '(01) 456-7890'}
                      </p>
                    </div>
                  </div>

                  {/* Formulario validado con React Hook Form + Zod */}
                  <form
                    onSubmit={reservaForm.handleSubmit(onSubmitReserva)}
                    noValidate
                    className="space-y-5 p-7 sm:p-8 lg:col-span-8"
                  >
                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Fecha *
                        </label>
                        <input
                          type="date"
                          min={fechaHoyISO()}
                          {...reservaForm.register('fecha_reserva')}
                          className={`w-full rounded-xl border bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm font-medium focus:bg-white focus:outline-none ${
                            rErr.fecha_reserva
                              ? 'border-[#7C1D24]'
                              : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                          }`}
                        />
                        <FormError error={rErr.fecha_reserva} />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Hora *
                        </label>
                        <select
                          {...reservaForm.register('hora_reserva')}
                          className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm font-medium focus:border-[#7C1D24] focus:bg-white focus:outline-none"
                        >
                          {HORARIOS_RESERVA.map((h) => (
                            <option key={h} value={h}>
                              {h} hrs
                            </option>
                          ))}
                        </select>
                        <FormError error={rErr.hora_reserva} />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Personas *
                        </label>
                        <select
                          {...reservaForm.register('cantidad_personas')}
                          className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm font-medium focus:border-[#7C1D24] focus:bg-white focus:outline-none"
                        >
                          {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                            <option key={n} value={n}>
                              {n} {n === 1 ? 'persona' : 'personas'}
                            </option>
                          ))}
                        </select>
                        <FormError error={rErr.cantidad_personas} />
                      </div>
                    </div>

                    {/* Pisos */}
                    <div>
                      <label className="mb-2 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                        Salón / Piso de preferencia *
                      </label>
                      <input type="hidden" {...reservaForm.register('piso_id')} />
                      <div className="grid gap-2.5 sm:grid-cols-3">
                        {pisos.map((p) => {
                          const infoDisp = disponibilidad?.pisos?.find((x) => x.id === p.id);
                          const disponible = infoDisp ? infoDisp.disponible : true;
                          const active = String(watchedPisoId) === String(p.id);
                          return (
                            <button
                              type="button"
                              key={p.id}
                              onClick={() =>
                                reservaForm.setValue('piso_id', String(p.id), {
                                  shouldValidate: true,
                                })
                              }
                              className={`rounded-2xl border p-3.5 text-left transition ${
                                active
                                  ? 'border-[#7C1D24] bg-[#FBF2F2]/70 ring-1 ring-[#7C1D24]'
                                  : 'border-[#E8E1D7] bg-white hover:border-[#B8863B]'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="flex items-center gap-1 text-xs font-extrabold text-[#171412]">
                                  <Building2 className="h-3.5 w-3.5 text-[#7C1D24]" />
                                  Piso {p.numero}
                                </span>
                                <span
                                  className={`h-2 w-2 rounded-full ${
                                    disponible ? 'bg-[#1E6B52]' : 'bg-red-500'
                                  }`}
                                />
                              </div>
                              <p className="mt-1 truncate text-xs font-semibold text-stone-700">
                                {p.nombre}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                      <FormError error={rErr.piso_id} />
                    </div>

                    {/* Contacto */}
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Nombre completo *
                        </label>
                        <input
                          type="text"
                          {...reservaForm.register('nombre_cliente')}
                          placeholder="Ej. María Fernanda Torres"
                          className={`w-full rounded-xl border bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none ${
                            rErr.nombre_cliente
                              ? 'border-[#7C1D24]'
                              : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                          }`}
                        />
                        <FormError error={rErr.nombre_cliente} />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Teléfono / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          {...reservaForm.register('telefono')}
                          placeholder="Ej. 987 654 321"
                          className={`w-full rounded-xl border bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none ${
                            rErr.telefono
                              ? 'border-[#7C1D24]'
                              : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                          }`}
                        />
                        <FormError error={rErr.telefono} />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Correo (opcional)
                        </label>
                        <input
                          type="email"
                          {...reservaForm.register('email')}
                          placeholder="correo@ejemplo.com"
                          className={`w-full rounded-xl border bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm focus:bg-white focus:outline-none ${
                            rErr.email
                              ? 'border-[#7C1D24]'
                              : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                          }`}
                        />
                        <FormError error={rErr.email} />
                      </div>
                      <div>
                        <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-stone-500">
                          Ocasión o nota (opcional)
                        </label>
                        <input
                          type="text"
                          {...reservaForm.register('notas')}
                          placeholder="Cumpleaños, silla de bebé..."
                          className="w-full rounded-xl border border-[#DFD7CB] bg-[#FAF7F2]/70 px-3.5 py-2.5 text-sm focus:border-[#7C1D24] focus:bg-white focus:outline-none"
                        />
                        <FormError error={rErr.notas} />
                      </div>
                    </div>

                    {errorReserva && (
                      <div className="rounded-xl border border-[#E9C6C8] bg-[#FBF2F2] px-4 py-3 text-xs font-semibold text-[#7C1D24]">
                        {errorReserva}
                      </div>
                    )}

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        disabled={
                          rSub ||
                          !watchedPisoId ||
                          (pisoDispSeleccionado && !pisoDispSeleccionado.disponible)
                        }
                        className="inline-flex items-center gap-2 rounded-full bg-[#7C1D24] px-8 py-3.5 text-xs font-extrabold uppercase tracking-wider text-[#FAF7F2] shadow-sm transition hover:bg-[#5C141A] disabled:cursor-not-allowed disabled:bg-stone-300"
                      >
                        {rSub ? 'Confirmando...' : 'Confirmar Reserva'}
                        <ArrowRight className="h-4 w-4 text-[#D5AB67]" />
                      </button>
                    </div>
                  </form>
                </div>
              )
            ) : (
              /* Consultar / Cancelar con React Hook Form + Zod */
              <div className="mx-auto max-w-lg space-y-5 p-7 sm:p-10">
                <form
                  onSubmit={consultaForm.handleSubmit(onSubmitConsulta)}
                  noValidate
                  className="space-y-1.5"
                >
                  <div className="flex gap-2">
                    <input
                      type="text"
                      {...consultaForm.register('codigo')}
                      placeholder="Código de reserva (ej. RES-A1B2C3)"
                      className={`flex-1 rounded-xl border bg-[#FAF7F2]/70 px-4 py-2.5 font-mono text-sm uppercase focus:bg-white focus:outline-none ${
                        consultaForm.formState.errors.codigo
                          ? 'border-[#7C1D24]'
                          : 'border-[#DFD7CB] focus:border-[#7C1D24]'
                      }`}
                    />
                    <button
                      type="submit"
                      disabled={consultaForm.formState.isSubmitting}
                      className="rounded-xl bg-[#171412] px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-[#D5AB67] transition hover:bg-[#241F1C]"
                    >
                      {consultaForm.formState.isSubmitting ? 'Buscando...' : 'Buscar'}
                    </button>
                  </div>
                  <FormError error={consultaForm.formState.errors.codigo} />
                </form>

                {errorConsulta && (
                  <div className="rounded-xl border border-[#E9C6C8] bg-[#FBF2F2] px-4 py-3 text-xs font-semibold text-[#7C1D24]">
                    {errorConsulta}
                  </div>
                )}
                {msgCancel && (
                  <div className="rounded-xl border border-[#BFE2D5] bg-[#ECF6F2] px-4 py-3 text-xs font-semibold text-[#1E6B52]">
                    {msgCancel}
                  </div>
                )}

                {reservaEncontrada && (
                  <div className="space-y-4 rounded-2xl border border-[#E8E1D7] bg-[#FAF7F2] p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-lg font-extrabold text-[#171412]">
                        {reservaEncontrada.codigo}
                      </span>
                      <span
                        className={`rounded-full px-3 py-1 text-[10px] font-extrabold ${
                          ESTADO_RESERVA_BADGE[reservaEncontrada.estado] || 'bg-stone-200'
                        }`}
                      >
                        {reservaEncontrada.estado}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-[10px] font-bold uppercase text-stone-400">
                          Titular
                        </span>
                        <p className="font-bold text-[#171412]">{reservaEncontrada.nombre_cliente}</p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-stone-400">
                          Fecha y Hora
                        </span>
                        <p className="font-bold text-[#171412] tabular-nums">
                          {reservaEncontrada.fecha_reserva} · {reservaEncontrada.hora_reserva}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-stone-400">
                          Salón / Mesa
                        </span>
                        <p className="font-bold text-[#171412]">
                          Piso {reservaEncontrada.piso_numero} · {reservaEncontrada.mesa_codigo}
                        </p>
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase text-stone-400">
                          Personas
                        </span>
                        <p className="font-bold text-[#171412]">
                          {reservaEncontrada.cantidad_personas}
                        </p>
                      </div>
                    </div>

                    {['PENDIENTE', 'CONFIRMADA'].includes(reservaEncontrada.estado) && (
                      <a
                        href={buildWhatsAppUrl(
                          buildMensajeReservaWhatsApp(reservaEncontrada, restaurante)
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E8E4E] px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-[#17743E]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Enviar / Compartir reserva por WhatsApp
                      </a>
                    )}

                    {['PENDIENTE', 'CONFIRMADA'].includes(reservaEncontrada.estado) && (
                      <form
                        onSubmit={cancelarForm.handleSubmit(onSubmitCancelar)}
                        noValidate
                        className="border-t border-[#E8E1D7] pt-4"
                      >
                        <p className="mb-2 text-xs font-semibold text-stone-600">
                          ¿Necesitas cancelar? Confirma el teléfono con el que reservaste:
                        </p>
                        <div className="flex gap-2">
                          <input
                            type="tel"
                            {...cancelarForm.register('telefono')}
                            placeholder="Teléfono registrado"
                            className="flex-1 rounded-xl border border-[#DFD7CB] bg-white px-3 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={cancelarForm.formState.isSubmitting}
                            className="inline-flex items-center gap-1 rounded-xl bg-[#7C1D24] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#5C141A]"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancelar
                          </button>
                        </div>
                        <FormError error={cancelarForm.formState.errors.telefono} />
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Footer Minimalista */}
      <footer className="bg-[#171412] py-12 text-stone-400">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-5">
          <BrandLockup theme="dark" size="sm" subtitle="Alta Cocina Criolla & Parrillas" />
          <div className="text-right text-xs">
            <p className="text-stone-300">
              {restaurante?.address || 'Av. Gastronomía Peruana 450, Lima - Perú'} ·{' '}
              {restaurante?.phone || '(01) 456-7890'}
            </p>
            <p className="mt-1 text-[11px] text-stone-500">
              © {new Date().getFullYear()} {restaurante?.name || 'EL BUEN SABOR S.A.C.'} · Todos los
              derechos reservados.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
