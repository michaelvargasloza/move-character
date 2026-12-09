import { Injectable, NgZone, Signal, WritableSignal, signal, OnDestroy } from '@angular/core';
import {
  FilesetResolver,
  PoseLandmarker,
  PoseLandmarkerResult,
  NormalizedLandmark
} from '@mediapipe/tasks-vision';
import { Subject, Observable } from 'rxjs';

export type TrackerStatus = 'loading-model' | 'ready' | 'detecting' | 'error';

/**
 * Índices anatómicos estándar de MediaPipe Pose (BlazePose 33 Landmarks)
 */
export enum PoseLandmarkIndex {
  NOSE = 0,
  LEFT_SHOULDER = 11,
  RIGHT_SHOULDER = 12,
  LEFT_ELBOW = 13,
  RIGHT_ELBOW = 14,
  LEFT_WRIST = 15,
  RIGHT_WRIST = 16,
  LEFT_HIP = 23,
  RIGHT_HIP = 24,
  LEFT_KNEE = 25,
  RIGHT_KNEE = 26,
  LEFT_ANKLE = 27,
  RIGHT_ANKLE = 28
}

@Injectable({
  providedIn: 'root'
})
export class PoseDetectionService implements OnDestroy {
  private poseLandmarker: PoseLandmarker | null = null;
  private animationFrameId: number | null = null;
  private mediaStream: MediaStream | null = null;
  private lastVideoTime = -1;

  // Cálculo de FPS en tiempo real
  private frameCount = 0;
  private lastFpsUpdate = performance.now();

  // Stream reactivo de alta frecuencia (fuera del ciclo de Angular para el motor WebGL)
  private readonly poseResultSubject = new Subject<PoseLandmarkerResult>();
  public readonly poseResult$: Observable<PoseLandmarkerResult> = this.poseResultSubject.asObservable();

  // Signals para estado de UI y acceso reactivo a las 33 coordenadas clave
  private readonly _status: WritableSignal<TrackerStatus> = signal<TrackerStatus>('loading-model');
  public readonly status: Signal<TrackerStatus> = this._status.asReadonly();

  private readonly _errorMessage: WritableSignal<string | null> = signal<string | null>(null);
  public readonly errorMessage: Signal<string | null> = this._errorMessage.asReadonly();

  private readonly _landmarks: WritableSignal<NormalizedLandmark[] | null> = signal<NormalizedLandmark[] | null>(null);
  public readonly landmarks: Signal<NormalizedLandmark[] | null> = this._landmarks.asReadonly();

  private readonly _fps: WritableSignal<number> = signal<number>(0);
  public readonly fps: Signal<number> = this._fps.asReadonly();

  private readonly _isCameraRunning: WritableSignal<boolean> = signal<boolean>(false);
  public readonly isCameraRunning: Signal<boolean> = this._isCameraRunning.asReadonly();

  constructor(private readonly ngZone: NgZone) {
    this.initPoseLandmarker();
  }

  /**
   * Inicializa MediaPipe PoseLandmarker con WebAssembly y delegación GPU
   */
  public async initPoseLandmarker(): Promise<void> {
    try {
      this._status.set('loading-model');
      this._errorMessage.set(null);

      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
      );

      this.poseLandmarker = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
          delegate: 'GPU'
        },
        runningMode: 'VIDEO',
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5
      });

      this._status.set('ready');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Error inicializando el modelo MediaPipe Pose.';
      this._status.set('error');
      this._errorMessage.set(msg);
      console.error('[PoseDetectionService] Error initializing model:', error);
    }
  }

  /**
   * Solicita acceso a la webcam (640x480) e inicia el bucle de inferencia fuera de Angular Zone
   */
  public async startCamera(videoElement: HTMLVideoElement): Promise<void> {
    if (!this.poseLandmarker) {
      await this.initPoseLandmarker();
    }

    try {
      this._errorMessage.set(null);
      this.mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: 'user',
          frameRate: { ideal: 60 }
        },
        audio: false
      });

      videoElement.srcObject = this.mediaStream;
      await videoElement.play();

      this._isCameraRunning.set(true);
      this._status.set('detecting');
      this.lastVideoTime = -1;

      // Ejecutamos el loop de detección fuera de NgZone para evitar disparar Change Detection a 60Hz
      this.ngZone.runOutsideAngular(() => {
        this.processVideoFrame(videoElement);
      });
    } catch (error) {
      const msg =
        error instanceof DOMException && error.name === 'NotAllowedError'
          ? 'Permiso de cámara denegado por el usuario.'
          : 'No se pudo acceder a la cámara web.';
      this._status.set('error');
      this._errorMessage.set(msg);
      this._isCameraRunning.set(false);
      console.error('[PoseDetectionService] Camera access error:', error);
    }
  }

  /**
   * Detiene la captura de cámara y cancela el bucle requestAnimationFrame
   */
  public stopCamera(videoElement?: HTMLVideoElement): void {
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }

    if (this.mediaStream) {
      this.mediaStream.getTracks().forEach((track) => track.stop());
      this.mediaStream = null;
    }

    if (videoElement) {
      videoElement.srcObject = null;
    }

    this._isCameraRunning.set(false);
    this._landmarks.set(null);
    this._fps.set(0);

    if (this.poseLandmarker) {
      this._status.set('ready');
    }
  }

  /**
   * Bucle continuo de inferencia mediante requestAnimationFrame
   */
  private processVideoFrame(videoElement: HTMLVideoElement): void {
    if (!this._isCameraRunning() || !this.poseLandmarker) {
      return;
    }

    const now = performance.now();
    this.updateFpsCounter(now);

    if (videoElement.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && videoElement.currentTime !== this.lastVideoTime) {
      this.lastVideoTime = videoElement.currentTime;
      const result = this.poseLandmarker.detectForVideo(videoElement, now);

      // Emitir inmediatamente por Subject para consumidores de alta velocidad (Pixi.js / Canvas 2D)
      this.poseResultSubject.next(result);

      if (result.landmarks && result.landmarks.length > 0) {
        this._landmarks.set(result.landmarks[0]);
      } else {
        this._landmarks.set(null);
      }
    }

    this.animationFrameId = requestAnimationFrame(() => this.processVideoFrame(videoElement));
  }

  private updateFpsCounter(now: number): void {
    this.frameCount++;
    const elapsed = now - this.lastFpsUpdate;
    if (elapsed >= 500) {
      const currentFps = Math.round((this.frameCount * 1000) / elapsed);
      this.ngZone.run(() => {
        this._fps.set(currentFps);
      });
      this.frameCount = 0;
      this.lastFpsUpdate = now;
    }
  }

  ngOnDestroy(): void {
    this.stopCamera();
    this.poseLandmarker?.close();
  }
}

