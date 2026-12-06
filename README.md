# Ruta Neta

App web para iPhone que calcula **lo que realmente te queda** de cada jornada de reparto después de bencina, TAG y desgaste del auto.

- Página: **https://jgb105.github.io/ruta-neta/** (GitHub Pages)
- Datos: Supabase, proyecto `ruta-neta` (São Paulo, `nuueezwtcwpmhalamidk`)

## Qué hace

- **Jornada**: km al salir y al terminar, horas, pedidos por comuna con + / − (Peñalolén y La Florida $3.400; La Reina, Ñuñoa, Las Condes y Santiago Centro $4.000), vueltas, propinas, TAG y otros gastos.
- **Viajes personales**: sus km se restan del trabajo y la app muestra cuánto te costaron aparte.
- **Ganancia real** = pedidos + propinas − bencina consumida − TAG/otros − desgaste. También $/hora, $/pedido, km/pedido y costo por km.
- **Auto**: foto en "3D" (gira al arrastrar o inclinar el teléfono), odómetro, cargas de bencina y rendimiento real medido de estanque lleno a estanque lleno.
- **Historial** por semana, mes y año, con exportación a Excel (CSV).
- Funciona sin señal (guarda en el teléfono y sube cuando vuelve), sin zoom, tema claro/oscuro, estilo iOS Liquid Glass.

## Cálculo

| Concepto | Fórmula |
|---|---|
| Km de trabajo | (km al terminar − km al salir) − km personales |
| Bencina del día | km de trabajo ÷ rendimiento (km/l) × precio por litro |
| Desgaste | km de trabajo × $/km (25 por defecto) |
| Ganancia real | pedidos × tarifa + propinas − bencina − TAG/otros − desgaste |

Lo que echas al estanque no es el gasto del día: el gasto es lo consumido en los km recorridos. Cada jornada guarda el precio, el rendimiento y las tarifas de ese día.

## Instalar en el iPhone

1. Abre https://jgb105.github.io/ruta-neta/ en **Safari** → **Compartir** → **Agregar a inicio**.
2. Abre la app desde el ícono y toca **Crear cuenta** (correo + contraseña). Si llega un correo de confirmación, ábrelo y luego entra.
3. Con tu cuenta creada, en Supabase → Authentication → Sign In / Providers desactiva **Allow new users to sign up**.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html`, `styles.css`, `app.js` | La app (estructura, estilo, lógica) |
| `config.js` | URL y clave pública de Supabase (la seguridad la dan las políticas RLS) |
| `schema.sql` | Tablas y seguridad de la base de datos (ya aplicado) |
| `sw.js`, `manifest.webmanifest`, `*.png` | Instalación en el iPhone y uso sin conexión |
| `auto.svg` | Dibujo del auto mientras no subas tu foto |

Al publicar cambios, sube `VERSION` en `sw.js` (ej. `ruta-neta-v2`) para que el iPhone baje la versión nueva.

Nota: el plan gratis de Supabase pausa el proyecto tras ~7 días sin uso; si pasa, entra al panel y presiona **Restore**.
