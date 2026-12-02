import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { staffApi, publicApi } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [usuario, setUsuario] = useState(null);
  const [restaurante, setRestaurante] = useState(null);
  const [token, setToken] = useState(() => localStorage.getItem('ebs_staff_token'));
  const [loading, setLoading] = useState(true);

  const cargarPerfil = useCallback(async () => {
    const stored = localStorage.getItem('ebs_staff_token');
    if (!stored) {
      setLoading(false);
      return;
    }
    try {
      const { data } = await staffApi.get('/auth/me');
      setUsuario(data.usuario);
      setRestaurante(data.restaurante);
      setToken(stored);
    } catch {
      localStorage.removeItem('ebs_staff_token');
      setUsuario(null);
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    cargarPerfil();
  }, [cargarPerfil]);

  const login = async (email, password) => {
    const { data } = await publicApi.post('/auth/login', { email, password });
    localStorage.setItem('ebs_staff_token', data.token);
    setToken(data.token);
    setUsuario(data.usuario);
    setRestaurante(data.restaurante);
    return data.usuario;
  };

  const logout = () => {
    localStorage.removeItem('ebs_staff_token');
    setToken(null);
    setUsuario(null);
  };

  return (
    <AuthContext.Provider value={{ usuario, restaurante, token, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return ctx;
}
