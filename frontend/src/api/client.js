import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';
const REQUEST_TIMEOUT_MS = 45000; // Tolera reactivación inicial (cold start) en planes gratuitos como Render

export const publicApi = axios.create({ baseURL: BASE_URL, timeout: REQUEST_TIMEOUT_MS });

export const staffApi = axios.create({ baseURL: BASE_URL, timeout: REQUEST_TIMEOUT_MS });
staffApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('ebs_staff_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const clienteApi = axios.create({ baseURL: BASE_URL, timeout: REQUEST_TIMEOUT_MS });
clienteApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('ebs_mesa_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export function extractErrorMessage(err, fallback = 'Ocurrió un error inesperado.') {
  const data = err?.response?.data;
  if (data?.details && Array.isArray(data.details) && data.details.length > 0) {
    return `${data.error}: ${data.details.map((d) => d.mensaje).join(' ')}`;
  }
  return data?.error || err?.message || fallback;
}
