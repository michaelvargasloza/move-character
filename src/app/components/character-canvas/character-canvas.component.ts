import {
  Component,
  ChangeDetectionStrategy,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
  NgZone,
  inject,
  signal
} from '@angular/core';
import { Application, Assets, Container, Graphics, Sprite, Texture } from 'pixi.js';
import { KinematicsService } from '../../services/kinematics.service';
import { LEO_LANDSCAPES, LandscapeOption } from '../../config/landscapes.config';

export type LeoExpressionId =
  | 'neutral'
  | 'happy'
  | 'surprised'
  | 'wink'
  | 'confident'
  | 'serious'
  | 'laughing'
  | 'angry';

export interface LeoExpressionOption {
  id: LeoExpressionId;
  label: string;
  emoji: string;
  assetUrl: string;
}

export const LEO_EXPRESSIONS: ReadonlyArray<LeoExpressionOption> = [
  { id: 'neutral', label: 'Neutral', emoji: '😺', assetUrl: 'assets/leo/head-neutral.png' },
  { id: 'happy', label: 'Feliz', emoji: '😸', assetUrl: 'assets/leo/head-happy.png' },
  { id: 'laughing', label: 'Riendo', emoji: '😹', assetUrl: 'assets/leo/head-laughing.png' },
  { id: 'surprised', label: 'Sorprendido', emoji: '🙀', assetUrl: 'assets/leo/head-surprised.png' },
  { id: 'wink', label: 'Guiño', emoji: '😉', assetUrl: 'assets/leo/head-wink.png' },
  { id: 'confident', label: 'Confiado', emoji: '😼', assetUrl: 'assets/leo/head-confident.png' },
  { id: 'serious', label: 'Serio', emoji: '🐱', assetUrl: 'assets/leo/head-serious.png' },
  { id: 'angry', label: 'Enojado', emoji: '😾', assetUrl: 'assets/leo/head-angry.png' }
];

