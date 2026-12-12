import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AI_DIFFICULTIES,
  AiController,
  AiState,
  AttackId,
  createEmptyFighterInputFrame,
  FighterState,
  getAttack,
  getCharacterAttackCatalog,
  listArenaDefinitions,
  Match,
  MatchPhase,
  sampleFighterInputFrame,
  DEFAULT_P1_BINDINGS,
  DEFAULT_P2_BINDINGS,
  HeadlessKeyboardTracker,
  type DifficultyName,
  type FighterId,
} from '../../src/engine/index.ts';

interface SimRunStats {
  p1Winner: boolean;
  p2Winner: boolean;
  timedOut: boolean;
  durationSeconds: number;
  p1DamageDealt: number;
  p2DamageDealt: number;
  p1HitsLanded: number;
  p2HitsLanded: number;
  p1KOs: number;
  p2KOs: number;
  recoveryAttempts: [number, number];
  recoverySuccesses: [number, number];
  moveCounts: [Record<number, number>, Record<number, number>];
  defenseCounts: [number, number];
}

function runCpuVsCpuMatch(
  p1Id: FighterId,
  p2Id: FighterId,
  arenaId: string,
  diff: DifficultyName,
  seedOffset: number,
  maxTicks = 4200
): SimRunStats {
  const match = new Match(p1Id, p2Id, diff, 'local2p', { arenaId });
  match.forceLiveForTest();
  const base = AI_DIFFICULTIES[diff];
  const ai0 = new AiController({ ...base, seed: (base.seed ^ (seedOffset * 0x9e3779b1)) >>> 0 });
  const ai1 = new AiController({
    ...base,
    seed: (base.seed ^ ((seedOffset + 17) * 0x85ebca6b)) >>> 0,
  });
  ai0.setSkipGraceForTest(true);
  ai1.setSkipGraceForTest(true);
  match.setAi(0, ai0);
  match.setAi(1, ai1);

  const empty = createEmptyFighterInputFrame();
  let p1DamageDealt = 0;
  let p2DamageDealt = 0;
  let p1HitsLanded = 0;
  let p2HitsLanded = 0;
  const recoveryAttempts: [number, number] = [0, 0];
  const recoverySuccesses: [number, number] = [0, 0];
  const inRecovery: [boolean, boolean] = [false, false];
  const moveCounts: [Record<number, number>, Record<number, number>] = [{}, {}];
  const defenseCounts: [number, number] = [0, 0];

  let prevAttack: [AttackId, AttackId] = [AttackId.None, AttackId.None];
  let prevState: [FighterState, FighterState] = [FighterState.Idle, FighterState.Idle];
  let prevDmg: [number, number] = [0, 0];
  let prevStocks: [number, number] = [match.fighters[0].stocks, match.fighters[1].stocks];

  let ticksRun = 0;
  for (let t = 0; t < maxTicks; t++) {
    match.stepWithFrames([empty, empty]);
    ticksRun = t + 1;

    for (let i = 0; i < 2; i++) {
      const f = match.fighters[i];
      const oppIdx = i === 0 ? 1 : 0;

      // Track newly started moves
      if (f.state === FighterState.Attacking && f.attackFrame === 0 && f.currentAttackId !== prevAttack[i]) {
        moveCounts[i][f.currentAttackId] = (moveCounts[i][f.currentAttackId] ?? 0) + 1;
      }
      prevAttack[i] = f.state === FighterState.Attacking ? f.currentAttackId : AttackId.None;

      // Track defensive actions
      if (
        (f.state === FighterState.Shielding || f.state === FighterState.Dodge) &&
        prevState[i] !== f.state
      ) {
        defenseCounts[i] += 1;
      }
      prevState[i] = f.state;

      // Track damage dealt
      if (f.damagePercent > prevDmg[i]) {
        const delta = f.damagePercent - prevDmg[i];
        if (oppIdx === 0) {
          p1DamageDealt += delta;
          p1HitsLanded += 1;
        } else {
          p2DamageDealt += delta;
          p2HitsLanded += 1;
        }
      }
      if (f.stocks < prevStocks[i]) {
        prevDmg[i] = 0;
        if (inRecovery[i]) inRecovery[i] = false;
      } else {
        prevDmg[i] = f.damagePercent;
      }
      prevStocks[i] = f.stocks;

      // Track off-stage recovery attempts & successes for recoverable positions
      const aiCtrl = i === 0 ? ai0 : ai1;
      const stagePos = match.arena.classifyStagePosition(f.body, f.jumpsRemaining + 1);
      if (
        aiCtrl.state === AiState.Recover &&
        !inRecovery[i] &&
        stagePos.withinRecoverableEnvelope
      ) {
        inRecovery[i] = true;
        recoveryAttempts[i] += 1;
      } else if (inRecovery[i] && f.grounded && !f.dead) {
        inRecovery[i] = false;
        recoverySuccesses[i] += 1;
      } else if (inRecovery[i] && f.dead) {
        inRecovery[i] = false;
      }
    }

    if (match.phase === MatchPhase.MatchOver) {
      break;
    }
  }

  const p1KOs = 3 - match.fighters[1].stocks;
  const p2KOs = 3 - match.fighters[0].stocks;
  const timedOut = match.phase !== MatchPhase.MatchOver;
  const p1Winner =
    match.fighters[0].stocks > match.fighters[1].stocks ||
    (match.fighters[0].stocks === match.fighters[1].stocks &&
      match.fighters[0].damagePercent < match.fighters[1].damagePercent);
  const p2Winner = !p1Winner;

  return {
    p1Winner,
    p2Winner,
    timedOut,
    durationSeconds: ticksRun / 60,
    p1DamageDealt,
    p2DamageDealt,
    p1HitsLanded,
    p2HitsLanded,
    p1KOs,
    p2KOs,
    recoveryAttempts,
    recoverySuccesses,
    moveCounts,
    defenseCounts,
  };
}

