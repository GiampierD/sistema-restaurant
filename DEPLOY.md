# Guía de Despliegue — El Buen Sabor (Neon/Supabase + Render + Vercel)

Stack elegido (100% gratuito para iniciar y escalable):
- **Base de datos PostgreSQL:** **Neon** (recomendado) o **Supabase**
- **Backend (Express + Socket.io + Gemini):** **Render** (usando [render.yaml](render.yaml))
- **Frontend (React + Vite + PWA):** **Vercel** (usando [frontend/vercel.json](frontend/vercel.json))

---

## Paso 1: Subir tu repositorio a GitHub
El repositorio Git local ya fue inicializado y **excluye automáticamente `backend/.env` y `frontend/.env`** gracias a `.gitignore`.

1. Crea un repositorio vacío en [github.com/new](https://github.com/new) (por ejemplo `el-buen-sabor`, sin marcar README ni .gitignore).
2. En tu terminal (en la raíz `d:\vscode coding\el-buen-sabor`), vincula y sube el código:
   ```powershell
   git remote add origin https://github.com/TU_USUARIO/el-buen-sabor.git
   git branch -M main
   git push -u origin main
   ```

---

## Paso 2: Crear PostgreSQL en Neon (o Supabase) e inicializar la BD
1. Entra a [neon.tech](https://neon.tech) (o [supabase.com](https://supabase.com)), crea un proyecto llamado `el-buen-sabor` y copia tu **`DATABASE_URL`** (`postgresql://...?sslmode=require`).
2. Desde tu terminal local, inicializa las 19 tablas, 3 vistas, 24 platos con fotos locales, 18 mesas QR y tabla de reservas en un solo comando:
   ```powershell
   $env:DATABASE_URL="PEGA_AQUI_TU_DATABASE_URL"
   $env:DB_SSL="true"
   npm --prefix backend run db:init
   ```
   *(Verifica que termine con `✅ Datos iniciales de "El Buen Sabor" cargados correctamente.`)*.

---

## Paso 3: Desplegar el Backend en Render
1. Entra a [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint** (o **Web Service**) y conecta tu repo de GitHub `el-buen-sabor`.
   - Si eliges **Blueprint**, Render leerá automáticamente `render.yaml` (`rootDir: backend`, `npm install`, `npm start`, health check `/api/health` y generará un `JWT_SECRET` seguro).
   - Si prefieres **Web Service manual**, usa:
     - **Root Directory:** `backend`
     - **Build Command:** `npm install`
     - **Start Command:** `npm start`
     - **Health Check Path:** `/api/health`
2. Completa estas variables de entorno en Render:
   - `DATABASE_URL` → la cadena PostgreSQL de Neon/Supabase del Paso 2
   - `FRONTEND_URL` → pon temporalmente `http://localhost:5173` (en el Paso 5 la reemplazas por tu URL real de Vercel)
   - `GEMINI_API_KEY` → tu clave de Google AI Studio (la misma que probaste en `backend/.env`)
   - `GEMINI_MODEL` → `gemini-3.5-flash-lite`
   - *(Opcional)* Ajusta `RESTAURANT_NAME`, `RESTAURANT_RUC`, `RESTAURANT_ADDRESS`, `YAPE_PLIN_NUMBER` y `YAPE_PLIN_OWNER` con tus datos reales.
3. Cuando termine el deploy, abre `https://TU-BACKEND.onrender.com/api/health` y verifica que responda `"ok": true` y `"chatbot_gemini_activo": true`.

> **Nota plan gratuito de Render:** el servicio se duerme tras 15 min sin tráfico y despierta en ~25–35 s con la primera visita. El frontend ya tiene configurado `timeout: 45s` y reconexión automática de Socket.io para manejarlo sin errores.

---

## Paso 4: Desplegar el Frontend en Vercel
1. Entra a [vercel.com/new](https://vercel.com/new) e importa tu repo de GitHub `el-buen-sabor`.
2. Configura:
   - **Root Directory:** `frontend` *(clic en Edit y selecciona `frontend`)*
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. En **Environment Variables**, agrega:
   - `VITE_API_URL` = `https://TU-BACKEND.onrender.com/api`
   *(No necesitas configurar `VITE_SOCKET_URL`: el cliente la deriva automáticamente de `VITE_API_URL`.)*
4. Haz clic en **Deploy** y copia tu URL pública final, por ejemplo `https://el-buen-sabor.vercel.app`.

---

## Paso 5: Vincular CORS + QR y primer ingreso de seguridad
1. Vuelve a **Render → tu servicio backend → Environment**, actualiza:
   - `FRONTEND_URL` = `https://el-buen-sabor.vercel.app` *(sin `/` al final)*
   y guarda para que Render reinicie con CORS apuntando a tu dominio.
2. Ingresa a `https://el-buen-sabor.vercel.app/staff/login`:
   - Acceso inicial creado por `db:init`: `admin@elbuensabor.pe` / `123456` *(el panel de botones demo ya fue retirado para producción)*.
   - **Importante:** cambia inmediatamente las contraseñas iniciales del personal desde **Admin → Personal y Roles**.
3. Ve a **Admin → Pisos, Mesas y QR**, verifica que la URL base sea `https://el-buen-sabor.vercel.app` y descarga/imprime los QR físicos de las 18 mesas.
4. Prueba escaneando un QR con tu celular en datos móviles (4G/5G):
   - Carga la carta con las 24 fotos optimizadas.
   - Prueba **SaborBot** (debe mostrar etiqueta `IA Gemini`).
   - Prueba instalar la **PWA** desde el menú del navegador (*Agregar a pantalla de inicio*).