@Component({
  selector: 'app-character-canvas',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section #panelRoot class="character-panel">
      <header class="panel-header">
        <div class="panel-title">
          <span class="badge-icon">🐾</span>
          <h2>Leo el Tilcayo — Animación Full HD (WebGL 60 FPS)</h2>
        </div>

        <div class="header-actions">
          <button
            type="button"
            class="btn-mode"
            (click)="toggleAutoOpenPaws()">
            @if (autoOpenPaws()) {
              🐾 Manos: Auto (Saludo)
            } @else {
              ✊ Manos: Cerradas
            }
          </button>

          <button
            type="button"
            class="btn-mode"
            (click)="toggleRenderMode()">
            @if (renderMode() === 'leo-hd') {
              🎨 Skin: Leo Full HD
            } @else {
              🤖 Skin: Mannequin
            }
          </button>

          <button
            type="button"
            class="btn-fullscreen"
            (click)="toggleFullScreen()">
            @if (isFullscreen()) {
              ✕ Salir Pantalla Gigante
            } @else {
              ⛶ Pantalla Gigante
            }
          </button>
        </div>
      </header>

      <!-- Barra de Expresiones Faciales y Selector de Paisajes -->
      <div class="controls-bar">
        @if (renderMode() === 'leo-hd') {
          <div class="expressions-group">
            <span class="bar-label">Expresión:</span>
            @for (expr of expressions; track expr.id) {
              <button
                type="button"
                class="btn-expr"
                [class.active]="activeExpression() === expr.id"
                (click)="selectExpression(expr.id)">
                <span>{{ expr.emoji }}</span>
                <span>{{ expr.label }}</span>
              </button>
            }
          </div>
        }

        <div class="landscape-group">
          <label class="bar-label" for="landscapeSelect">Paisaje:</label>
          <select
            id="landscapeSelect"
            class="landscape-select"
            [value]="activeLandscapeId()"
            (change)="onLandscapeChange($event)">
            @for (bg of landscapes; track bg.id) {
              <option [value]="bg.id">{{ bg.icon }} {{ bg.label }}</option>
            }
          </select>
        </div>
      </div>

      <!-- Contenedor centrado 1:1 para que todos los paisajes cuadrados se muestren completos sin recorte -->
      <div class="square-stage-host">
        <div #pixiContainer class="pixi-stage-wrapper"></div>
      </div>
    </section>
  `,
  styles: [`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }

    .character-panel {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      background: #0f172a;
      padding: 1rem;
      gap: 0.65rem;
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
      font-weight: 700;
      color: #f8fafc;
      margin: 0;
    }

    .header-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.45rem;
    }

    .btn-mode,
    .btn-fullscreen {
      background: #1e293b;
      color: #e2e8f0;
      border: 1px solid #334155;
      border-radius: 0.5rem;
      padding: 0.35rem 0.7rem;
      font-size: 0.75rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.15s ease;
    }

    .btn-mode:hover {
      background: #334155;
      border-color: #475569;
    }

    .btn-fullscreen {
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      border-color: rgba(245, 158, 11, 0.4);
    }

    .btn-fullscreen:hover {
      background: rgba(245, 158, 11, 0.28);
    }

    .controls-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem 0.85rem;
      padding: 0.45rem 0.65rem;
      background: #020617;
      border: 1px solid #1e293b;
      border-radius: 0.6rem;
    }

    .expressions-group,
    .landscape-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.35rem;
    }

    .bar-label {
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      color: #64748b;
      margin-right: 0.2rem;
    }

    .landscape-select {
      background: #0f172a;
      color: #e2e8f0;
      border: 1px solid #334155;
      border-radius: 0.45rem;
      padding: 0.28rem 0.65rem;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
      outline: none;
      transition: border-color 0.15s ease, background 0.15s ease;
    }

    .landscape-select:hover,
    .landscape-select:focus {
      background: #1e293b;
      border-color: #38bdf8;
    }

    .btn-expr {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
      padding: 0.25rem 0.55rem;
      border-radius: 0.4rem;
      border: 1px solid transparent;
      background: #0f172a;
      color: #cbd5e1;
      font-size: 0.74rem;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.12s ease;
    }

    .btn-expr:hover {
      background: #1e293b;
      color: #ffffff;
    }

    .btn-expr.active {
      background: rgba(14, 165, 233, 0.2);
      color: #38bdf8;
      border-color: rgba(56, 189, 248, 0.5);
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

    .pixi-stage-wrapper {
      width: min(100cqw, 100cqh);
      height: min(100cqw, 100cqh);
      aspect-ratio: 1 / 1;
      background: radial-gradient(circle at 50% 45%, #1e293b 0%, #090d16 100%);
      border-radius: 0.75rem;
      border: 1px solid #1e293b;
      overflow: hidden;
      position: relative;
    }
  `]
})
export class CharacterCanvasComponent implements AfterViewInit, OnDestroy {
  @ViewChild('pixiContainer', { static: true }) pixiContainer!: ElementRef<HTMLDivElement>;
  @ViewChild('panelRoot', { static: true }) panelRoot!: ElementRef<HTMLElement>;

  private readonly ngZone = inject(NgZone);
  private readonly kinematicsService = inject(KinematicsService);

  public readonly expressions = LEO_EXPRESSIONS;
  public readonly landscapes: ReadonlyArray<LandscapeOption> = LEO_LANDSCAPES;
  public readonly activeExpression = signal<LeoExpressionId>('neutral');
  public readonly activeLandscapeId = signal<string>('none');
  public readonly renderMode = signal<'leo-hd' | 'mannequin'>('leo-hd');
  public readonly autoOpenPaws = signal<boolean>(true);
  public readonly isFullscreen = signal<boolean>(false);

  private app: Application | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private elapsedTickerTime = 0;

  private readonly onFullscreenChange = (): void => {
    this.ngZone.run(() => {
      this.isFullscreen.set(Boolean(document.fullscreenElement));
    });
    requestAnimationFrame(() => {
      this.app?.resize();
      this.centerRigOnStage();
    });
  };

  // Capa de fondo WebGL (paisaje) y sombra suave de contacto bajo los pies de Leo
  private backgroundSprite: Sprite | null = null;
  private groundShadow: Graphics | null = null;

  // Árbol jerárquico de contenedores cinemáticos (Forward Kinematics Rig)
  private torsoContainer!: Container;
  private tailContainer!: Container;
  private headContainer!: Container;
  private leftArmContainer!: Container;
  private leftForearmContainer!: Container;
  private rightArmContainer!: Container;
  private rightForearmContainer!: Container;
  private leftLegContainer!: Container;
  private leftShinContainer!: Container;
  private rightLegContainer!: Container;
  private rightShinContainer!: Container;

  // Referencias directas a Sprites para cambio instantáneo de expresión facial y manos en Full HD
  private headSprite: Sprite | null = null;
  private leftForearmClosedSprite: Sprite | null = null;
  private leftForearmOpenSprite: Sprite | null = null;
  private rightForearmClosedSprite: Sprite | null = null;
  private rightForearmOpenSprite: Sprite | null = null;

  /**
   * Coordenadas de articulaciones en resolución nativa Full HD de los recortes de Leo el Tilcayo
   */
  private readonly LEO_HD_SPECS = {
    headY: -515,
    shoulderX: 156,
    shoulderY: -402,
    upperArmLength: 130,
    hipX: 88,
    hipY: -45,
    thighLength: 190,
    tailX: 95,
    tailY: -38,
    totalHeight: 1120
  };

  ngAfterViewInit(): void {
    document.addEventListener('fullscreenchange', this.onFullscreenChange);
    this.ngZone.runOutsideAngular(() => {
      this.initPixiApplication();
    });
  }

  private async initPixiApplication(): Promise<void> {
    const hostEl = this.pixiContainer.nativeElement;

    const app = new Application();
    await app.init({
      resizeTo: hostEl,
      backgroundAlpha: 0,
      antialias: true,
      // Soporte nativo para pantallas gigantes Full HD / 4K
      resolution: Math.max(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      preference: 'webgl'
    });

    this.app = app;
    hostEl.appendChild(app.canvas);

    this.buildCharacterHierarchy();
    await this.loadLeoFullHdTextures();
    await this.applyLandscape(this.activeLandscapeId());
    this.centerRigOnStage();

    this.resizeObserver = new ResizeObserver(() => {
      if (!this.app) return;
      // Forzamos app.resize() antes de recalcular el layout para que app.screen tenga el alto exacto
      // incluso cuando cambia el tamaño de la barra de controles (ej. al alternar a Mannequin)
      this.app.resize();
      this.centerRigOnStage();
    });
    this.resizeObserver.observe(hostEl);

    app.ticker.add((ticker) => {
      this.elapsedTickerTime += ticker.deltaTime * 0.05;
      this.updateRigRotations();
    });
  }

  /**
   * Construye el árbol jerárquico de contenedores con las proporciones Full HD de Leo el Tilcayo:
   * TorsoContainer
   *  ├── TailContainer (pivote en la base de la cola detrás de la cadera)
   *  ├── LeftLegContainer (pivote en cadera) -> LeftShinContainer (pivote en rodilla)
   *  ├── RightLegContainer (pivote en cadera) -> RightShinContainer (pivote en rodilla)
   *  ├── TorsoSprite (polera blanca + pretina del jean)
   *  ├── LeftArmContainer (pivote en hombro izquierdo) -> LeftForearmContainer (pivote en codo, detrás de la manga)
   *  ├── RightArmContainer (pivote en hombro derecho) -> RightForearmContainer (pivote en codo, detrás de la manga)
   *  └── HeadContainer (pivote en la base del cuello)
   */
  private buildCharacterHierarchy(): void {
    if (!this.app) return;

    const s = this.LEO_HD_SPECS;

    this.torsoContainer = new Container();
    this.torsoContainer.label = 'TorsoContainer';
    this.torsoContainer.pivot.set(0, 0);

    // Cola de Leo (detrás del cuerpo)
    this.tailContainer = new Container();
    this.tailContainer.label = 'TailContainer';
    this.tailContainer.position.set(s.tailX, s.tailY);
    this.tailContainer.pivot.set(0, 0);

    // Cabeza de Leo (al frente del cuello de la polera)
    this.headContainer = new Container();
    this.headContainer.label = 'HeadContainer';
    this.headContainer.position.set(0, s.headY);
    this.headContainer.pivot.set(0, 0);

    // Brazo Izquierdo -> Antebrazo Izquierdo
    this.leftArmContainer = new Container();
    this.leftArmContainer.label = 'LeftArmContainer';
    this.leftArmContainer.position.set(-s.shoulderX, s.shoulderY);
    this.leftArmContainer.pivot.set(0, 0);

    this.leftForearmContainer = new Container();
    this.leftForearmContainer.label = 'LeftForearmContainer';
    this.leftForearmContainer.position.set(0, s.upperArmLength);
    this.leftForearmContainer.pivot.set(0, 0);
    this.leftArmContainer.addChild(this.leftForearmContainer);

    // Brazo Derecho -> Antebrazo Derecho
    this.rightArmContainer = new Container();
    this.rightArmContainer.label = 'RightArmContainer';
    this.rightArmContainer.position.set(s.shoulderX, s.shoulderY);
    this.rightArmContainer.pivot.set(0, 0);

    this.rightForearmContainer = new Container();
    this.rightForearmContainer.label = 'RightForearmContainer';
    this.rightForearmContainer.position.set(0, s.upperArmLength);
    this.rightForearmContainer.pivot.set(0, 0);
    this.rightArmContainer.addChild(this.rightForearmContainer);

    // Pierna Izquierda -> Pantorrilla Izquierda
    this.leftLegContainer = new Container();
    this.leftLegContainer.label = 'LeftLegContainer';
    this.leftLegContainer.position.set(-s.hipX, s.hipY);
    this.leftLegContainer.pivot.set(0, 0);

    this.leftShinContainer = new Container();
    this.leftShinContainer.label = 'LeftShinContainer';
    this.leftShinContainer.position.set(0, s.thighLength);
    this.leftShinContainer.pivot.set(0, 0);
    this.leftLegContainer.addChild(this.leftShinContainer);

    // Pierna Derecha -> Pantorrilla Derecha
    this.rightLegContainer = new Container();
    this.rightLegContainer.label = 'RightLegContainer';
    this.rightLegContainer.position.set(s.hipX, s.hipY);
    this.rightLegContainer.pivot.set(0, 0);

    this.rightShinContainer = new Container();
    this.rightShinContainer.label = 'RightShinContainer';
    this.rightShinContainer.position.set(0, s.thighLength);
    this.rightShinContainer.pivot.set(0, 0);
    this.rightLegContainer.addChild(this.rightShinContainer);

    this.torsoContainer.addChild(
      this.tailContainer,
      this.leftLegContainer,
      this.rightLegContainer,
      this.leftArmContainer,
      this.rightArmContainer,
      this.headContainer
    );

    // Sombra elíptica sutil de contacto justo bajo las suelas para asentar a Leo sobre los paisajes
    this.groundShadow = new Graphics()
      .ellipse(0, 0, 255, 34)
      .fill({ color: 0x020617, alpha: 0.28 });
    this.groundShadow.visible = false;

    this.app.stage.addChild(this.groundShadow, this.torsoContainer);
  }

  /**
   * Precarga y monta todos los recortes Full HD de "Leo el Tilcayo" con sus respectivos anchors
   */
  public async loadLeoFullHdTextures(): Promise<void> {
    const bodyAssets = [
      'assets/leo/torso.png',
      'assets/leo/tail.png',
      'assets/leo/left-upper-arm.png',
      'assets/leo/right-upper-arm.png',
      'assets/leo/left-forearm.png',
      'assets/leo/right-forearm.png',
      'assets/leo/left-forearm-open.png',
      'assets/leo/right-forearm-open.png',
      'assets/leo/left-thigh.png',
      'assets/leo/right-thigh.png',
      'assets/leo/left-shin.png',
      'assets/leo/right-shin.png',
      ...LEO_EXPRESSIONS.map((e) => e.assetUrl)
    ];

    await Assets.load(bodyAssets);
    this.clearVisualPrimitives();

    // 1. Cola anillada (escalada a 0.38 para igualar la proporción de hoja_personaje.png)
    const tailSprite = Sprite.from('assets/leo/tail.png');
    tailSprite.anchor.set(0.24, 0.85);
    tailSprite.scale.set(0.38);
    this.tailContainer.addChild(tailSprite);

    // 2. Torso (polera blanca + pelvis de jean: insertado sobre las piernas y debajo de los brazos/cabeza)
    // Normalizamos la escala automáticamente según la resolución de la textura (ej. 1024x1312 Full HD -> ~0.54x / 0.50y)
    const torsoSprite = Sprite.from('assets/leo/torso.png');
    torsoSprite.anchor.set(0.50, 0.88);
    const torsoBaseScale = 512 / torsoSprite.texture.width;
    torsoSprite.scale.set(torsoBaseScale * 1.08, torsoBaseScale);
    this.torsoContainer.addChildAt(torsoSprite, 3);

    // 3. Cabeza (con normalización automática entre 1254px y 1024px)
    const currentExpr = LEO_EXPRESSIONS.find((e) => e.id === this.activeExpression()) ?? LEO_EXPRESSIONS[0];
    this.headSprite = Sprite.from(currentExpr.assetUrl);
    this.applyHeadNormalization(this.headSprite);
    this.headContainer.addChild(this.headSprite);

    // 4. Brazos superiores (mangas blancas 576x704 Full HD -> normalizadas a 288px base)
    const leftUpperArm = Sprite.from('assets/leo/left-upper-arm.png');
    leftUpperArm.anchor.set(0.50, 0.27);
    leftUpperArm.scale.set(288 / leftUpperArm.texture.width);
    this.leftArmContainer.addChild(leftUpperArm);

    const rightUpperArm = Sprite.from('assets/leo/right-upper-arm.png');
    rightUpperArm.anchor.set(0.50, 0.27);
    rightUpperArm.scale.set(288 / rightUpperArm.texture.width);
    this.rightArmContainer.addChild(rightUpperArm);

    // 5. Antebrazos (672x928 Full HD -> normalizados a 336px base, mismo anchor 0.50/0.21 para cambio sin salto)
    this.leftForearmClosedSprite = Sprite.from('assets/leo/left-forearm.png');
    this.leftForearmClosedSprite.anchor.set(0.50, 0.21);
    this.leftForearmClosedSprite.scale.set(336 / this.leftForearmClosedSprite.texture.width);

    this.leftForearmOpenSprite = Sprite.from('assets/leo/left-forearm-open.png');
    this.leftForearmOpenSprite.anchor.set(0.50, 0.21);
    this.leftForearmOpenSprite.scale.set(336 / this.leftForearmOpenSprite.texture.width);
    this.leftForearmOpenSprite.visible = false;

    this.leftForearmContainer.addChild(this.leftForearmClosedSprite, this.leftForearmOpenSprite);

    this.rightForearmClosedSprite = Sprite.from('assets/leo/right-forearm.png');
    this.rightForearmClosedSprite.anchor.set(0.50, 0.21);
    this.rightForearmClosedSprite.scale.set(336 / this.rightForearmClosedSprite.texture.width);

    this.rightForearmOpenSprite = Sprite.from('assets/leo/right-forearm-open.png');
    this.rightForearmOpenSprite.anchor.set(0.50, 0.21);
    this.rightForearmOpenSprite.scale.set(336 / this.rightForearmOpenSprite.texture.width);
    this.rightForearmOpenSprite.visible = false;

    this.rightForearmContainer.addChild(this.rightForearmClosedSprite, this.rightForearmOpenSprite);

    // 6. Piernas: Muslos (576x736 -> 288px base) y Pantorrillas con Zapatillas Rojas (1088x960 -> 544px base)
    const leftThigh = Sprite.from('assets/leo/left-thigh.png');
    leftThigh.anchor.set(0.50, 0.24);
    leftThigh.scale.set(288 / leftThigh.texture.width);
    this.leftLegContainer.addChildAt(leftThigh, 0);

    const leftShin = Sprite.from('assets/leo/left-shin.png');
    leftShin.anchor.set(0.50, 0.22);
    leftShin.scale.set(544 / leftShin.texture.width);
    this.leftShinContainer.addChild(leftShin);

    const rightThigh = Sprite.from('assets/leo/right-thigh.png');
    rightThigh.anchor.set(0.50, 0.24);
    rightThigh.scale.set(288 / rightThigh.texture.width);
    this.rightLegContainer.addChildAt(rightThigh, 0);

    const rightShin = Sprite.from('assets/leo/right-shin.png');
    rightShin.anchor.set(0.50, 0.22);
    rightShin.scale.set(544 / rightShin.texture.width);
    this.rightShinContainer.addChild(rightShin);
  }

  /**
   * Dibuja el mannequin procedural de pruebas en caso de cambiar de modo
   */
  private drawProceduralMannequin(): void {
    this.clearVisualPrimitives();
    const s = this.LEO_HD_SPECS;

    const torsoGfx = new Graphics()
      .roundRect(-140, -450, 280, 450, 50)
      .fill({ color: 0x3b82f6 })
      .stroke({ width: 8, color: 0x93c5fd });
    this.torsoContainer.addChildAt(torsoGfx, 3);

    const headGfx = new Graphics()
      .circle(0, -140, 130)
      .fill({ color: 0xf8fafc })
      .stroke({ width: 8, color: 0x38bdf8 });
    this.headContainer.addChild(headGfx);

    const makeLimb = (len: number, thick: number, color: number): Graphics =>
      new Graphics()
        .roundRect(-thick / 2, -thick / 2, thick, len + thick, thick / 2)
        .fill({ color })
        .stroke({ width: 6, color: 0xe2e8f0 })
        .circle(0, 0, thick * 0.35)
        .fill({ color: 0xf59e0b });

    this.leftArmContainer.addChild(makeLimb(s.upperArmLength, 68, 0x6366f1));
    this.leftForearmContainer.addChild(makeLimb(170, 58, 0x818cf8));
    this.rightArmContainer.addChild(makeLimb(s.upperArmLength, 68, 0x6366f1));
    this.rightForearmContainer.addChild(makeLimb(170, 58, 0x818cf8));

    this.leftLegContainer.addChildAt(makeLimb(s.thighLength, 82, 0x0ea5e9), 0);
    this.leftShinContainer.addChild(makeLimb(190, 74, 0x38bdf8));
    this.rightLegContainer.addChildAt(makeLimb(s.thighLength, 82, 0x0ea5e9), 0);
    this.rightShinContainer.addChild(makeLimb(190, 74, 0x38bdf8));
  }

  private clearVisualPrimitives(): void {
    const containers = [
      this.torsoContainer,
      this.tailContainer,
      this.headContainer,
      this.leftArmContainer,
      this.leftForearmContainer,
      this.rightArmContainer,
      this.rightForearmContainer,
      this.leftLegContainer,
      this.leftShinContainer,
      this.rightLegContainer,
      this.rightShinContainer
    ];

    for (const c of containers) {
      for (let i = c.children.length - 1; i >= 0; i--) {
        const child = c.children[i];
        if (child instanceof Sprite || child instanceof Graphics) {
          c.removeChildAt(i);
          child.destroy();
        }
      }
    }

    this.headSprite = null;
    this.leftForearmClosedSprite = null;
    this.leftForearmOpenSprite = null;
    this.rightForearmClosedSprite = null;
    this.rightForearmOpenSprite = null;
  }

  public onLandscapeChange(event: Event): void {
    const selectEl = event.target as HTMLSelectElement;
    this.selectLandscape(selectEl.value);
  }

  public async selectLandscape(landscapeId: string): Promise<void> {
    this.activeLandscapeId.set(landscapeId);
    await this.ngZone.runOutsideAngular(() => this.applyLandscape(landscapeId));
  }

  /**
   * Carga bajo demanda (con caché automático de Pixi Assets) y monta el paisaje de fondo
   * detrás de Leo manteniendo relación de aspecto tipo `object-fit: cover`
   */
  private async applyLandscape(landscapeId: string): Promise<void> {
    if (!this.app) return;

    const option = this.landscapes.find((bg) => bg.id === landscapeId);
    if (!option || !option.assetUrl) {
      if (this.backgroundSprite) {
        this.backgroundSprite.visible = false;
      }
      if (this.groundShadow) {
        this.groundShadow.visible = false;
      }
      return;
    }

    try {
      const texture = await Assets.load<Texture>(option.assetUrl);

      // Si el usuario cambió rápidamente a otro paisaje mientras cargaba este, ignoramos el resultado viejo
      if (this.activeLandscapeId() !== landscapeId || !this.app) return;

      if (!this.backgroundSprite) {
        this.backgroundSprite = new Sprite(texture);
        this.backgroundSprite.anchor.set(0.5, 0.5);
        this.app.stage.addChildAt(this.backgroundSprite, 0);
      } else {
        this.backgroundSprite.texture = texture;
        this.backgroundSprite.visible = true;
      }

      if (this.groundShadow) {
        this.groundShadow.visible = true;
      }

      this.updateBackgroundLayout();
    } catch (error) {
      console.error(`[CharacterCanvasComponent] No se pudo cargar el paisaje "${option.assetUrl}":`, error);
    }
  }

  private updateBackgroundLayout(): void {
    if (!this.app || !this.backgroundSprite || !this.backgroundSprite.visible) return;
    const width = this.app.screen.width;
    const height = this.app.screen.height;
    const texW = this.backgroundSprite.texture.width;
    const texH = this.backgroundSprite.texture.height;

    if (texW <= 0 || texH <= 0) return;

    const activeOption = this.landscapes.find((bg) => bg.id === this.activeLandscapeId());
    const vAlign = activeOption?.verticalAlign ?? 0.5;

    // Ajuste tipo `object-fit: cover` respetando `verticalAlign` (ej. 0.90 en Yungas para elevar el camino de tierra)
    const coverScale = Math.max(width / texW, height / texH);
    const scaledH = texH * coverScale;
    const overflowY = Math.max(0, scaledH - height);
    const bgCenterY = scaledH * 0.5 - overflowY * vAlign;

    this.backgroundSprite.scale.set(coverScale);
    this.backgroundSprite.position.set(width * 0.5, bgCenterY);
  }

  public selectExpression(exprId: LeoExpressionId): void {
    this.activeExpression.set(exprId);
    const expr = LEO_EXPRESSIONS.find((e) => e.id === exprId);
    if (expr && this.headSprite) {
      this.headSprite.texture = Texture.from(expr.assetUrl);
      this.applyHeadNormalization(this.headSprite);
    }
  }

  /**
   * Mantiene todas las cabezas (1254px remasterizada y 1024px de expresiones) exactamente al mismo tamaño
   * anatómico respecto al torso (~840px de ancho visual) y con la barbilla apoyada sobre el cuello.
   */
  private applyHeadNormalization(sprite: Sprite): void {
    const texWidth = sprite.texture.width;
    if (texWidth > 1100) {
      sprite.scale.set(0.69);
      sprite.anchor.set(0.50, 0.89);
    } else {
      sprite.scale.set(1.0);
      sprite.anchor.set(0.50, 0.88);
    }
  }

  public async toggleRenderMode(): Promise<void> {
    if (this.renderMode() === 'leo-hd') {
      this.renderMode.set('mannequin');
      this.drawProceduralMannequin();
    } else {
      this.renderMode.set('leo-hd');
      await this.loadLeoFullHdTextures();
    }

    // Esperamos un frame para que Angular actualice la altura de `.controls-bar` y reajustamos fondo + sombra
    requestAnimationFrame(() => {
      this.app?.resize();
      this.centerRigOnStage();
    });
  }

  public toggleAutoOpenPaws(): void {
    this.autoOpenPaws.update((v) => !v);
  }

  public toggleFullScreen(): void {
    // Ponemos toda la aplicación en pantalla completa para mantener visibles ambos cuadros 1:1
    // (Cámara de captura a la izquierda + Leo con su paisaje completo 1:1 a la derecha)
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  }

  /**
   * Actualiza la rotación de cada contenedor en el ticker de Pixi (60 FPS fuera de Angular)
   */
  private updateRigRotations(): void {
    if (!this.torsoContainer) return;

    const angles = this.kinematicsService.getLatestSmoothedAngles();

    this.torsoContainer.rotation = angles.torso;
    this.headContainer.rotation = angles.head;

    this.leftArmContainer.rotation = angles.leftUpperArm;
    this.leftForearmContainer.rotation = angles.leftForearm;

    this.rightArmContainer.rotation = angles.rightUpperArm;
    this.rightForearmContainer.rotation = angles.rightForearm;

    this.leftLegContainer.rotation = angles.leftThigh;
    this.leftShinContainer.rotation = angles.leftShin;

    this.rightLegContainer.rotation = angles.rightThigh;
    this.rightShinContainer.rotation = angles.rightShin;

    // Movimiento secundario orgánico de la cola de Leo (oscilación felina + inercia del torso)
    this.tailContainer.rotation = Math.sin(this.elapsedTickerTime * 1.4) * 0.14 - angles.torso * 1.2;

    // Cambio automático entre mano cerrada y pata abierta con almohadilla cuando el usuario levanta la mano (saludo)
    if (this.leftForearmClosedSprite && this.leftForearmOpenSprite) {
      const leftTotalRaise = Math.abs(angles.leftUpperArm) + Math.abs(angles.leftForearm * 0.5);
      const showLeftOpen = this.autoOpenPaws() && leftTotalRaise > 0.75;
      this.leftForearmClosedSprite.visible = !showLeftOpen;
      this.leftForearmOpenSprite.visible = showLeftOpen;
    }

    if (this.rightForearmClosedSprite && this.rightForearmOpenSprite) {
      const rightTotalRaise = Math.abs(angles.rightUpperArm) + Math.abs(angles.rightForearm * 0.5);
      const showRightOpen = this.autoOpenPaws() && rightTotalRaise > 0.75;
      this.rightForearmClosedSprite.visible = !showRightOpen;
      this.rightForearmOpenSprite.visible = showRightOpen;
    }
  }

  private centerRigOnStage(): void {
    if (!this.app || !this.torsoContainer) return;
    const width = this.app.screen.width;
    const height = this.app.screen.height;

    // En el escenario cuadrado 1:1:
    // - Escalamos a Leo al 56% de la altura del cuadro para dejar visibles monumentos/cielos arriba
    // - Fijamos sus suelas exactamente en 88% (apoyadas en la plaza, colina o camino de tierra de los fondos 1:1)
    const scale = Math.min(width / 2350, (height * 0.56) / 1675);
    const clampedScale = Math.max(0.10, Math.min(scale, 1.0));

    this.torsoContainer.scale.set(clampedScale);

    // Posición fija invariante de Leo en pantalla (exactamente igual en Estudio Oscuro y en cualquier paisaje)
    const FIXED_GROUND_Y = 0.88;
    const feetOffsetY = this.renderMode() === 'leo-hd' ? 464 : 374;
    const feetScreenY = height * FIXED_GROUND_Y;
    const torsoY = feetScreenY - feetOffsetY * clampedScale;

    this.torsoContainer.position.set(width * 0.5, torsoY);

    if (this.groundShadow) {
      this.groundShadow.scale.set(clampedScale);
      this.groundShadow.position.set(width * 0.5, feetScreenY);
    }

    this.updateBackgroundLayout();
  }

  ngOnDestroy(): void {
    document.removeEventListener('fullscreenchange', this.onFullscreenChange);
    this.resizeObserver?.disconnect();
    if (this.app) {
      this.app.destroy(true, { children: true });
      this.app = null;
    }
  }
}
