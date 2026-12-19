import { Container, Graphics, Text } from 'pixi.js';
import { DISPLAY, ENGINE, GAME_NAME } from '../config';
import type { SimulationEvent, SimulationSnapshot } from '../sim/sim';

interface StickerPopup {
  container: Container;
  age: number;
  lifetime: number;
  targetRotation: number;
}

export class HudLayer extends Container {
  private readonly topLeftPanel = new Graphics();
  private readonly titleText: Text;
  private readonly modeBadge = new Graphics();
  private readonly modeText: Text;

  private readonly telemetryPanel = new Graphics();
  private readonly speedValueText: Text;
  private readonly speedUnitText: Text;
  private readonly gearValueText: Text;
  private readonly rpmBarBg = new Graphics();
  private readonly rpmBarFill = new Graphics();
  private readonly rpmLabelText: Text;

  private readonly controlsBar = new Graphics();
  private readonly controlsText: Text;

  private readonly debugPanel = new Graphics();
  private readonly debugText: Text;

  private readonly popupsContainer = new Container();
  private readonly popups: StickerPopup[] = [];

  private lastWidth = 0;
  private lastHeight = 0;

  constructor() {
    super();

    this.titleText = new Text({
      text: GAME_NAME.toUpperCase(),
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 34,
        letterSpacing: 3,
      },
    });

    this.modeText = new Text({
      text: 'ROOKIE',
      style: {
        fill: DISPLAY.palette.nightNavy,
        fontFamily: '"Courier New", monospace',
        fontSize: 15,
        fontWeight: 'bold',
        letterSpacing: 2,
      },
    });

