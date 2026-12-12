export function normalizeInputTimestamp(rawTimeStamp: number, fallbackNowMs: number): number {
  if (!Number.isFinite(rawTimeStamp) || rawTimeStamp <= 0) {
    return fallbackNowMs;
  }
  const diff = fallbackNowMs - rawTimeStamp;
  if (diff < -10 || diff > 5000) {
    return fallbackNowMs;
  }
  return rawTimeStamp;
}

export type IsolationMode = 'normal' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H';

export const ISOLATION_MODES: readonly IsolationMode[] = [
  'normal',
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
];

export const ISOLATION_DESCRIPTIONS: Record<IsolationMode, string> = {
  normal: 'Normal Game',
  A: 'Empty rAF Loop',
  B: 'Canvas Clear Only',
  C: 'Background Only',
  D: 'Arena (No Particles)',
  E: 'Full Arena (No Fighters)',
  F: 'Gameplay (AI Disabled)',
  G: 'Full Gameplay (2 Fighters)',
  H: 'Full Gameplay + F3 Overlay',
};

export interface FrameTimeStats {
  readonly sampleCount: number;
  readonly renderFps: number;
  readonly rafCallbackHz: number;
  readonly avgFrameMs: number;
  readonly medianFrameMs: number;
  readonly p95FrameMs: number;
  readonly p99FrameMs: number;
  readonly maxFrameMs: number;
  readonly varianceMs2: number;
  readonly stdDevMs: number;
}

export interface StageTimingBreakdown {
  readonly inputPollMs: number;
  readonly menuUpdateMs: number;
  readonly simStepMs: number;
  readonly cameraUpdateMs: number;
  readonly particleUpdateMs: number;
  readonly arenaDrawMs: number;
  readonly fighterDrawMs: number;
  readonly canvasRenderMs: number;
  readonly hudDrawMs: number;
  readonly menuDrawMs: number;
  readonly perfOverlayMs: number;
  readonly totalCallbackMs: number;
  readonly outsideCallbackGapMs: number;
}

export interface RecordFrameParams {
  readonly frameDeltaMs: number;
  readonly simTicks: number;
  readonly workMs: number;
  readonly renderMs: number;
  readonly alpha: number;
  readonly wasClamped: boolean;
  readonly droppedAccumulator: boolean;
  readonly renderDoneMs: number;
  // Detailed Phase 2.1.1 fields (optional for backward compatibility in focused unit tests)
  readonly droppedSimMs?: number;
  readonly skippedSimTicks?: number;
  readonly pendingBacklogMs?: number;
  readonly vsyncSnapped?: boolean;
  readonly outsideCallbackGapMs?: number;
  readonly totalCallbackMs?: number;
  readonly inputPollMs?: number;
  readonly menuUpdateMs?: number;
  readonly simStepMs?: number;
  readonly cameraUpdateMs?: number;
  readonly particleUpdateMs?: number;
  readonly arenaDrawMs?: number;
  readonly fighterDrawMs?: number;
  readonly hudDrawMs?: number;
  readonly menuDrawMs?: number;
  readonly perfOverlayMs?: number;
  readonly isGameplayActive?: boolean;
}

export interface PerfSnapshot {
  readonly enabled: boolean;
  readonly isolationMode: IsolationMode;
  readonly activeLoopCount: number;
  readonly documentVisible: boolean;
  readonly windowFocused: boolean;
  readonly visibilityChanges: number;
  readonly resetCount: number;
  readonly frameStats: FrameTimeStats;
  readonly stages: StageTimingBreakdown;
  readonly simTicksPerSecond: number;
  readonly simTicksLastFrame: number;
  readonly minSimTicksPerFrame: number;
  readonly maxSimTicksPerFrame: number;
  readonly zeroTickFramePct: number;
  readonly multiTickFramePct: number;
  // Windowed metrics over active sample ring (up to 600 frames)
  readonly longCallbackFrames: number;
  readonly longGapsOver50Ms: number;
  readonly clampedFrames: number;
  readonly catchUpFrames: number;
  readonly droppedAccumulatorEvents: number;
  readonly droppedSimMs: number;
  readonly skippedSimTicks: number;
  readonly pendingBacklogMs: number;
  readonly vsyncSnappedFrames: number;
  // Totals since last explicit reset
  readonly totalFramesSinceReset: number;
  readonly totalClampedSinceReset: number;
  readonly totalDroppedSimMsSinceReset: number;
  readonly totalSkippedTicksSinceReset: number;
  readonly avgWorkMs: number;
  readonly avgRenderMs: number;
  readonly lastAlpha: number;
  readonly lastInputToPollMs: number | null;
  readonly lastInputToTickMs: number | null;
  readonly lastInputToRenderMs: number | null;
  readonly p95InputToRenderMs: number | null;
}

