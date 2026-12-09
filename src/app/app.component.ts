import { Component, ChangeDetectionStrategy, inject, computed } from '@angular/core';
import { CameraViewerComponent } from './components/camera-viewer/camera-viewer.component';
import { CharacterCanvasComponent } from './components/character-canvas/character-canvas.component';
import { PoseDetectionService } from './services/pose-detection.service';
import { KinematicsService } from './services/kinematics.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CameraViewerComponent, CharacterCanvasComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="app-shell">
      <!-- Barra Superior de Telemetría y Control -->
      <header class="topbar">
        <div class="brand">
          <div class="logo-dot"></div>
          <h1>Move Character <span class="version-tag">Angular 19 + MediaPipe + Pixi v8</span></h1>
        </div>

        <div class="telemetry-bar">
          <!-- Indicador de FPS -->
          <div class="metric-chip">
            <span class="metric-label">FPS</span>
            <span class="metric-value" [class.fps-good]="poseService.fps() >= 30">
              {{ poseService.fps() }}
            </span>
          </div>

          <!-- Estado del Modelo -->
          <div class="metric-chip">
            <span class="metric-label">Modelo</span>
            <span class="metric-status" [attr.data-status]="poseService.status()">
              {{ modelStatusLabel() }}
            </span>
          </div>

          <!-- Botón de Calibración de Postura Neutra (T-Pose) y Demo -->
          <div class="calibration-actions">
            <button
              type="button"
              class="btn-demo"
              [class.active]="kinematicsService.isDemoActive()"
              (click)="kinematicsService.toggleDemoAnimation()">
              @if (kinematicsService.isDemoActive()) {
                ⏹ Detener Demo
              } @else {
                ✨ Demo Animación Leo
              }
            </button>

            <button
              type="button"
              class="btn-calibrate"
              [disabled]="!poseService.isCameraRunning()"
              (click)="calibrateTPose()">
              🎯 Calibrar T-Pose
            </button>

            @if (kinematicsService.isCalibrated()) {
              <button
                type="button"
                class="btn-reset"
                (click)="resetCalibration()">
                ↺ Reset
              </button>
            }
          </div>
        </div>
      </header>

      <!-- Layout Principal Split-Screen 50/50 -->
      <main class="split-workspace">
        <div class="split-pane">
          <app-camera-viewer />
        </div>
        <div class="split-pane">
          <app-character-canvas />
        </div>
      </main>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      width: 100vw;
      height: 100vh;
      overflow: hidden;
    }

    .app-shell {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      background: #090d16;
    }

    .topbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      padding: 0.75rem 1.25rem;
      background: #0f172a;
      border-bottom: 1px solid #1e293b;
      gap: 1rem;
      z-index: 10;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 0.65rem;
    }

    .logo-dot {
      width: 0.75rem;
      height: 0.75rem;
      border-radius: 50%;
      background: linear-gradient(135deg, #38bdf8, #6366f1);
      box-shadow: 0 0 12px rgba(56, 189, 248, 0.6);
    }

    .brand h1 {
      font-size: 1.05rem;
      font-weight: 700;
      color: #f8fafc;
      display: flex;
      align-items: center;
      gap: 0.6rem;
      margin: 0;
    }

    .version-tag {
      font-size: 0.7rem;
      font-weight: 500;
      color: #94a3b8;
      background: #1e293b;
      padding: 0.15rem 0.5rem;
      border-radius: 0.375rem;
    }

    .telemetry-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.75rem;
    }

    .metric-chip {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      background: #020617;
      border: 1px solid #1e293b;
      padding: 0.35rem 0.75rem;
      border-radius: 0.5rem;
      font-size: 0.8rem;
    }

    .metric-label {
      color: #64748b;
      font-weight: 600;
      text-transform: uppercase;
      font-size: 0.7rem;
    }

    .metric-value {
      font-family: monospace;
      font-size: 0.9rem;
      font-weight: 700;
      color: #f59e0b;
    }

    .metric-value.fps-good {
      color: #34d399;
    }

    .metric-status {
      font-weight: 600;
      color: #e2e8f0;
    }

    .metric-status[data-status="detecting"] {
      color: #34d399;
    }

    .metric-status[data-status="loading-model"] {
      color: #fbbf24;
    }

    .metric-status[data-status="error"] {
      color: #f87171;
    }

    .calibration-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
    }

    .btn-demo {
      background: #4f46e5;
      color: #ffffff;
      border: none;
      border-radius: 0.5rem;
      padding: 0.42rem 0.85rem;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s ease;
    }

    .btn-demo:hover {
      background: #4338ca;
    }

    .btn-demo.active {
      background: #e11d48;
    }

    .btn-calibrate {
      background: #0ea5e9;
      color: #082f49;
      border: none;
      border-radius: 0.5rem;
      padding: 0.42rem 0.85rem;
      font-size: 0.8rem;
      font-weight: 700;
      cursor: pointer;
      transition: background 0.15s ease, opacity 0.15s ease;
    }

    .btn-calibrate:hover:not(:disabled) {
      background: #38bdf8;
    }

    .btn-calibrate:disabled {
      opacity: 0.45;
      cursor: not-allowed;
    }

    .btn-reset {
      background: #1e293b;
      color: #cbd5e1;
      border: 1px solid #334155;
      border-radius: 0.5rem;
      padding: 0.4rem 0.7rem;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
    }

    .btn-reset:hover {
      background: #334155;
    }

    /* Split-Screen 50/50 en escritorio y apilado vertical en móviles */
    .split-workspace {
      flex: 1;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: 100%;
      min-height: 0;
      overflow: hidden;
    }

    .split-pane {
      width: 100%;
      height: 100%;
      min-height: 0;
      overflow: hidden;
    }

    @media (max-width: 900px) {
      .split-workspace {
        grid-template-columns: 1fr;
        grid-template-rows: repeat(2, minmax(0, 1fr));
      }
    }
  `]
})
export class AppComponent {
  public readonly poseService = inject(PoseDetectionService);
  public readonly kinematicsService = inject(KinematicsService);

  public readonly modelStatusLabel = computed(() => {
    switch (this.poseService.status()) {
      case 'loading-model':
        return 'Iniciando WASM...';
      case 'ready':
        return 'Listo (Standby)';
      case 'detecting':
        return 'Detectando';
      case 'error':
        return 'Error';
    }
  });

  public calibrateTPose(): void {
    this.kinematicsService.calibrateNeutralPose('t-pose');
  }

  public resetCalibration(): void {
    this.kinematicsService.resetCalibration();
  }
}

