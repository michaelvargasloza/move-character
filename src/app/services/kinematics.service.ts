import { Injectable, OnDestroy, Signal, WritableSignal, signal } from '@angular/core';
import { NormalizedLandmark } from '@mediapipe/tasks-vision';
import { Subscription } from 'rxjs';
import { PoseDetectionService, PoseLandmarkIndex } from './pose-detection.service';

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Rotaciones cinemáticas locales (en radianes) listas para aplicar al árbol jerárquico de contenedores Pixi.js
 */
export interface CharacterPoseAngles {
  torso: number;
  head: number;
  leftUpperArm: number;
  leftForearm: number;
  rightUpperArm: number;
  rightForearm: number;
  leftThigh: number;
  leftShin: number;
  rightThigh: number;
  rightShin: number;
}

/** Offsets en cero para la calibración */
const ZERO_ANGLES: CharacterPoseAngles = {
  torso: 0,
  head: 0,
  leftUpperArm: 0,
  leftForearm: 0,
  rightUpperArm: 0,
  rightForearm: 0,
  leftThigh: 0,
  leftShin: 0,
  rightThigh: 0,
  rightShin: 0
};

/** Postura neutra relajada por defecto (brazos ligeramente separados del torso, estilo Vista Frontal) */
const DEFAULT_ANGLES: CharacterPoseAngles = {
  torso: 0,
  head: 0,
  leftUpperArm: 0.26,
  leftForearm: -0.09,
  rightUpperArm: -0.26,
  rightForearm: 0.09,
  leftThigh: 0,
  leftShin: 0,
  rightThigh: 0,
  rightShin: 0
};

@Injectable({
  providedIn: 'root'
})
export class KinematicsService implements OnDestroy {
  /** Factor de suavizado exponencial (Low-Pass Filter / EMA) solicitado: alpha = 0.25 */
  public readonly ALPHA = 0.25;

  private previousAngles: CharacterPoseAngles = { ...DEFAULT_ANGLES };
  private latestRawAngles: CharacterPoseAngles = { ...ZERO_ANGLES };
  private calibrationOffsets: CharacterPoseAngles = { ...ZERO_ANGLES };

  private readonly _currentAngles: WritableSignal<CharacterPoseAngles> = signal<CharacterPoseAngles>({
    ...DEFAULT_ANGLES
  });
  public readonly currentAngles: Signal<CharacterPoseAngles> = this._currentAngles.asReadonly();

  private readonly _isCalibrated: WritableSignal<boolean> = signal<boolean>(false);
  public readonly isCalibrated: Signal<boolean> = this._isCalibrated.asReadonly();

  private readonly _isDemoActive: WritableSignal<boolean> = signal<boolean>(false);
  public readonly isDemoActive: Signal<boolean> = this._isDemoActive.asReadonly();
  private demoRafId: number | null = null;

  private subscription: Subscription;

  constructor(private readonly poseDetectionService: PoseDetectionService) {
    this.subscription = this.poseDetectionService.poseResult$.subscribe((result) => {
      if (result.landmarks && result.landmarks.length > 0) {
        if (this._isDemoActive()) {
          this.stopDemoAnimation();
        }
        const smoothed = this.computeKinematics(result.landmarks[0]);
        this._currentAngles.set(smoothed);
      }
    });
  }

  /**
   * Función trigonométrica pura para obtener el ángulo en radianes entre dos puntos cartesianos
   */
  public calculateAngle(p1: Point2D, p2: Point2D): number {
    return Math.atan2(p2.y - p1.y, p2.x - p1.x);
  }

  /**
   * Normaliza un ángulo al rango [-PI, PI] para evitar saltos discontinuos en la transición -180° / +180°
   */
  public normalizeAngle(angle: number): number {
    let a = angle;
    while (a > Math.PI) a -= 2 * Math.PI;
    while (a < -Math.PI) a += 2 * Math.PI;
    return a;
  }

