import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  inject,
  NgZone
} from '@angular/core';
import { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Subscription } from 'rxjs';
import { PoseDetectionService, PoseLandmarkIndex } from '../../services/pose-detection.service';

/** Conexiones óseas del esqueleto alámbrico para superposición visual 2D */
const SKELETON_CONNECTIONS: ReadonlyArray<[number, number]> = [
  // Torso
  [PoseLandmarkIndex.LEFT_SHOULDER, PoseLandmarkIndex.RIGHT_SHOULDER],
  [PoseLandmarkIndex.LEFT_SHOULDER, PoseLandmarkIndex.LEFT_HIP],
  [PoseLandmarkIndex.RIGHT_SHOULDER, PoseLandmarkIndex.RIGHT_HIP],
  [PoseLandmarkIndex.LEFT_HIP, PoseLandmarkIndex.RIGHT_HIP],
  // Brazo izquierdo
  [PoseLandmarkIndex.LEFT_SHOULDER, PoseLandmarkIndex.LEFT_ELBOW],
  [PoseLandmarkIndex.LEFT_ELBOW, PoseLandmarkIndex.LEFT_WRIST],
  // Brazo derecho
  [PoseLandmarkIndex.RIGHT_SHOULDER, PoseLandmarkIndex.RIGHT_ELBOW],
  [PoseLandmarkIndex.RIGHT_ELBOW, PoseLandmarkIndex.RIGHT_WRIST],
  // Pierna izquierda
  [PoseLandmarkIndex.LEFT_HIP, PoseLandmarkIndex.LEFT_KNEE],
  [PoseLandmarkIndex.LEFT_KNEE, PoseLandmarkIndex.LEFT_ANKLE],
  // Pierna derecha
  [PoseLandmarkIndex.RIGHT_HIP, PoseLandmarkIndex.RIGHT_KNEE],
  [PoseLandmarkIndex.RIGHT_KNEE, PoseLandmarkIndex.RIGHT_ANKLE]
];

