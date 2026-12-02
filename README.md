# Restaurante "El Buen Sabor" — Sistema Integral (3 Pisos)

Sistema web profesional para restaurante de **comida criolla y parrillas** en **Soles peruanos (`S/`)** con **3 pisos**, **portada pública con reservas en línea**, **pedidos exclusivos mediante QR físico en cada mesa**, **modelo prepago (paga primero, cocina después)**, **emisión de Boletas y Facturas con IGV (18% incluido)**, **seguimiento en tiempo real con Socket.io**, **Chatbot Asistente Híbrido (SaborBot)**, **seguridad JWT + bcrypt** y **PostgreSQL con SQL puro (`pg`) normalizado en 3FN**.

---

## Portales Separados (Arquitectura de Rutas)

| Portal | URL | Quién ingresa |
| :--- | :--- | :--- |
| **Web Pública y Reservas** | `http://localhost:5173/` | Clientes desde casa: conocen los 3 pisos, ven la carta de referencia y reservan mesa (sin acceso a staff ni selector de QR). |
| **Cliente en Mesa (QR físico)** | `http://localhost:5173/mesa/<qr_token>` | Exclusivo al escanear el código QR impreso en cada mesa. Identifica piso y mesa automáticamente y entra directo a pedir. |
| **Portal Interno del Personal** | `http://localhost:5173/staff/login` | Acceso privado con JWT + bcrypt para **Admin**, **Caja**, **Cocina KDS** y **Mozos** (Pisos 1, 2 y 3). |

---

## Paso 1: Configurar PostgreSQL en pgAdmin 4

1. Abre **pgAdmin 4** y crea una base de datos llamada `el_buen_sabor`.
2. Ajusta tu clave en `backend/.env` (`DB_PASSWORD`).
3. Carga las tablas y datos iniciales:

* **Opción A (Automática — recomendada si es instalación limpia):**
  ```powershell
  npm --prefix backend run db:init
  ```
* **Opción B (En pgAdmin 4 Query Tool):**
  * Si es instalación nueva: ejecuta `database/schema.sql` y luego `database/seed.sql`.
  * Si ya habías creado las tablas antes de agregar Reservas: ejecuta solo `database/migration_01_reservas.sql`.

---

## Paso 2: Ejecutar Backend y Frontend

Abre dos terminales en `el-buen-sabor`:

```powershell
# Terminal 1 — Backend (puerto 4000)
cd backend
npm run dev

# Terminal 2 — Frontend (puerto 5173, expuesto también en red Wi-Fi local)
cd frontend
npm run dev
```

---

## Cómo probar los Códigos QR en cada Mesa

1. Inicia sesión como **Administrador** en `http://localhost:5173/staff/login` (`admin@elbuensabor.pe` / `123456`).
2. Ve a **Pisos, Mesas y QR**.
3. Selecciona tu **IP Wi-Fi** (detectada automáticamente) si vas a escanear el QR desde un celular en la misma red, o `Localhost` si pruebas desde tu PC.
4. Haz clic en **QR Mesa** para ver, descargar o imprimir el hablador QR de cualquier mesa (`P1-M01` a `P3-M06`). Al escanearlo, el cliente entra directo a pedir sin elegir número de mesa.

---

## Cuentas de Prueba (Contraseña para todas: `123456`)

| Rol | Correo | Panel |
| :--- | :--- | :--- |
| **Administrador** | `admin@elbuensabor.pe` | `/staff/admin` (Dashboard, Reservas, Carta, Mesas/QR, Personal) |
| **Caja** | `caja@elbuensabor.pe` | `/staff/caja` (Turnos, validación Yape/Plin, Boletas `B001` y Facturas `F001`) |
| **Cocina KDS** | `cocina@elbuensabor.pe` | `/staff/cocina` (Comandas pagadas + bebidas integradas + agotados) |
| **Mozo Piso 1** | `mozo1@elbuensabor.pe` | `/staff/mozo` (Salón Principal + Reservas Piso 1) |
| **Mozo Piso 2** | `mozo2@elbuensabor.pe` | `/staff/mozo` (Salón Familiar + Reservas Piso 2) |
| **Mozo Piso 3** | `mozo3@elbuensabor.pe` | `/staff/mozo` (Terraza VIP + Reservas Piso 3) |