  /**
   * Filtro de suavizado exponencial (Low-Pass Filter / EMA):
   * smoothAngle = prevAngle * (1 - alpha) + currentAngle * alpha
   * Incluye corrección de camino angular más corto para evitar giros bruscos al cruzar PI/-PI.
   */
  public applyLowPassFilter(prevAngle: number, currentAngle: number, alpha: number = this.ALPHA): number {
    const delta = this.normalizeAngle(currentAngle - prevAngle);
    const targetUnwrapped = prevAngle + delta;
    const smoothAngle = prevAngle * (1 - alpha) + targetUnwrapped * alpha;
    return this.normalizeAngle(smoothAngle);
  }

  /**
   * Punto medio entre dos coordenadas 2D (útil para centro de hombros, caderas y cuello)
   */
  public getMidpoint(p1: Point2D, p2: Point2D): Point2D {
    return {
      x: (p1.x + p2.x) * 0.5,
      y: (p1.y + p2.y) * 0.5
    };
  }

  /**
   * Convierte las coordenadas normalizadas de MediaPipe en rotaciones locales jerárquicas (en modo espejo)
   */
  public computeKinematics(landmarks: NormalizedLandmark[]): CharacterPoseAngles {
    // Espejado horizontal (1 - x) para que el avatar imite al usuario como frente a un espejo
    const mirror = (lm: NormalizedLandmark): Point2D => ({
      x: 1 - lm.x,
      y: lm.y
    });

    const nose = mirror(landmarks[PoseLandmarkIndex.NOSE]);
    const lShoulder = mirror(landmarks[PoseLandmarkIndex.LEFT_SHOULDER]);
    const rShoulder = mirror(landmarks[PoseLandmarkIndex.RIGHT_SHOULDER]);
    const lElbow = mirror(landmarks[PoseLandmarkIndex.LEFT_ELBOW]);
    const rElbow = mirror(landmarks[PoseLandmarkIndex.RIGHT_ELBOW]);
    const lWrist = mirror(landmarks[PoseLandmarkIndex.LEFT_WRIST]);
    const rWrist = mirror(landmarks[PoseLandmarkIndex.RIGHT_WRIST]);
    const lHip = mirror(landmarks[PoseLandmarkIndex.LEFT_HIP]);
    const rHip = mirror(landmarks[PoseLandmarkIndex.RIGHT_HIP]);
    const lKnee = mirror(landmarks[PoseLandmarkIndex.LEFT_KNEE]);
    const rKnee = mirror(landmarks[PoseLandmarkIndex.RIGHT_KNEE]);
    const lAnkle = mirror(landmarks[PoseLandmarkIndex.LEFT_ANKLE]);
    const rAnkle = mirror(landmarks[PoseLandmarkIndex.RIGHT_ANKLE]);

    const midShoulders = this.getMidpoint(lShoulder, rShoulder);
    const midHips = this.getMidpoint(lHip, rHip);

    // 1. Inclinación global del torso y cabeza (en reposo apuntan hacia arriba: -PI/2)
    const UP_REST_ANGLE = -Math.PI / 2;
    const DOWN_REST_ANGLE = Math.PI / 2;

    const torsoGlobal = this.normalizeAngle(this.calculateAngle(midHips, midShoulders) - UP_REST_ANGLE);
    const headGlobal = this.normalizeAngle(this.calculateAngle(midShoulders, nose) - UP_REST_ANGLE);
    const headLocal = this.normalizeAngle(headGlobal - torsoGlobal);

    // 2. Brazos superiores e inferiores (en reposo cuelgan hacia abajo: +PI/2)
    // Como los contenedores de extremidades son hijos de TorsoContainer, restamos la rotación del padre
    const leftUpperArmGlobal = this.normalizeAngle(this.calculateAngle(lShoulder, lElbow) - DOWN_REST_ANGLE);
    const leftUpperArmLocal = this.normalizeAngle(leftUpperArmGlobal - torsoGlobal);

    const leftForearmGlobal = this.normalizeAngle(this.calculateAngle(lElbow, lWrist) - DOWN_REST_ANGLE);
    const leftForearmLocal = this.normalizeAngle(leftForearmGlobal - leftUpperArmGlobal);

    const rightUpperArmGlobal = this.normalizeAngle(this.calculateAngle(rShoulder, rElbow) - DOWN_REST_ANGLE);
    const rightUpperArmLocal = this.normalizeAngle(rightUpperArmGlobal - torsoGlobal);

    const rightForearmGlobal = this.normalizeAngle(this.calculateAngle(rElbow, rWrist) - DOWN_REST_ANGLE);
    const rightForearmLocal = this.normalizeAngle(rightForearmGlobal - rightUpperArmGlobal);

    // 3. Piernas: muslos y pantorrillas (en reposo apuntan hacia abajo: +PI/2)
    const leftThighGlobal = this.normalizeAngle(this.calculateAngle(lHip, lKnee) - DOWN_REST_ANGLE);
    const leftThighLocal = this.normalizeAngle(leftThighGlobal - torsoGlobal);

    const leftShinGlobal = this.normalizeAngle(this.calculateAngle(lKnee, lAnkle) - DOWN_REST_ANGLE);
    const leftShinLocal = this.normalizeAngle(leftShinGlobal - leftThighGlobal);

    const rightThighGlobal = this.normalizeAngle(this.calculateAngle(rHip, rKnee) - DOWN_REST_ANGLE);
    const rightThighLocal = this.normalizeAngle(rightThighGlobal - torsoGlobal);

    const rightShinGlobal = this.normalizeAngle(this.calculateAngle(rKnee, rAnkle) - DOWN_REST_ANGLE);
    const rightShinLocal = this.normalizeAngle(rightShinGlobal - rightThighGlobal);

    // Guardar ángulos sin offset para permitir calibración instantánea
    this.latestRawAngles = {
      torso: torsoGlobal,
      head: headLocal,
      leftUpperArm: leftUpperArmLocal,
      leftForearm: leftForearmLocal,
      rightUpperArm: rightUpperArmLocal,
      rightForearm: rightForearmLocal,
      leftThigh: leftThighLocal,
      leftShin: leftShinLocal,
      rightThigh: rightThighLocal,
      rightShin: rightShinLocal
    };

    // Aplicar offset de calibración y suavizado EMA (alpha = 0.25) a cada articulación
    const smoothed: CharacterPoseAngles = {
      torso: this.applyLowPassFilter(
        this.previousAngles.torso,
        this.normalizeAngle(this.latestRawAngles.torso - this.calibrationOffsets.torso)
      ),
      head: this.applyLowPassFilter(
        this.previousAngles.head,
        this.normalizeAngle(this.latestRawAngles.head - this.calibrationOffsets.head)
      ),
      leftUpperArm: this.applyLowPassFilter(
        this.previousAngles.leftUpperArm,
        this.normalizeAngle(this.latestRawAngles.leftUpperArm - this.calibrationOffsets.leftUpperArm)
      ),
      leftForearm: this.applyLowPassFilter(
        this.previousAngles.leftForearm,
        this.normalizeAngle(this.latestRawAngles.leftForearm - this.calibrationOffsets.leftForearm)
      ),
      rightUpperArm: this.applyLowPassFilter(
        this.previousAngles.rightUpperArm,
        this.normalizeAngle(this.latestRawAngles.rightUpperArm - this.calibrationOffsets.rightUpperArm)
      ),
      rightForearm: this.applyLowPassFilter(
        this.previousAngles.rightForearm,
        this.normalizeAngle(this.latestRawAngles.rightForearm - this.calibrationOffsets.rightForearm)
      ),
      leftThigh: this.applyLowPassFilter(
        this.previousAngles.leftThigh,
        this.normalizeAngle(this.latestRawAngles.leftThigh - this.calibrationOffsets.leftThigh)
      ),
      leftShin: this.applyLowPassFilter(
        this.previousAngles.leftShin,
        this.normalizeAngle(this.latestRawAngles.leftShin - this.calibrationOffsets.leftShin)
      ),
      rightThigh: this.applyLowPassFilter(
        this.previousAngles.rightThigh,
        this.normalizeAngle(this.latestRawAngles.rightThigh - this.calibrationOffsets.rightThigh)
      ),
      rightShin: this.applyLowPassFilter(
        this.previousAngles.rightShin,
        this.normalizeAngle(this.latestRawAngles.rightShin - this.calibrationOffsets.rightShin)
      )
    };

    this.previousAngles = smoothed;
    return smoothed;
  }