export const RAF_RING_CAPACITY = 600;
const LONG_CALLBACK_THRESHOLD_MS = 33.4;

/**
 * Allocation-free 600-sample ring-buffered rAF cadence, 10-stage subsystem profiler,
 * backlog/clamp/drop separator, and input-to-render latency monitor.
 * Hidden by default during normal gameplay; toggleable via F3 or Backquote (`),
 * resettable via Shift+F3.
 */
export class PerformanceMonitor {
  enabled: boolean;
  isolationMode: IsolationMode = 'normal';
  activeLoopCount = 1;
  documentVisible = true;
  windowFocused = true;
  visibilityChanges = 0;

  private frameDeltas = new Float64Array(RAF_RING_CAPACITY);
  private outsideGaps = new Float64Array(RAF_RING_CAPACITY);
  private callbackTotals = new Float64Array(RAF_RING_CAPACITY);
  private simTickCounts = new Uint8Array(RAF_RING_CAPACITY);
  private workTimes = new Float64Array(RAF_RING_CAPACITY);
  private renderTimes = new Float64Array(RAF_RING_CAPACITY);

  // 10 per-stage timing rings
  private inputPollRing = new Float64Array(RAF_RING_CAPACITY);
  private menuUpdateRing = new Float64Array(RAF_RING_CAPACITY);
  private simStepRing = new Float64Array(RAF_RING_CAPACITY);
  private cameraUpdateRing = new Float64Array(RAF_RING_CAPACITY);
  private particleUpdateRing = new Float64Array(RAF_RING_CAPACITY);
  private arenaDrawRing = new Float64Array(RAF_RING_CAPACITY);
  private fighterDrawRing = new Float64Array(RAF_RING_CAPACITY);
  private hudDrawRing = new Float64Array(RAF_RING_CAPACITY);
  private menuDrawRing = new Float64Array(RAF_RING_CAPACITY);
  private perfOverlayRing = new Float64Array(RAF_RING_CAPACITY);

  // Windowed flag/quantity rings (matching exact N <= 600 window)
  private clampedFlagRing = new Uint8Array(RAF_RING_CAPACITY);
  private droppedAccFlagRing = new Uint8Array(RAF_RING_CAPACITY);
  private vsyncSnapFlagRing = new Uint8Array(RAF_RING_CAPACITY);
  private droppedSimMsRing = new Float64Array(RAF_RING_CAPACITY);
  private skippedTicksRing = new Uint16Array(RAF_RING_CAPACITY);

  private inputLatencies = new Float64Array(RAF_RING_CAPACITY);
  private sortedScratch = new Float64Array(RAF_RING_CAPACITY);

  private writeIdx = 0;
  private sampleCount = 0;
  private inputIdx = 0;
  private inputCount = 0;

  private resetCount = 0;
  private totalFramesSinceReset = 0;
  private totalClampedSinceReset = 0;
  private totalDroppedSimMsSinceReset = 0;
  private totalSkippedTicksSinceReset = 0;

  private lastSimTicks = 0;
  private lastAlpha = 0;
  private lastPendingBacklogMs = 0;

  private pendingInputTimestampMs: number | null = null;
  private lastInputToPollMs: number | null = null;
  private lastInputToTickMs: number | null = null;
  private lastInputToRenderMs: number | null = null;

  constructor(initiallyEnabled = false) {
    this.enabled = initiallyEnabled;
  }