@Component({
  selector: 'app-camera-viewer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="camera-panel">
      <!-- Subheader del panel de captura -->
      <header class="panel-header">
        <div class="panel-title">
          <span class="badge-icon">📷</span>
          <h2>Captura de Pose (MediaPipe WASM + GPU)</h2>
        </div>

        <div class="status-controls">
          @switch (poseService.status()) {
            @case ('loading-model') {
              <span class="status-pill status-loading">Cargando modelo...</span>
            }
            @case ('ready') {
              <span class="status-pill status-ready">Listo</span>
            }
            @case ('detecting') {
              <span class="status-pill status-detecting">Detectando en vivo</span>
            }
            @case ('error') {
              <span class="status-pill status-error">Error de permisos / modelo</span>
            }
          }

          <button
            type="button"
            class="btn-camera"
            [class.btn-stop]="poseService.isCameraRunning()"
            [disabled]="poseService.status() === 'loading-model'"
            (click)="toggleCamera()">
            @if (poseService.isCameraRunning()) {
              ⏹ Detener Cámara
            } @else {
              ▶ Iniciar Cámara
            }
          </button>
        </div>
      </header>

      <!-- Contenedor centrado 1:1 para el Viewport de Video + Overlay Canvas 2D -->
      <div class="square-stage-host">
        <div class="viewport-wrapper">
          <video
            #videoRef
            class="webcam-video"
            playsinline
            muted
            autoplay>
          </video>

          <canvas
            #overlayCanvas
            width="640"
            height="480"
            class="skeleton-overlay">
          </canvas>

          @if (!poseService.isCameraRunning()) {
            <div class="empty-overlay">
              @if (poseService.status() === 'error') {
                <p class="error-box">⚠️ {{ poseService.errorMessage() }}</p>
              } @else {
                <p class="hint-text">
                  Haz clic en <strong>Iniciar Cámara</strong> para comenzar el tracking corporal de 33 puntos.
                </p>
              }
            </div>
          }
        </div>
      </div>
    </section>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    .camera-panel {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      background: #0f172a;
      border-right: 1px solid #1e293b;
      padding: 1rem;
      gap: 0.85rem;
    }

    .panel-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 0.5rem;
    }

    .panel-title {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .panel-title h2 {
      font-size: 0.95rem;
      font-weight: 600;
      color: #e2e8f0;
      margin: 0;
    }

    .status-controls {
      display: flex;
      align-items: center;
      gap: 0.75rem;
    }

    .status-pill {
      font-size: 0.75rem;
      font-weight: 600;
      padding: 0.25rem 0.65rem;
      border-radius: 9999px;
      letter-spacing: 0.02em;
    }

    .status-loading {
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      border: 1px solid rgba(245, 158, 11, 0.35);
    }

    .status-ready {
      background: rgba(59, 130, 246, 0.15);
      color: #60a5fa;
      border: 1px solid rgba(59, 130, 246, 0.35);
    }

    .status-detecting {
      background: rgba(16, 185, 129, 0.15);
      color: #34d399;
      border: 1px solid rgba(16, 185, 129, 0.35);
    }

    .status-error {
      background: rgba(239, 68, 68, 0.15);
      color: #f87171;
      border: 1px solid rgba(239, 68, 68, 0.35);
    }

    .btn-camera {
      background: #4f46e5;
      color: #ffffff;
      border: none;
      border-radius: 0.5rem;
      padding: 0.45rem 0.9rem;
      font-size: 0.8rem;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease, opacity 0.15s ease;
    }

    .btn-camera:hover:not(:disabled) {
      background: #4338ca;
    }

    .btn-camera.btn-stop {
      background: #dc2626;
    }

    .btn-camera.btn-stop:hover:not(:disabled) {
      background: #b91c1c;
    }

    .btn-camera:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .square-stage-host {
      flex: 1;
      width: 100%;
      min-height: 0;
      min-width: 0;
      container-type: size;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }

    .viewport-wrapper {
      position: relative;
      width: min(100cqw, 100cqh);
      height: min(100cqw, 100cqh);
      aspect-ratio: 1 / 1;
      background: #020617;
      border-radius: 0.75rem;
      overflow: hidden;
      border: 1px solid #1e293b;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .webcam-video,
    .skeleton-overlay {
      position: absolute;
      width: 100%;
      height: 100%;
      object-fit: cover;
      /* Efecto espejo para que el usuario se vea de forma natural */
      transform: scaleX(-1);
    }

    .skeleton-overlay {
      pointer-events: none;
      z-index: 2;
    }

    .empty-overlay {
      position: relative;
      z-index: 3;
      padding: 1.5rem;
      text-align: center;
      max-width: 24rem;
    }

    .hint-text {
      color: #94a3b8;
      font-size: 0.9rem;
      line-height: 1.5;
    }

    .error-box {
      color: #fca5a5;
      background: rgba(127, 29, 29, 0.4);
      border: 1px solid rgba(248, 113, 113, 0.4);
      padding: 0.75rem 1rem;
      border-radius: 0.5rem;
      font-size: 0.85rem;
    }
  `]
})
export class CameraViewerComponent implements AfterViewInit, OnDestroy {
  @ViewChild('videoRef', { static: true }) videoRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('overlayCanvas', { static: true }) overlayCanvas!: ElementRef<HTMLCanvasElement>;

  public readonly poseService = inject(PoseDetectionService);
  private readonly ngZone = inject(NgZone);

  private ctx: CanvasRenderingContext2D | null = null;
  private poseSub: Subscription | null = null;

  ngAfterViewInit(): void {
    this.ctx = this.overlayCanvas.nativeElement.getContext('2d');

    // Suscribirse fuera de Angular Zone para dibujar el esqueleto a 60 FPS sin coste de CD
    this.ngZone.runOutsideAngular(() => {
      this.poseSub = this.poseService.poseResult$.subscribe((result) => {
        if (result.landmarks && result.landmarks.length > 0) {
          this.drawSkeleton(result.landmarks[0]);
        } else {
          this.clearCanvas();
        }
      });
    });
  }

  public async toggleCamera(): Promise<void> {
    const videoEl = this.videoRef.nativeElement;
    if (this.poseService.isCameraRunning()) {
      this.poseService.stopCamera(videoEl);
      this.clearCanvas();
    } else {
      await this.poseService.startCamera(videoEl);
    }
  }

  private clearCanvas(): void {
    if (!this.ctx) return;
    const canvas = this.overlayCanvas.nativeElement;
    this.ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  /**
   * Dibuja el esqueleto alámbrico y los 33 puntos clave sobre el canvas 2D
   */
  private drawSkeleton(landmarks: NormalizedLandmark[]): void {
    if (!this.ctx) return;
    const canvas = this.overlayCanvas.nativeElement;
    const video = this.videoRef.nativeElement;

    // Sincronizamos las dimensiones intrínsecas del canvas con el stream real de la webcam
    // para que `object-fit: cover` recorte exactamente igual el video y el esqueleto 2D en el cuadro 1:1
    if (video.videoWidth > 0 && video.videoHeight > 0) {
      if (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }
    }

    const width = canvas.width;
    const height = canvas.height;

    this.ctx.clearRect(0, 0, width, height);

    // 1. Dibujar líneas conectoras (huesos)
    this.ctx.lineWidth = 3;
    this.ctx.strokeStyle = '#38bdf8';
    this.ctx.lineCap = 'round';

    for (const [startIdx, endIdx] of SKELETON_CONNECTIONS) {
      const p1 = landmarks[startIdx];
      const p2 = landmarks[endIdx];
      if (!p1 || !p2) continue;

      this.ctx.beginPath();
      this.ctx.moveTo(p1.x * width, p1.y * height);
      this.ctx.lineTo(p2.x * width, p2.y * height);
      this.ctx.stroke();
    }

    // Línea del cuello a la cabeza (centro de hombros -> nariz)
    const lShoulder = landmarks[PoseLandmarkIndex.LEFT_SHOULDER];
    const rShoulder = landmarks[PoseLandmarkIndex.RIGHT_SHOULDER];
    const nose = landmarks[PoseLandmarkIndex.NOSE];
    if (lShoulder && rShoulder && nose) {
      const neckX = ((lShoulder.x + rShoulder.x) * 0.5) * width;
      const neckY = ((lShoulder.y + rShoulder.y) * 0.5) * height;
      this.ctx.beginPath();
      this.ctx.moveTo(neckX, neckY);
      this.ctx.lineTo(nose.x * width, nose.y * height);
      this.ctx.stroke();
    }

    // 2. Dibujar articulaciones y puntos clave (33 landmarks)
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      const x = lm.x * width;
      const y = lm.y * height;

      this.ctx.beginPath();
      this.ctx.arc(x, y, i <= 10 ? 3.5 : 5.5, 0, 2 * Math.PI);
      this.ctx.fillStyle = i % 2 === 0 ? '#f43f5e' : '#22c55e';
      this.ctx.fill();
      this.ctx.lineWidth = 1.5;
      this.ctx.strokeStyle = '#0f172a';
      this.ctx.stroke();
    }
  }

  ngOnDestroy(): void {
    this.poseSub?.unsubscribe();
  }
}

