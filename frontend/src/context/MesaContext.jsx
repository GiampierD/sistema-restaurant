import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { publicApi, clienteApi } from '../api/client.js';

const MesaContext = createContext(null);

export function MesaProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem('ebs_mesa_token'));
  const [mesa, setMesa] = useState(() => {
    try {
      const raw = localStorage.getItem('ebs_mesa_info');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [restaurante, setRestaurante] = useState(() => {
    try {
      const raw = localStorage.getItem('ebs_restaurante_info');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [sesionCerradaMsg, setSesionCerradaMsg] = useState(null);
  const [cart, setCart] = useState([]);

  const ingresarPorQr = useCallback(async (qrToken) => {
    setSesionCerradaMsg(null);
    const { data } = await publicApi.post(`/pisos/qr/${encodeURIComponent(qrToken)}/ingresar`);
    localStorage.setItem('ebs_mesa_token', data.token);
    localStorage.setItem('ebs_mesa_info', JSON.stringify(data.mesa));
    localStorage.setItem('ebs_restaurante_info', JSON.stringify(data.restaurante));
    setToken(data.token);
    setMesa(data.mesa);
    setRestaurante(data.restaurante);
    return data.mesa;
  }, []);

  const verificarSesion = useCallback(async () => {
    if (!localStorage.getItem('ebs_mesa_token')) return null;
    try {
      const { data } = await clienteApi.get('/pisos/mi-mesa');
      setMesa(data.mesa);
      setRestaurante(data.restaurante);
      return data.mesa;
    } catch (err) {
      if (err?.response?.status === 401) {
        setSesionCerradaMsg(
          err?.response?.data?.error || 'Tu sesión de mesa fue cerrada. Vuelve a escanear el QR.'
        );
        localStorage.removeItem('ebs_mesa_token');
        setToken(null);
      }
      return null;
    }
  }, []);

  const marcarSesionCerrada = useCallback((mensaje) => {
    setSesionCerradaMsg(mensaje || 'Tu mesa fue liberada. ¡Gracias por visitar El Buen Sabor!');
    localStorage.removeItem('ebs_mesa_token');
    setToken(null);
    setCart([]);
  }, []);

  const addToCart = useCallback((plato, opciones = {}) => {
    const key = `${plato.id}::${opciones.termino_coccion || ''}::${opciones.guarnicion || ''}::${(
      opciones.notas_plato || ''
    ).trim()}`;
    const cantidadAgregar = opciones.cantidad || 1;

    setCart((prev) => {
      const idx = prev.findIndex((item) => item.key === key);
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], cantidad: updated[idx].cantidad + cantidadAgregar };
        return updated;
      }
      return [
        ...prev,
        {
          key,
          plato_id: plato.id,
          nombre: plato.nombre,
          precio: Number(plato.precio),
          imagen_url: plato.imagen_url,
          categoria_nombre: plato.categoria_nombre,
          cantidad: cantidadAgregar,
          termino_coccion: opciones.termino_coccion || null,
          guarnicion: opciones.guarnicion || null,
          notas_plato: opciones.notas_plato?.trim() || null,
        },
      ];
    });
  }, []);

  const updateCartQty = useCallback((key, delta) => {
    setCart((prev) =>
      prev
        .map((item) => (item.key === key ? { ...item, cantidad: item.cantidad + delta } : item))
        .filter((item) => item.cantidad > 0)
    );
  }, []);

  const removeFromCart = useCallback((key) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const cartTotal = useMemo(
    () => Number(cart.reduce((sum, i) => sum + i.precio * i.cantidad, 0).toFixed(2)),
    [cart]
  );

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.cantidad, 0), [cart]);

  return (
    <MesaContext.Provider
      value={{
        token,
        mesa,
        restaurante,
        sesionCerradaMsg,
        ingresarPorQr,
        verificarSesion,
        marcarSesionCerrada,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        cartTotal,
        cartCount,
      }}
    >
      {children}
    </MesaContext.Provider>
  );
}

export function useMesa() {
  const ctx = useContext(MesaContext);
  if (!ctx) throw new Error('useMesa debe usarse dentro de MesaProvider');
  return ctx;
}