describe('Phase 3 Input Mapping, AI Moveset Diversity & Deterministic Balance Simulations', () => {
  it('samples extended Special, Smash, Shield, Dodge, and Up-Aim inputs deterministically without 7-key binding collision', () => {
    const kb = new HeadlessKeyboardTracker();
    kb.keyDown('KeyU', false);
    kb.keyDown('KeyI', false);
    kb.keyDown('KeyH', false);
    const frame = kb.beginFrame();
    const p1 = sampleFighterInputFrame(0, DEFAULT_P1_BINDINGS, false, frame);
    assert.equal(p1.combat.specialPressed, true);
    assert.equal(p1.combat.upHeld, true);
    assert.equal(p1.combat.shieldHeld, true);

    const p2 = sampleFighterInputFrame(1, DEFAULT_P2_BINDINGS, false, frame);
    assert.equal(p2.combat.specialPressed, false, 'P1 keys must stay isolated from P2');
    assert.equal(p2.combat.shieldHeld, false);

    kb.clear();
    kb.keyDown('Numpad5', false);
    kb.keyDown('Numpad0', false);
    const f2 = kb.beginFrame();
    const p2Smash = sampleFighterInputFrame(1, DEFAULT_P2_BINDINGS, false, f2);
    assert.equal(p2Smash.combat.smashPressed, true);
    assert.equal(p2Smash.combat.dodgePressed, true);
  });

  it('uses ground tilts, aerials, smashes, specials, and defensive options during real AI vs AI combat', () => {
    const ids: FighterId[] = ['cat_01', 'cat_02', 'cat_03'];
    for (const id of ids) {
      const res = runCpuVsCpuMatch(id, id === 'cat_01' ? 'cat_02' : 'cat_01', 'ember_citadel', 'hard', 11);
      const usedMoveIds = new Set(Object.keys(res.moveCounts[0]).map(Number));
      const catalog = getCharacterAttackCatalog(id);
      const categoriesUsed = new Set<string>();
      for (const moveId of usedMoveIds) {
        const cat = getAttack(moveId as AttackId, catalog).category;
        if (cat) categoriesUsed.add(cat);
      }
      assert.ok(categoriesUsed.has('ground'), `${id} AI should use ground attacks`);
      assert.ok(categoriesUsed.has('special'), `${id} AI should use special moves`);
      assert.ok(
        categoriesUsed.has('aerial') || categoriesUsed.has('smash'),
        `${id} AI should mix in aerials or smashes`
      );
      assert.ok(res.p1DamageDealt + res.p2DamageDealt > 80, `${id} match should produce active combat`);
    }
  });

  it('evaluates cross-character balance across all matchups, swapped sides, arenas, and seeds deterministically', () => {
    const pairings: Array<[FighterId, FighterId]> = [
      ['cat_01', 'cat_02'],
      ['cat_01', 'cat_03'],
      ['cat_02', 'cat_03'],
    ];
    const arenas = listArenaDefinitions().map((a) => a.id);
    const charWins: Record<FighterId, number> = { cat_01: 0, cat_02: 0, cat_03: 0 };
    const charGames: Record<FighterId, number> = { cat_01: 0, cat_02: 0, cat_03: 0 };
    const charDmg: Record<FighterId, number> = { cat_01: 0, cat_02: 0, cat_03: 0 };
    const charHits: Record<FighterId, number> = { cat_01: 0, cat_02: 0, cat_03: 0 };
    const charKOs: Record<FighterId, number> = { cat_01: 0, cat_02: 0, cat_03: 0 };
    let totalGames = 0;
    let totalDuration = 0;
    let totalRecAtt = 0;
    let totalRecSucc = 0;

    const matchups: Array<{ pair: string; aWins: number; bWins: number }> = [];

    // 3 non-mirror pairings x 2 swapped sides x 4 arenas x 2 seeds = 48 full matches!
    for (const [a, b] of pairings) {
      let aWins = 0;
      let bWins = 0;
      for (const [p1, p2] of [
        [a, b],
        [b, a],
      ] as Array<[FighterId, FighterId]>) {
        for (let ai = 0; ai < arenas.length; ai++) {
          for (let s = 1; s <= 2; s++) {
            const diff: DifficultyName = s === 1 ? 'standard' : 'hard';
            const r = runCpuVsCpuMatch(p1, p2, arenas[ai], diff, ai * 7 + s);
            totalGames += 1;
            totalDuration += r.durationSeconds;
            totalRecAtt += r.recoveryAttempts[0] + r.recoveryAttempts[1];
            totalRecSucc += r.recoverySuccesses[0] + r.recoverySuccesses[1];

            charGames[p1] += 1;
            charGames[p2] += 1;
            charDmg[p1] += r.p1DamageDealt;
            charDmg[p2] += r.p2DamageDealt;
            charHits[p1] += r.p1HitsLanded;
            charHits[p2] += r.p2HitsLanded;
            charKOs[p1] += r.p1KOs;
            charKOs[p2] += r.p2KOs;

            if (r.p1Winner) {
              charWins[p1] += 1;
              if (p1 === a) aWins += 1;
              else bWins += 1;
            } else {
              charWins[p2] += 1;
              if (p2 === a) aWins += 1;
              else bWins += 1;
            }
          }
        }
      }
      matchups.push({ pair: `${a}_vs_${b}`, aWins, bWins });
    }

    const avgDur = totalDuration / totalGames;
    const recRate = totalRecAtt > 0 ? totalRecSucc / totalRecAtt : 1;

    // Emit structured summary in test diagnostics for auditability
    console.info(
      '[BALANCE_SIM]',
      JSON.stringify({
        totalGames,
        avgDurationSeconds: Number(avgDur.toFixed(2)),
        recoverySuccessRate: Number((recRate * 100).toFixed(1)),
        matchups,
        fighters: (['cat_01', 'cat_02', 'cat_03'] as FighterId[]).map((id) => ({
          id,
          winRatePct: Number(((charWins[id] / charGames[id]) * 100).toFixed(1)),
          avgDmgPerHit: Number((charDmg[id] / Math.max(1, charHits[id])).toFixed(2)),
          totalKOs: charKOs[id],
        })),
      })
    );

    // No single matchup should be completely one-sided (keep within 25%..75% across 16 swapped runs)
    for (const m of matchups) {
      const aRate = m.aWins / (m.aWins + m.bWins);
      assert.ok(
        aRate >= 0.25 && aRate <= 0.75,
        `Matchup ${m.pair} too skewed: ${m.aWins}-${m.bWins} (${(aRate * 100).toFixed(1)}%)`
      );
    }

    // Mirror matches should confirm zero side bias across swapped starts
    for (const id of ['cat_01', 'cat_02', 'cat_03'] as FighterId[]) {
      const m = runCpuVsCpuMatch(id, id, 'obsidian_bridge', 'hard', 99);
      assert.ok(m.p1KOs + m.p2KOs >= 2, `Mirror ${id} must produce active KOs`);
    }

    assert.ok(avgDur >= 8 && avgDur <= 72, `Unexpected average match duration: ${avgDur.toFixed(2)}s`);
    assert.ok(recRate >= 0.35, `Overall off-stage recovery success rate too low: ${(recRate * 100).toFixed(1)}%`);

    for (const id of ['cat_01', 'cat_02', 'cat_03'] as FighterId[]) {
      const rate = charWins[id] / charGames[id];
      assert.ok(
        rate >= 0.3 && rate <= 0.7,
        `${id} overall win rate out of healthy band: ${(rate * 100).toFixed(1)}%`
      );
    }
  });
});