  /**
   * Calibra la postura del usuario como referencia neutra.
   * Si mode === 't-pose', asume que el usuario tiene los brazos extendidos horizontalmente (90°)
   * y calcula el offset respecto a la T-Pose ideal.
   */
  public calibrateNeutralPose(mode: 't-pose' | 'upright' = 't-pose'): void {
    if (mode === 't-pose') {
      // En modo espejo: el brazo izquierdo en pantalla (derecho del usuario) apunta a la izquierda (+PI/2 desde +Y)
      // y el brazo derecho en pantalla (izquierdo del usuario) apunta a la derecha (-PI/2 desde +Y)
      this.calibrationOffsets = {
        torso: this.latestRawAngles.torso,
        head: this.latestRawAngles.head,
        leftUpperArm: this.normalizeAngle(this.latestRawAngles.leftUpperArm - Math.PI / 2),
        leftForearm: this.latestRawAngles.leftForearm,
        rightUpperArm: this.normalizeAngle(this.latestRawAngles.rightUpperArm + Math.PI / 2),
        rightForearm: this.latestRawAngles.rightForearm,
        leftThigh: this.latestRawAngles.leftThigh,
        leftShin: this.latestRawAngles.leftShin,
        rightThigh: this.latestRawAngles.rightThigh,
        rightShin: this.latestRawAngles.rightShin
      };
    } else {
      this.calibrationOffsets = { ...this.latestRawAngles };
    }
    this._isCalibrated.set(true);
  }