  toggle(): boolean {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  reset(): void {
    this.writeIdx = 0;
    this.sampleCount = 0;
    this.inputIdx = 0;
    this.inputCount = 0;
    this.totalFramesSinceReset = 0;
    this.totalClampedSinceReset = 0;
    this.totalDroppedSimMsSinceReset = 0;
    this.totalSkippedTicksSinceReset = 0;
    this.lastSimTicks = 0;
    this.lastAlpha = 0;
    this.lastPendingBacklogMs = 0;
    this.pendingInputTimestampMs = null;
    this.lastInputToPollMs = null;
    this.lastInputToTickMs = null;
    this.lastInputToRenderMs = null;
    this.resetCount += 1;
  }

  recordVisibilityChange(visible: boolean, focused: boolean): void {
    this.documentVisible = visible;
    this.windowFocused = focused;
    this.visibilityChanges += 1;
  }

  recordInputEvent(timestampMs: number): void {
    if (!Number.isFinite(timestampMs) || timestampMs <= 0) return;
    if (this.pendingInputTimestampMs === null) {
      this.pendingInputTimestampMs = timestampMs;
    }
  }

  markInputPolled(nowMs: number): void {
    if (this.pendingInputTimestampMs === null) return;
    this.lastInputToPollMs = Math.max(0, nowMs - this.pendingInputTimestampMs);
  }

  markInputConsumedInTick(nowMs: number): void {
    if (this.pendingInputTimestampMs === null) return;
    this.lastInputToTickMs = Math.max(0, nowMs - this.pendingInputTimestampMs);
  }

  clearPendingInputIfPaused(isGameplayActive: boolean): void {
    if (!isGameplayActive) {
      this.pendingInputTimestampMs = null;
    }
  }

  recordFrame(params: RecordFrameParams): void {
    const idx = this.writeIdx;
    const frameDeltaMs = Math.max(0, params.frameDeltaMs);
    const totalCallbackMs = Math.max(0, params.totalCallbackMs ?? params.workMs + params.renderMs);
    const outsideGapMs = Math.max(
      0,
      params.outsideCallbackGapMs ?? Math.max(0, frameDeltaMs - totalCallbackMs)
    );

    this.frameDeltas[idx] = frameDeltaMs;
    this.outsideGaps[idx] = outsideGapMs;
    this.callbackTotals[idx] = totalCallbackMs;
    this.simTickCounts[idx] = Math.min(255, Math.max(0, params.simTicks));
    this.workTimes[idx] = Math.max(0, params.workMs);
    this.renderTimes[idx] = Math.max(0, params.renderMs);

    this.inputPollRing[idx] = Math.max(0, params.inputPollMs ?? 0);
    this.menuUpdateRing[idx] = Math.max(0, params.menuUpdateMs ?? 0);
    this.simStepRing[idx] = Math.max(0, params.simStepMs ?? 0);
    this.cameraUpdateRing[idx] = Math.max(0, params.cameraUpdateMs ?? 0);
    this.particleUpdateRing[idx] = Math.max(0, params.particleUpdateMs ?? 0);
    this.arenaDrawRing[idx] = Math.max(0, params.arenaDrawMs ?? params.renderMs);
    this.fighterDrawRing[idx] = Math.max(0, params.fighterDrawMs ?? 0);
    this.hudDrawRing[idx] = Math.max(0, params.hudDrawMs ?? 0);
    this.menuDrawRing[idx] = Math.max(0, params.menuDrawMs ?? 0);
    this.perfOverlayRing[idx] = Math.max(0, params.perfOverlayMs ?? 0);

    const droppedMs = Math.max(0, params.droppedSimMs ?? 0);
    const skippedTicks = Math.max(0, Math.min(65535, Math.round(params.skippedSimTicks ?? 0)));

    this.clampedFlagRing[idx] = params.wasClamped ? 1 : 0;
    this.droppedAccFlagRing[idx] = params.droppedAccumulator ? 1 : 0;
    this.vsyncSnapFlagRing[idx] = params.vsyncSnapped ? 1 : 0;
    this.droppedSimMsRing[idx] = droppedMs;
    this.skippedTicksRing[idx] = skippedTicks;

    this.writeIdx = (idx + 1) % RAF_RING_CAPACITY;
    if (this.sampleCount < RAF_RING_CAPACITY) {
      this.sampleCount += 1;
    }

    this.totalFramesSinceReset += 1;
    if (params.wasClamped) this.totalClampedSinceReset += 1;
    this.totalDroppedSimMsSinceReset += droppedMs;
    this.totalSkippedTicksSinceReset += skippedTicks;

    this.lastSimTicks = params.simTicks;
    this.lastAlpha = params.alpha;
    this.lastPendingBacklogMs = Math.max(0, params.pendingBacklogMs ?? 0);

    if (this.pendingInputTimestampMs !== null) {
      const active = params.isGameplayActive !== false;
      if (active && params.simTicks > 0) {
        const e2e = Math.max(0, params.renderDoneMs - this.pendingInputTimestampMs);
        this.lastInputToRenderMs = e2e;
        this.inputLatencies[this.inputIdx] = e2e;
        this.inputIdx = (this.inputIdx + 1) % RAF_RING_CAPACITY;
        if (this.inputCount < RAF_RING_CAPACITY) {
          this.inputCount += 1;
        }
        this.pendingInputTimestampMs = null;
      } else if (!active) {
        this.pendingInputTimestampMs = null;
      }
    }
  }

  snapshot(): PerfSnapshot {
    const n = this.sampleCount;
    if (n === 0) {
      return {
        enabled: this.enabled,
        isolationMode: this.isolationMode,
        activeLoopCount: this.activeLoopCount,
        documentVisible: this.documentVisible,
        windowFocused: this.windowFocused,
        visibilityChanges: this.visibilityChanges,
        resetCount: this.resetCount,
        frameStats: {
          sampleCount: 0,
          renderFps: 0,
          rafCallbackHz: 0,
          avgFrameMs: 0,
          medianFrameMs: 0,
          p95FrameMs: 0,
          p99FrameMs: 0,
          maxFrameMs: 0,
          varianceMs2: 0,
          stdDevMs: 0,
        },
        stages: {
          inputPollMs: 0,
          menuUpdateMs: 0,
          simStepMs: 0,
          cameraUpdateMs: 0,
          particleUpdateMs: 0,
          arenaDrawMs: 0,
          fighterDrawMs: 0,
          canvasRenderMs: 0,
          hudDrawMs: 0,
          menuDrawMs: 0,
          perfOverlayMs: 0,
          totalCallbackMs: 0,
          outsideCallbackGapMs: 0,
        },
        simTicksPerSecond: 0,
        simTicksLastFrame: 0,
        minSimTicksPerFrame: 0,
        maxSimTicksPerFrame: 0,
        zeroTickFramePct: 0,
        multiTickFramePct: 0,
        longCallbackFrames: 0,
        longGapsOver50Ms: 0,
        clampedFrames: 0,
        catchUpFrames: 0,
        droppedAccumulatorEvents: 0,
        droppedSimMs: 0,
        skippedSimTicks: 0,
        pendingBacklogMs: 0,
        vsyncSnappedFrames: 0,
        totalFramesSinceReset: this.totalFramesSinceReset,
        totalClampedSinceReset: this.totalClampedSinceReset,
        totalDroppedSimMsSinceReset: this.totalDroppedSimMsSinceReset,
        totalSkippedTicksSinceReset: this.totalSkippedTicksSinceReset,
        avgWorkMs: 0,
        avgRenderMs: 0,
        lastAlpha: 0,
        lastInputToPollMs: this.lastInputToPollMs,
        lastInputToTickMs: this.lastInputToTickMs,
        lastInputToRenderMs: this.lastInputToRenderMs,
        p95InputToRenderMs: null,
      };
    }

    let sumDt = 0;
    let maxDt = 0;
    let sumWork = 0;
    let sumRender = 0;
    let sumOutsideGap = 0;
    let sumCallback = 0;
    let sumInPoll = 0;
    let sumMenuUpd = 0;
    let sumSimStep = 0;
    let sumCamUpd = 0;
    let sumPartUpd = 0;
    let sumArenaDraw = 0;
    let sumFighterDraw = 0;
    let sumHudDraw = 0;
    let sumMenuDraw = 0;
    let sumPerfDraw = 0;

    let totalTicks = 0;
    let minTicks = 255;
    let maxTicks = 0;
    let zeroTicks = 0;
    let multiTicks = 0;

    let longCallbacks = 0;
    let longGaps50 = 0;
    let clampedInWin = 0;
    let droppedAccInWin = 0;
    let vsyncSnappedInWin = 0;
    let droppedSimMsInWin = 0;
    let skippedTicksInWin = 0;

    for (let i = 0; i < n; i++) {
      const dt = this.frameDeltas[i];
      this.sortedScratch[i] = dt;
      sumDt += dt;
      if (dt > maxDt) maxDt = dt;
      if (dt > LONG_CALLBACK_THRESHOLD_MS) longCallbacks += 1;

      const gap = this.outsideGaps[i];
      sumOutsideGap += gap;
      if (gap > 50) longGaps50 += 1;

      sumCallback += this.callbackTotals[i];
      sumWork += this.workTimes[i];
      sumRender += this.renderTimes[i];

      sumInPoll += this.inputPollRing[i];
      sumMenuUpd += this.menuUpdateRing[i];
      sumSimStep += this.simStepRing[i];
      sumCamUpd += this.cameraUpdateRing[i];
      sumPartUpd += this.particleUpdateRing[i];
      sumArenaDraw += this.arenaDrawRing[i];
      sumFighterDraw += this.fighterDrawRing[i];
      sumHudDraw += this.hudDrawRing[i];
      sumMenuDraw += this.menuDrawRing[i];
      sumPerfDraw += this.perfOverlayRing[i];

      const ticks = this.simTickCounts[i];
      totalTicks += ticks;
      if (ticks < minTicks) minTicks = ticks;
      if (ticks > maxTicks) maxTicks = ticks;
      if (ticks === 0) zeroTicks += 1;
      else if (ticks > 1) multiTicks += 1;

      clampedInWin += this.clampedFlagRing[i];
      droppedAccInWin += this.droppedAccFlagRing[i];
      vsyncSnappedInWin += this.vsyncSnapFlagRing[i];
      droppedSimMsInWin += this.droppedSimMsRing[i];
      skippedTicksInWin += this.skippedTicksRing[i];
    }

    const avgDt = sumDt / n;
    let sumSqDiff = 0;
    for (let i = 0; i < n; i++) {
      const diff = this.frameDeltas[i] - avgDt;
      sumSqDiff += diff * diff;
    }
    const variance = sumSqDiff / n;
    const stdDev = Math.sqrt(variance);

    const slice = this.sortedScratch.subarray(0, n);
    slice.sort();

    const q = (p: number): number => {
      if (n === 1) return slice[0];
      const rank = p * (n - 1);
      const lo = Math.floor(rank);
      const hi = Math.min(n - 1, lo + 1);
      const frac = rank - lo;
      return slice[lo] * (1 - frac) + slice[hi] * frac;
    };

    const totalSeconds = sumDt / 1000;
    const renderFps = avgDt > 0 ? 1000 / avgDt : 0;
    const simTicksPerSecond = totalSeconds > 0 ? totalTicks / totalSeconds : 0;

    let p95Input: number | null = null;
    if (this.inputCount > 0) {
      const inSlice = this.sortedScratch.subarray(0, this.inputCount);
      for (let i = 0; i < this.inputCount; i++) {
        inSlice[i] = this.inputLatencies[i];
      }
      inSlice.sort();
      const idx95 = Math.min(this.inputCount - 1, Math.floor(0.95 * (this.inputCount - 1)));
      p95Input = inSlice[idx95];
    }

    const avgArenaDraw = sumArenaDraw / n;
    const avgFighterDraw = sumFighterDraw / n;

    return {
      enabled: this.enabled,
      isolationMode: this.isolationMode,
      activeLoopCount: this.activeLoopCount,
      documentVisible: this.documentVisible,
      windowFocused: this.windowFocused,
      visibilityChanges: this.visibilityChanges,
      resetCount: this.resetCount,
      frameStats: {
        sampleCount: n,
        renderFps,
        rafCallbackHz: renderFps,
        avgFrameMs: avgDt,
        medianFrameMs: q(0.5),
        p95FrameMs: q(0.95),
        p99FrameMs: q(0.99),
        maxFrameMs: maxDt,
        varianceMs2: variance,
        stdDevMs: stdDev,
      },
      stages: {
        inputPollMs: sumInPoll / n,
        menuUpdateMs: sumMenuUpd / n,
        simStepMs: sumSimStep / n,
        cameraUpdateMs: sumCamUpd / n,
        particleUpdateMs: sumPartUpd / n,
        arenaDrawMs: avgArenaDraw,
        fighterDrawMs: avgFighterDraw,
        canvasRenderMs: avgArenaDraw + avgFighterDraw,
        hudDrawMs: sumHudDraw / n,
        menuDrawMs: sumMenuDraw / n,
        perfOverlayMs: sumPerfDraw / n,
        totalCallbackMs: sumCallback / n,
        outsideCallbackGapMs: sumOutsideGap / n,
      },
      simTicksPerSecond,
      simTicksLastFrame: this.lastSimTicks,
      minSimTicksPerFrame: minTicks,
      maxSimTicksPerFrame: maxTicks,
      zeroTickFramePct: (zeroTicks / n) * 100,
      multiTickFramePct: (multiTicks / n) * 100,
      longCallbackFrames: longCallbacks,
      longGapsOver50Ms: longGaps50,
      clampedFrames: clampedInWin,
      catchUpFrames: multiTicks,
      droppedAccumulatorEvents: droppedAccInWin,
      droppedSimMs: droppedSimMsInWin,
      skippedSimTicks: skippedTicksInWin,
      pendingBacklogMs: this.lastPendingBacklogMs,
      vsyncSnappedFrames: vsyncSnappedInWin,
      totalFramesSinceReset: this.totalFramesSinceReset,
      totalClampedSinceReset: this.totalClampedSinceReset,
      totalDroppedSimMsSinceReset: this.totalDroppedSimMsSinceReset,
      totalSkippedTicksSinceReset: this.totalSkippedTicksSinceReset,
      avgWorkMs: sumWork / n,
      avgRenderMs: sumRender / n,
      lastAlpha: this.lastAlpha,
      lastInputToPollMs: this.lastInputToPollMs,
      lastInputToTickMs: this.lastInputToTickMs,
      lastInputToRenderMs: this.lastInputToRenderMs,
      p95InputToRenderMs: p95Input,
    };
  }
}

let cachedOverlayLines: string[] = [];
let cachedOverlayFrameCounter = 0;
let cachedOverlayResetCount = -1;
let cachedOverlayMode: IsolationMode = 'normal';

function formatOverlayLines(snap: PerfSnapshot): string[] {
  const fs = snap.frameStats;
  const st = snap.stages;
  const inPoll =
    snap.lastInputToPollMs !== null ? `${snap.lastInputToPollMs.toFixed(1)}ms` : '--';
  const inTick =
    snap.lastInputToTickMs !== null ? `${snap.lastInputToTickMs.toFixed(1)}ms` : '--';
  const inRen =
    snap.lastInputToRenderMs !== null ? `${snap.lastInputToRenderMs.toFixed(1)}ms` : '--';
  const inP95 =
    snap.p95InputToRenderMs !== null ? `${snap.p95InputToRenderMs.toFixed(1)}ms` : '--';

  const modeTag =
    snap.isolationMode === 'normal'
      ? 'NORMAL'
      : `ISO ${snap.isolationMode}: ${ISOLATION_DESCRIPTIONS[snap.isolationMode]}`;

  return [
    `Mode/Loop  : ${modeTag}  (loops=${snap.activeLoopCount}, vis=${snap.documentVisible ? 1 : 0}/foc=${snap.windowFocused ? 1 : 0})`,
    `rAF Cadence: ${fs.renderFps.toFixed(1)} fps | ${fs.rafCallbackHz.toFixed(1)} Hz  (N=${fs.sampleCount}/${RAF_RING_CAPACITY})`,
    `Frame ms   : avg ${fs.avgFrameMs.toFixed(2)} | med ${fs.medianFrameMs.toFixed(2)} | p95 ${fs.p95FrameMs.toFixed(2)}`,
    `Tail / Jit : p99 ${fs.p99FrameMs.toFixed(2)} | max ${fs.maxFrameMs.toFixed(2)} | std ${fs.stdDevMs.toFixed(2)}`,
    `Callback   : js ${st.totalCallbackMs.toFixed(2)}ms | external gap ${st.outsideCallbackGapMs.toFixed(2)}ms`,
    `Stages(1/2): in ${st.inputPollMs.toFixed(2)} | sim ${st.simStepMs.toFixed(2)} | cam ${st.cameraUpdateMs.toFixed(2)} | part ${st.particleUpdateMs.toFixed(2)}`,
    `Stages(2/2): arena ${st.arenaDrawMs.toFixed(2)} | ftr ${st.fighterDrawMs.toFixed(2)} | hud ${st.hudDrawMs.toFixed(2)} | ovl ${st.perfOverlayMs.toFixed(2)}`,
    `Sim Rate   : ${snap.simTicksPerSecond.toFixed(1)} Hz | ticks [${snap.minSimTicksPerFrame}..${snap.maxSimTicksPerFrame}] 2+:${snap.multiTickFramePct.toFixed(0)}% | a=${snap.lastAlpha.toFixed(2)}`,
    `Backlog(W) : long>${LONG_CALLBACK_THRESHOLD_MS.toFixed(0)}ms:${snap.longCallbackFrames} gap>50:${snap.longGapsOver50Ms} clamp:${snap.clampedFrames} snap:${snap.vsyncSnappedFrames}`,
    `Dropped(W) : simMs ${snap.droppedSimMs.toFixed(1)}ms | skipTicks ${snap.skippedSimTicks} | backlog ${snap.pendingBacklogMs.toFixed(1)}ms`,
    `Input Lag  : poll ${inPoll} | tick ${inTick} | e2e ${inRen} (p95 ${inP95})`,
  ];
}

/**
 * Dev-only diagnostic overlay drawn only when explicitly toggled via F3 / Backquote (`).
 * Hidden during normal gameplay. Refreshes text formatting at ~10 Hz to keep draw overhead negligible.
 */
export function drawPerfOverlay(
  ctx: CanvasRenderingContext2D,
  monitor: PerformanceMonitor,
  forceRefresh = false
): PerfSnapshot {
  cachedOverlayFrameCounter += 1;
  const snap = monitor.snapshot();
  if (!snap.enabled) return snap;

  if (
    forceRefresh ||
    cachedOverlayLines.length === 0 ||
    cachedOverlayFrameCounter % 6 === 0 ||
    cachedOverlayResetCount !== snap.resetCount ||
    cachedOverlayMode !== snap.isolationMode
  ) {
    cachedOverlayLines = formatOverlayLines(snap);
    cachedOverlayResetCount = snap.resetCount;
    cachedOverlayMode = snap.isolationMode;
  }

  const x = 14;
  const y = 108;
  const w = 448;
  const h = 216;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 22, 0.9)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(245, 203, 92, 0.58)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.font = '700 11px "JetBrains Mono", "Consolas", monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#f5cb5c';
  ctx.fillText('PERF DIAGNOSTICS  [F3/` HIDE · SHIFT+F3 RESET · F4 ISO]', x + 10, y + 8);

  ctx.font = '500 11px "JetBrains Mono", "Consolas", monospace';
  ctx.fillStyle = '#dce6f8';

  for (let i = 0; i < cachedOverlayLines.length; i++) {
    ctx.fillText(cachedOverlayLines[i], x + 10, y + 27 + i * 16.5);
  }
  ctx.restore();
  return snap;
}
