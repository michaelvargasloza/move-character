# Move Character — Leo el Tilcayo (Real-Time 2D Pose Rigging)

Aplicación web interactiva en pantalla dividida (**split-screen 1:1**) construida con **Angular 19**, **MediaPipe Tasks Vision (WASM + GPU)** y **Pixi.js v8 (WebGL)** que captura la postura corporal del usuario en tiempo real mediante la cámara web y anima un personaje 2D modular en Full HD (**Leo el Tilcayo**) listo para proyección en pantalla gigante.

El **tilcayo** (*Leopardus tilcayo*) es una especie de gato silvestre pequeño originario de Bolivia, identificado formalmente en septiembre de 2026 como la primera especie de felino vivo descrita en más de un siglo.

---

## Características Principales

- **Panel Izquierdo (Captura 1:1):**
  - Captura de cámara web en tiempo real (`getUserMedia`) con modo espejo.
  - Detección de 33 puntos anatómicos corporales con `@mediapipe/tasks-vision` (`PoseLandmarker`, modelo `pose_landmarker_lite.task` con aceleración GPU).
  - Superposición de esqueleto alámbrico sobre `<canvas>` 2D sincronizado al stream de video.
- **Panel Derecho (Animación WebGL 1:1 a 60 FPS):**
  - Motor **Pixi.js v8** ejecutándose estrictamente fuera de Angular Zone (`NgZone.runOutsideAngular`) para mantener 60 FPS estables sin saturar el Change Detection.
  - Rig jerárquico de cinemática directa (`Torso -> Head / Arms -> Forearms / Legs -> Shins / Tail`) con filtro de suavizado exponencial **EMA** ($\alpha = 0.25$) para eliminar *jitter*.
  - **Leo el Tilcayo en Full HD:** 20 recursos PNG transparentes, 8 expresiones faciales intercambiables en vivo, cambio automático a patita abierta con almohadilla al levantar la mano para saludar y física secundaria en la cola.
  - **Escenarios y Paisajes 1:1:** Selector de fondos con soporte para paisajes bolivianos (*Yungas de Bolivia*, *Salar de Uyuni*, *Cristo Redentor*, *Plaza 24 de Septiembre*, *Nevado Illimani*, *Windows XP* y *Estudio Oscuro*).
  - **Modo Pantalla Gigante (`⛶ Pantalla Gigante`):** Pantalla completa manteniendo ambos recuadros `1:1` simétricos (cámara + Leo) sin recortar los paisajes.
  - **Calibración T-Pose y Modo Demo:** Botón de calibración de postura neutra y animación de demostración integrada para probar sin cámara.

---

## Stack Tecnológico

- **Framework:** Angular 19 (`Standalone Components`, `Signals`, control flow `@if`/`@for`/`@switch`, `ChangeDetectionStrategy.OnPush`)
- **Visión por Computadora:** `@mediapipe/tasks-vision` (WASM + GPU delegate)
- **Motor 2D WebGL:** `pixi.js` v8
- **Lenguaje:** TypeScript 5.7

---

## Requisitos Previos

- **Node.js** `v20.x` o superior
- **npm** `v10.x` o superior
- Navegador moderno con soporte para WebGL y `navigator.mediaDevices.getUserMedia` (Chrome / Edge / Firefox)

---

## Instalación y Comandos de Ejecución

```bash
# 1. Clonar el repositorio
git clone <URL_DEL_REPOSITORIO>
cd move-character

# 2. Instalar dependencias
npm install

# 3. Ejecutar servidor de desarrollo (http://localhost:4200)
npm start
# o directamente con Angular CLI:
npx ng serve
```

### Compilación (Build)

```bash
# Compilación optimizada de producción (genera la carpeta dist/move-character/)
npm run build
# o directamente con Angular CLI:
npx ng build

# Compilación continua en modo desarrollo (watch)
npm run watch
```

---

## Estructura del Proyecto

```text
move-character/
├── public/
│   └── assets/
│       ├── leo/                  # 20 sprites PNG Full HD transparentes de Leo (en inglés)
│       └── landscapes/           # Paisajes 1:1 Full HD (yungas, uyuni, cristo_redentor, etc.)
└── src/
    ├── app/
    │   ├── config/
    │   │   └── landscapes.config.ts          # Registro central de paisajes de fondo
    │   ├── services/
    │   │   ├── pose-detection.service.ts     # MediaPipe PoseLandmarker (WASM + GPU) y cámara
    │   │   └── kinematics.service.ts         # Cinemática 2D, filtro EMA, calibración T-Pose y Demo
    │   ├── components/
    │   │   ├── camera-viewer/                # Panel izquierdo 1:1 (Video + Esqueleto 2D)
    │   │   └── character-canvas/             # Panel derecho 1:1 (Pixi.js v8 Rig + Paisajes)
    │   └── app.component.ts                  # Layout split-screen 50/50 y barra de telemetría
    ├── main.ts
    └── styles.css
```

---

## Cómo Agregar Nuevos Paisajes

1. Coloca tu imagen cuadrada `1:1` (`.png`, `.jpg` o `.webp`) en `public/assets/landscapes/`.
2. Agrega una nueva entrada en `LEO_LANDSCAPES` dentro de `src/app/config/landscapes.config.ts`:

```ts
{
  id: 'lago-titicaca',
  label: 'Lago Titicaca',
  icon: '🌊',
  assetUrl: 'assets/landscapes/titicaca.png',
  verticalAlign: 0.5
}
```