  /**
   * Restablece la calibración a los valores anatómicos por defecto
   */
  public resetCalibration(): void {
    this.calibrationOffsets = { ...ZERO_ANGLES };
    this._isCalibrated.set(false);
  }

  /**
   * Acceso directo de lectura sin coste de subscripción para el ticker de Pixi.js
   */
  public getLatestSmoothedAngles(): CharacterPoseAngles {
    return this.previousAngles;
  }

  /**
   * Activa/desactiva una animación cinemática de demostración para probar a Leo en pantalla gigante sin cámara
   */
  public toggleDemoAnimation(): void {
    if (this._isDemoActive()) {
      this.stopDemoAnimation();
    } else {
      this.startDemoAnimation();
    }
  }

  public startDemoAnimation(): void {
    this._isDemoActive.set(true);
    const start = performance.now();

    const step = (now: number): void => {
      if (!this._isDemoActive()) return;
      const t = (now - start) * 0.0025;

      // Saludo alegre con el brazo derecho + balanceo natural de cuerpo, cabeza y piernas
      this.previousAngles = {
        torso: Math.sin(t) * 0.07,
        head: Math.sin(t * 1.2) * 0.12,
        leftUpperArm: 0.25 + Math.sin(t * 1.5) * 0.22,
        leftForearm: 0.15 + Math.cos(t * 1.5) * 0.2,
        rightUpperArm: -2.05 + Math.sin(t * 3.2) * 0.32,
        rightForearm: -0.35 + Math.sin(t * 3.2) * 0.28,
        leftThigh: Math.sin(t) * 0.16,
        leftShin: Math.max(0, -Math.sin(t) * 0.22),
        rightThigh: -Math.sin(t) * 0.16,
        rightShin: Math.max(0, Math.sin(t) * 0.22)
      };

      this.demoRafId = requestAnimationFrame(step);
    };

    this.demoRafId = requestAnimationFrame(step);
  }

  public stopDemoAnimation(): void {
    this._isDemoActive.set(false);
    if (this.demoRafId !== null) {
      cancelAnimationFrame(this.demoRafId);
      this.demoRafId = null;
    }
    this.previousAngles = { ...DEFAULT_ANGLES };
  }

  ngOnDestroy(): void {
    this.stopDemoAnimation();
    this.subscription.unsubscribe();
  }
}