    this.speedValueText = new Text({
      text: '0',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: '"Courier New", monospace',
        fontSize: 52,
        fontWeight: 'bold',
      },
    });
    this.speedValueText.anchor.set(1, 0);

    this.speedUnitText = new Text({
      text: 'KM/H',
      style: {
        fill: DISPLAY.palette.blue,
        fontFamily: '"Courier New", monospace',
        fontSize: 16,
        fontWeight: 'bold',
        letterSpacing: 2,
      },
    });

    this.gearValueText = new Text({
      text: 'G1',
      style: {
        fill: DISPLAY.palette.amber,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 42,
        letterSpacing: 1,
      },
    });
    this.gearValueText.anchor.set(0.5, 0);

    this.rpmLabelText = new Text({
      text: '1300 RPM',
      style: {
        fill: DISPLAY.palette.mutedText,
        fontFamily: '"Courier New", monospace',
        fontSize: 14,
        fontWeight: 'bold',
      },
    });

    this.controlsText = new Text({
      text: 'W/↑ THROTTLE   S/↓ BRAKE   A/D LEAN   Q/E SHIFT   SPACE CLUTCH   M MODE   R RESTART   F1 DEBUG',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: '"Courier New", monospace',
        fontSize: 13,
        letterSpacing: 1,
      },
    });

    this.debugText = new Text({
      text: '',
      style: {
        fill: DISPLAY.palette.white,
        fontFamily: '"Courier New", monospace',
        fontSize: 14,
      },
    });

    this.addChild(
      this.topLeftPanel,
      this.titleText,
      this.modeBadge,
      this.modeText,
      this.telemetryPanel,
      this.rpmBarBg,
      this.rpmBarFill,
      this.speedValueText,
      this.speedUnitText,
      this.gearValueText,
      this.rpmLabelText,
      this.controlsBar,
      this.controlsText,
      this.debugPanel,
      this.debugText,
      this.popupsContainer,
    );

    this.debugPanel.visible = false;
    this.debugText.visible = false;
  }

  triggerEvents(events: readonly SimulationEvent[], width: number, height: number): void {
    for (const event of events) {
      if (event === 'cleanLanding') {
        this.spawnSticker('CLEAN LANDING!', DISPLAY.palette.amber, width * 0.5, height * 0.24, -0.07);
      } else if (event === 'wheelie') {
        this.spawnSticker('WHEELIE!', DISPLAY.palette.blue, width * 0.5, height * 0.24, 0.06);
      } else if (event === 'crash') {
        this.spawnSticker('CRASH!  [R] RESTART', DISPLAY.palette.amber, width * 0.5, height * 0.26, -0.04);
      }
    }
  }

  update(snapshot: SimulationSnapshot, width: number, height: number, debugVisible: boolean, dtSeconds: number): void {
    if (width !== this.lastWidth || height !== this.lastHeight) {
      this.lastWidth = width;
      this.lastHeight = height;
      this.layout(width, height);
    }

    // Mode pill
    const isPro = snapshot.mode === 'pro';
    this.modeText.text = isPro ? 'PRO · MANUAL' : 'ROOKIE · AUTO';
    this.modeBadge.clear();
    this.modeBadge
      .roundRect(28, 66, isPro ? 148 : 158, 26, 6)
      .fill(isPro ? DISPLAY.palette.amber : DISPLAY.palette.blue);

    // Speed, gear & RPM bar
    const kmh = Math.round(snapshot.speed * 3.6);
    this.speedValueText.text = `${kmh}`;
    this.gearValueText.text = `G${snapshot.gear}`;
    this.rpmLabelText.text = snapshot.stalled ? 'STALLED · HOLD CLUTCH' : `${Math.round(snapshot.rpm)} RPM`;
    this.rpmLabelText.style.fill = snapshot.stalled ? DISPLAY.palette.amber : DISPLAY.palette.mutedText;

    const rpmRatio = Math.max(0, Math.min(1, snapshot.rpm / ENGINE.limiterCutRpm));
    const barW = 248;
    const barX = width - 284;
    const barY = 92;
    const barColor = snapshot.rpm >= ENGINE.redlineRpm - 800 ? DISPLAY.palette.amber : DISPLAY.palette.blue;

    this.rpmBarFill.clear();
    if (rpmRatio > 0.01) {
      this.rpmBarFill.roundRect(barX, barY, barW * rpmRatio, 12, 4).fill(barColor);
    }

    // Debug panel
    this.debugPanel.visible = debugVisible;
    this.debugText.visible = debugVisible;
    if (debugVisible) {
      this.debugText.text = [
        'DEBUG [F1]',
        `Speed   ${(snapshot.speed * 3.6).toFixed(1)} km/h`,
        `RPM     ${snapshot.rpm.toFixed(0)}`,
        `Gear    ${snapshot.gear}`,
        `Clutch  ${(snapshot.clutch * 100).toFixed(0)}%`,
        `Lean    ${snapshot.lean.toFixed(2)} rad`,
        `Ground  R:${snapshot.rearWheelGrounded ? 'yes' : 'no'}  F:${snapshot.frontWheelGrounded ? 'yes' : 'no'}`,
      ].join('\n');
    }

    // Animate tilted sticker pop-ups
    for (let i = this.popups.length - 1; i >= 0; i -= 1) {
      const p = this.popups[i];
      p.age += dtSeconds;
      const t = p.age / p.lifetime;
      if (t >= 1) {
        this.popupsContainer.removeChild(p.container);
        p.container.destroy({ children: true });
        this.popups.splice(i, 1);
        continue;
      }
      // Snappy overshoot pop-in, then gentle rise & fade-out
      const popScale = t < 0.16 ? easeOutBack(t / 0.16) : 1;
      p.container.scale.set(popScale);
      p.container.rotation = p.targetRotation;
      p.container.y -= dtSeconds * 22;
      p.container.alpha = t > 0.7 ? (1 - t) / 0.3 : 1;
    }
  }

  private layout(width: number, height: number): void {
    // Top-left title panel
    this.topLeftPanel.clear();
    this.topLeftPanel
      .roundRect(18, 16, 200, 86, 10)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.72 })
      .stroke({ color: DISPLAY.palette.blue, width: 2, alpha: 0.65 });
    this.titleText.position.set(28, 22);
    this.modeText.position.set(38, 70);

    // Top-right telemetry cluster
    const panelW = 286;
    const panelX = width - panelW - 18;
    this.telemetryPanel.clear();
    this.telemetryPanel
      .roundRect(panelX, 16, panelW, 118, 10)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.78 })
      .stroke({ color: DISPLAY.palette.blue, width: 2, alpha: 0.75 });

    this.gearValueText.position.set(panelX + 46, 28);
    this.speedValueText.position.set(width - 96, 22);
    this.speedUnitText.position.set(width - 88, 52);

    this.rpmBarBg.clear();
    this.rpmBarBg.roundRect(width - 284, 92, 248, 12, 4).fill(DISPLAY.palette.midNavy);
    // Redline marker tick
    const redlineX = width - 284 + 248 * (ENGINE.redlineRpm / ENGINE.limiterCutRpm);
    this.rpmBarBg.rect(redlineX, 89, 3, 18).fill(DISPLAY.palette.amber);
    this.rpmLabelText.position.set(width - 284, 109);

    // Bottom controls bar
    this.controlsBar.clear();
    this.controlsBar.rect(0, height - 40, width, 40).fill({ color: DISPLAY.palette.nightNavy, alpha: 0.76 });
    this.controlsBar.rect(0, height - 40, width, 2).fill({ color: DISPLAY.palette.blue, alpha: 0.45 });
    this.controlsText.position.set(24, height - 27);

    // Debug panel below telemetry
    this.debugPanel.clear();
    this.debugPanel
      .roundRect(width - 252, 146, 234, 148, 8)
      .fill({ color: DISPLAY.palette.nightNavy, alpha: 0.85 })
      .stroke({ color: DISPLAY.palette.mutedText, width: 1.5, alpha: 0.6 });
    this.debugText.position.set(width - 238, 156);
  }

  private spawnSticker(label: string, accent: number, x: number, y: number, rotation: number): void {
    const container = new Container();
    container.position.set(x, y);

    const text = new Text({
      text: label,
      style: {
        fill: DISPLAY.palette.nightNavy,
        fontFamily: 'Impact, "Arial Black", sans-serif',
        fontSize: 32,
        letterSpacing: 2,
      },
    });
    text.anchor.set(0.5);

    const padX = 24;
    const padY = 12;
    const bg = new Graphics()
      .roundRect(-(text.width / 2 + padX), -(text.height / 2 + padY), text.width + padX * 2, text.height + padY * 2, 10)
      .fill(accent)
      .stroke({ color: DISPLAY.palette.white, width: 4 });

    container.addChild(bg, text);
    this.popupsContainer.addChild(container);
    this.popups.push({
      container,
      age: 0,
      lifetime: 1.15,
      targetRotation: rotation,
    });
  }
}

function easeOutBack(t: number): number {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}
