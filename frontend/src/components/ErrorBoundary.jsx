import { Component } from 'react';
import { RefreshCw, Home, AlertTriangle } from 'lucide-react';
import { BrandEmblem } from './BrandMark.jsx';

/**
 * Límite global de errores de React: evita pantallas en blanco inesperadas en producción
 * y ofrece recuperación inmediata con estética coherente de El Buen Sabor.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Error inesperado al renderizar la pantalla.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[ErrorBoundary]', error, info?.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    this.setState({ hasError: false, errorMessage: '' });
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#FAF7F2] p-6 text-center text-[#171412]">
          <div className="w-full max-w-md rounded-3xl border border-[#E8E1D7] bg-white p-8 shadow-xl">
            <div className="mx-auto flex justify-center">
              <BrandEmblem size={48} variant="light" />
            </div>

            <div className="mx-auto mt-5 inline-flex items-center gap-1.5 rounded-full bg-[#FBF2F2] px-3 py-1 text-[11px] font-bold text-[#7C1D24] ring-1 ring-[#E9C6C8]">
              <AlertTriangle className="h-3.5 w-3.5" />
              Ocurrió un inconveniente temporal
            </div>

            <h1 className="font-display mt-3 text-3xl font-semibold text-[#171412]">
              No pudimos mostrar esta pantalla
            </h1>
            <p className="mt-2 text-xs leading-relaxed text-stone-600">
              Tus pedidos y sesiones siguen seguros. Recarga la página para continuar normalmente.
            </p>

            {import.meta.env.DEV && this.state.errorMessage && (
              <p className="mt-3 rounded-xl bg-[#FAF7F2] p-2.5 font-mono text-[11px] text-stone-500 ring-1 ring-[#E8E1D7]">
                {this.state.errorMessage}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-[#7C1D24] px-5 py-3 text-xs font-extrabold uppercase tracking-wider text-white shadow-xs transition hover:bg-[#5C141A]"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Recargar página
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="flex items-center justify-center gap-2 rounded-full border border-[#DFD7CB] bg-white px-5 py-3 text-xs font-bold text-stone-700 transition hover:border-[#B8863B]"
              >
                <Home className="h-3.5 w-3.5" />
                Inicio
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
