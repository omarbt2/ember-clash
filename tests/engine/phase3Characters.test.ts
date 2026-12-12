import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AttackId,
  attackTotalFrames,
  createEmptyFighterInputFrame,
  DEFENSE_CONFIG,
  FighterState,
  getAttack,
  getCharacterAttackCatalog,
  Match,
  SfxId,
} from '../../src/engine/index.ts';

const ALL_17_MOVES: readonly AttackId[] = [
  AttackId.Jab,
  AttackId.ForwardTilt,
  AttackId.UpTilt,
  AttackId.DownTilt,
  AttackId.DashAttack,
  AttackId.NeutralAir,
  AttackId.ForwardAir,
  AttackId.BackAir,
  AttackId.UpAir,
  AttackId.DownAir,
  AttackId.ForwardSmash,
  AttackId.UpSmash,
  AttackId.DownSmash,
  AttackId.NeutralSpecial,
  AttackId.SideSpecial,
  AttackId.UpSpecial,
  AttackId.DownSpecial,
];

describe('Phase 3 Character 1 (CAT_01 — Siamese Blade) & Defensive Systems', () => {
  it('defines complete, valid 17-move data-driven catalog for cat_01', () => {
    const cat01 = getCharacterAttackCatalog('cat_01');
    for (const moveId of ALL_17_MOVES) {
      const atk = getAttack(moveId, cat01);
      assert.equal(atk.id, moveId);
      assert.ok(atk.name.length > 0);
      assert.ok(atk.startupFrames >= 1, `${atk.name} must have startup >= 1`);
      assert.ok(atk.activeFrames >= 1, `${atk.name} must have active >= 1`);
      assert.ok(atk.recoveryFrames >= 1, `${atk.name} must have recovery >= 1`);
      assert.ok(atk.damage > 0, `${atk.name} must deal > 0 damage`);
      assert.ok(atk.animation, `${atk.name} missing animation metadata`);
      assert.ok(atk.vfx, `${atk.name} missing vfx metadata`);
    }
  });

  it('executes cat_01 Jab -> ForwardTilt dual-blade combo cancel strictly on hit (never on whiff)', () => {
    // 1) Whiffing Jab cannot cancel early into ForwardTilt
    const whiffMatch = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    whiffMatch.forceLiveForTest();
    whiffMatch.fighters[0].body.x = 300;
    whiffMatch.fighters[1].body.x = 900;

    const jab = createEmptyFighterInputFrame();
    jab.combat.jabPressed = true;
    const ftilt = createEmptyFighterInputFrame();
    ftilt.combat.ftiltPressed = true;
    const empty = createEmptyFighterInputFrame();

    whiffMatch.stepWithFrames([jab, empty]); // frame 0
    for (let i = 0; i < 4; i++) whiffMatch.stepWithFrames([empty, empty]); // frame 4
    whiffMatch.stepWithFrames([ftilt, empty]); // attempt cancel at frame 5 on whiff
    assert.equal(
      whiffMatch.fighters[0].currentAttackId,
      AttackId.Jab,
      'Jab must NOT cancel into ForwardTilt when whiffed'
    );

    // 2) Landing Jab cancels cleanly into multi-hit ForwardTilt (Scissor Crescent)
    const hitMatch = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    hitMatch.forceLiveForTest();
    hitMatch.fighters[0].body.x = 500;
    hitMatch.fighters[1].body.x = 532;

    hitMatch.stepWithFrames([jab, empty]);
    // Step until Jab active hit connects + clear hit-stop
    for (let i = 0; i < 8; i++) {
      hitMatch.stepWithFrames([empty, empty]);
      if (
        hitMatch.fighters[0].attackHasHit &&
        hitMatch.hitStopFrames === 0 &&
        hitMatch.fighters[0].attackFrame >= 4
      ) {
        break;
      }
    }
    assert.equal(hitMatch.fighters[0].attackHasHit, true);

    hitMatch.stepWithFrames([ftilt, empty]);
    assert.equal(
      hitMatch.fighters[0].currentAttackId,
      AttackId.ForwardTilt,
      'On-hit Jab must cancel into ForwardTilt'
    );

    for (let i = 0; i < 24; i++) {
      hitMatch.stepWithFrames([empty, empty]);
    }
    // 4 (Jab) + 3 + 5 (Scissor Crescent) = 12 damage total
    assert.equal(hitMatch.fighters[1].damagePercent, 12);
  });

  it('triggers cat_01 UpSpecial aerial recovery boost, enters helpless state, and enforces cooldown', () => {
    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    const p1 = match.fighters[0];
    p1.grounded = false;
    p1.coyoteFrames = 0;
    p1.jumpsRemaining = 0;
    p1.body.x = 200;
    p1.body.y = 420;
    p1.velocity = { x: 0, y: 3 };

    const upB = createEmptyFighterInputFrame();
    upB.combat.specialPressed = true;
    upB.combat.upHeld = true;

    match.stepWithFrames([upB, empty]);
    assert.equal(p1.currentAttackId, AttackId.UpSpecial);
    assert.ok(p1.getAttackCooldown(AttackId.UpSpecial) > 0);

    let minY = p1.body.y;
    let enteredHelpless = false;
    for (let i = 0; i < 40; i++) {
      match.stepWithFrames([empty, empty]);
      minY = Math.min(minY, p1.body.y);
      if (p1.helpless) enteredHelpless = true;
    }

    assert.ok(minY < 340, `Expected strong upward ascent from UpSpecial, got minY=${minY}`);
    assert.equal(enteredHelpless, true, 'UpSpecial completion in air must set helpless=true');
  });

  it('supports Shield blocking, Shield Break, Spot Dodge, Roll, and Air Dodge with finite vulnerability', () => {
    const match = new Match('cat_01', 'cat_02', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    const sfx: SfxId[] = [];
    const shieldFrame = createEmptyFighterInputFrame();
    shieldFrame.combat.shieldHeld = true;
    const fSmash = createEmptyFighterInputFrame();
    fSmash.combat.smashPressed = true;

    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 538;

    // P2 holds shield while P1 hits with ForwardSmash
    match.stepWithFrames([fSmash, shieldFrame]);
    assert.equal(match.fighters[1].state, FighterState.Shielding);

    for (let i = 0; i < 24; i++) {
      match.stepWithFrames([empty, shieldFrame], undefined, {
        onSfx: (id) => sfx.push(id),
      });
    }

    assert.equal(match.fighters[1].damagePercent, 0, 'Shielded hit must deal 0% health damage');
    assert.ok(match.fighters[1].shieldHp < DEFENSE_CONFIG.maxShieldHp, 'Shield must lose HP on block');
    assert.ok(sfx.includes(SfxId.ShieldHit), 'Blocking hit must trigger ShieldHit SFX');

    // Drain shield to trigger ShieldBreak
    match.reset();
    match.forceLiveForTest();
    match.fighters[1].shieldHp = 2;
    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 532;
    const jab = createEmptyFighterInputFrame();
    jab.combat.jabPressed = true;
    match.stepWithFrames([empty, shieldFrame]); // P2 enters Shielding
    match.stepWithFrames([jab, shieldFrame]);
    for (let i = 0; i < 8; i++) {
      match.stepWithFrames([empty, shieldFrame], undefined, {
        onSfx: (id) => sfx.push(id),
      });
    }
    assert.equal(match.fighters[1].state, FighterState.ShieldBreak);
    assert.ok(sfx.includes(SfxId.ShieldBreak));

    // Spot dodge invulnerability -> finite recovery vulnerability
    match.reset();
    match.forceLiveForTest();
    const dodge = createEmptyFighterInputFrame();
    dodge.combat.dodgePressed = true;
    match.stepWithFrames([dodge, empty]);
    assert.equal(match.fighters[0].state, FighterState.Dodge);
    assert.equal(match.fighters[0].dodgeKind, 'spot');

    let sawInvuln = false;
    let sawEndlagVuln = false;
    for (let i = 0; i < DEFENSE_CONFIG.spotDodgeDurationFrames; i++) {
      if (match.fighters[0].isDodgeInvulnerable()) sawInvuln = true;
      if (!match.fighters[0].isDodgeInvulnerable() && match.fighters[0].isInVulnerableRecovery()) {
        sawEndlagVuln = true;
      }
      match.stepWithFrames([empty, empty]);
    }
    assert.equal(sawInvuln, true, 'Dodge must grant brief invulnerability');
    assert.equal(sawEndlagVuln, true, 'Dodge must end with vulnerable recovery frames');

    // Directional roll moves horizontally
    const roll = createEmptyFighterInputFrame();
    roll.combat.dodgePressed = true;
    roll.motion.moveRight = true;
    const preRollX = match.fighters[0].body.x;
    match.stepWithFrames([roll, empty]);
    assert.equal(match.fighters[0].dodgeKind, 'roll');
    for (let i = 0; i < DEFENSE_CONFIG.rollDurationFrames; i++) {
      match.stepWithFrames([empty, empty]);
    }
    assert.ok(match.fighters[0].body.x > preRollX + 40, 'Forward roll must reposition horizontally');

    // Air dodge once per airtime
    const p1 = match.fighters[0];
    p1.grounded = false;
    p1.coyoteFrames = 0;
    p1.body.y = 260;
    match.stepWithFrames([roll, empty]);
    assert.equal(p1.state, FighterState.Dodge);
    assert.equal(p1.dodgeKind, 'air');
    assert.equal(p1.airDodgeUsed, true);
    for (let i = 0; i < DEFENSE_CONFIG.airDodgeDurationFrames + 2; i++) {
      p1.body.y = 260;
      match.stepWithFrames([empty, empty]);
    }
    // Second air dodge in same airtime must be rejected
    match.stepWithFrames([roll, empty]);
    assert.notEqual(p1.state, FighterState.Dodge, 'Cannot air-dodge twice without landing');
    assert.ok(attackTotalFrames(getAttack(AttackId.SideSpecial, p1.attackCatalog)) > 0);
  });
});

describe('Phase 3 Character 2 (CAT_02 — Ivory Tempest) Unique Moveset & Counter Mechanics', () => {
  it('defines complete 17-move catalog with superior sword reach and valid counter stance', () => {
    const cat01 = getCharacterAttackCatalog('cat_01');
    const cat02 = getCharacterAttackCatalog('cat_02');
    const cat03 = getCharacterAttackCatalog('cat_03');

    for (const moveId of ALL_17_MOVES) {
      const atk = getAttack(moveId, cat02);
      assert.equal(atk.id, moveId);
      assert.ok(atk.startupFrames >= 1);
      assert.ok(atk.activeFrames >= 1);
      assert.ok(atk.recoveryFrames >= 1);
      assert.ok(atk.animation && atk.vfx);
    }

    const reach = (atk: ReturnType<typeof getAttack>) => atk.hitbox.x + atk.hitbox.w;
    assert.ok(
      reach(getAttack(AttackId.ForwardTilt, cat02)) >
        reach(getAttack(AttackId.ForwardTilt, cat01))
    );
    assert.ok(
      reach(getAttack(AttackId.ForwardTilt, cat02)) >
        reach(getAttack(AttackId.ForwardTilt, cat03))
    );
  });

  it('triggers Steel Counter Stance on incoming strike, negates damage, and delivers scaled riposte', () => {
    const match = new Match('cat_02', 'cat_01', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();
    const sfx: SfxId[] = [];

    match.fighters[0].body.x = 500;
    match.fighters[0].facing = 1;
    match.fighters[1].body.x = 538;
    match.fighters[1].facing = -1;

    const downB = createEmptyFighterInputFrame();
    downB.combat.specialPressed = true;
    downB.combat.downHeld = true;

    const fSmash = createEmptyFighterInputFrame();
    fSmash.combat.smashPressed = true;

    // P1 enters Counter Stance; P2 swings ForwardSmash
    match.stepWithFrames([downB, fSmash]);
    for (let i = 0; i < 32; i++) {
      match.stepWithFrames([empty, empty], undefined, {
        onSfx: (id) => sfx.push(id),
      });
    }

    assert.equal(match.fighters[0].damagePercent, 0, 'Countered strike must deal 0% to cat_02');
    assert.ok(
      match.fighters[1].damagePercent >= 10,
      `Expected scaled counter riposte >= 10%, got ${match.fighters[1].damagePercent}%`
    );
    assert.ok(sfx.includes(SfxId.CounterTrigger), 'Expected CounterTrigger SFX');

    // Whiffed counter enters punishable recovery & enforces cooldown
    match.reset();
    match.forceLiveForTest();
    match.stepWithFrames([downB, empty]);
    assert.ok(match.fighters[0].getAttackCooldown(AttackId.DownSpecial) > 0);
    let sawRecovery = false;
    for (let i = 0; i < 36; i++) {
      if (match.fighters[0].isInVulnerableRecovery()) sawRecovery = true;
      match.stepWithFrames([empty, empty]);
    }
    assert.equal(sawRecovery, true, 'Whiffed counter must expose vulnerable recovery frames');
  });

  it('deals heavy shield damage on NeutralSpecial and resists interruption during UpSpecial super armor', () => {
    const match = new Match('cat_02', 'cat_01', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 544;
    const shieldFrame = createEmptyFighterInputFrame();
    shieldFrame.combat.shieldHeld = true;
    const neutralB = createEmptyFighterInputFrame();
    neutralB.combat.specialPressed = true;

    match.stepWithFrames([empty, shieldFrame]);
    const shieldBefore = match.fighters[1].shieldHp;
    match.stepWithFrames([neutralB, shieldFrame]);
    for (let i = 0; i < 20; i++) {
      match.stepWithFrames([empty, shieldFrame]);
    }
    assert.ok(
      shieldBefore - match.fighters[1].shieldHp >= 24,
      'Tempest Shield-Breaker must chunk shield HP heavily'
    );

    // UpSpecial super armor absorbs Jab knockback & continues ascending
    match.reset();
    match.forceLiveForTest();
    match.fighters[0].body.x = 500;
    match.fighters[1].body.x = 528;
    const upB = createEmptyFighterInputFrame();
    upB.combat.specialPressed = true;
    upB.combat.upHeld = true;
    const jab = createEmptyFighterInputFrame();
    jab.combat.jabPressed = true;

    match.stepWithFrames([upB, empty]);
    for (let i = 0; i < 4; i++) match.stepWithFrames([empty, empty]);
    // At frame 4..5, P2 throws Jab into super-armored P1
    match.stepWithFrames([empty, jab]);
    for (let i = 0; i < 8; i++) match.stepWithFrames([empty, empty]);

    assert.notEqual(
      match.fighters[0].state,
      FighterState.Hitstun,
      'Super armor frames on Ivory Gale Ascent must prevent Hitstun interruption'
    );
  });
});

describe('Phase 3 Character 3 (CAT_03 — Ember Shade) Dagger Assassin & Risk/Reward Mechanics', () => {
  it('defines complete 17-move catalog with balanced dagger reach and honest recovery weaknesses', () => {
    const cat03 = getCharacterAttackCatalog('cat_03');
    for (const moveId of ALL_17_MOVES) {
      const atk = getAttack(moveId, cat03);
      assert.equal(atk.id, moveId);
      assert.ok(atk.startupFrames >= 1);
      assert.ok(atk.activeFrames >= 1);
      assert.ok(atk.recoveryFrames >= 1);
      assert.ok(atk.animation && atk.vfx);
    }

    // Check high-risk specials do NOT have excessive invulnerability
    const sideB = getAttack(AttackId.SideSpecial, cat03);
    assert.ok(sideB.invulnWindow);
    const invulnLen = sideB.invulnWindow!.endFrame - sideB.invulnWindow!.startFrame + 1;
    assert.ok(invulnLen <= 6, `SideSpecial invuln must stay brief (<=6f), got ${invulnLen}`);
    assert.ok(sideB.recoveryFrames >= 15, 'SideSpecial must have meaningful whiff recovery');
  });

  it('awards backstab/whiff-punish damage & knockback bonus when catching exposed back or recovery', () => {
    // 1) Normal frontal hit on idle opponent
    const frontal = new Match('cat_03', 'cat_02', 'standard', 'local2p');
    frontal.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    frontal.fighters[0].body.x = 500;
    frontal.fighters[0].facing = 1;
    frontal.fighters[1].body.x = 550;
    frontal.fighters[1].facing = -1; // facing attacker

    const neutralB = createEmptyFighterInputFrame();
    neutralB.combat.specialPressed = true;

    frontal.stepWithFrames([neutralB, empty]);
    for (let i = 0; i < 20; i++) frontal.stepWithFrames([empty, empty]);
    const frontalDmg = frontal.fighters[1].damagePercent;
    assert.equal(frontalDmg, 11);

    // 2) Exposed-back ambush hit (target facing same direction as attacker) -> boosted backstab damage
    const backstab = new Match('cat_03', 'cat_02', 'standard', 'local2p');
    backstab.forceLiveForTest();
    backstab.fighters[0].body.x = 500;
    backstab.fighters[0].facing = 1;
    backstab.fighters[1].body.x = 550;
    backstab.fighters[1].facing = 1; // back exposed!

    backstab.stepWithFrames([neutralB, empty]);
    for (let i = 0; i < 20; i++) backstab.stepWithFrames([empty, empty]);
    const backstabDmg = backstab.fighters[1].damagePercent;
    assert.ok(
      backstabDmg > frontalDmg,
      `Expected backstab damage (${backstabDmg}) > frontal damage (${frontalDmg})`
    );
    assert.equal(backstabDmg, Math.round(11 * 1.35));

    // 3) Whiff-punish during target landing/recovery also triggers precision bonus
    const whiffPunish = new Match('cat_03', 'cat_02', 'standard', 'local2p');
    whiffPunish.forceLiveForTest();
    whiffPunish.fighters[0].body.x = 500;
    whiffPunish.fighters[0].facing = 1;
    whiffPunish.fighters[1].body.x = 550;
    whiffPunish.fighters[1].facing = -1;
    whiffPunish.fighters[1].state = FighterState.Landing;
    whiffPunish.fighters[1].landingLagFrames = 18;

    whiffPunish.stepWithFrames([neutralB, empty]);
    for (let i = 0; i < 20; i++) whiffPunish.stepWithFrames([empty, empty]);
    assert.ok(whiffPunish.fighters[1].damagePercent > frontalDmg);
  });

  it('executes SideSpecial Cross-Cut Vault with finite invuln, horizontal dash, punishable endlag & cooldown', () => {
    const match = new Match('cat_03', 'cat_01', 'standard', 'local2p');
    match.forceLiveForTest();
    const empty = createEmptyFighterInputFrame();

    const sideB = createEmptyFighterInputFrame();
    sideB.combat.specialPressed = true;
    sideB.motion.moveRight = true;

    const startX = match.fighters[0].body.x;
    match.stepWithFrames([sideB, empty]);
    assert.equal(match.fighters[0].currentAttackId, AttackId.SideSpecial);
    assert.ok(match.fighters[0].getAttackCooldown(AttackId.SideSpecial) >= 50);

    let invulnCount = 0;
    let recoveryCount = 0;
    for (let i = 0; i < 36; i++) {
      if (match.fighters[0].isAttackInvulnerable()) invulnCount += 1;
      if (match.fighters[0].isInVulnerableRecovery()) recoveryCount += 1;
      match.stepWithFrames([empty, empty]);
    }

    assert.ok(invulnCount >= 3 && invulnCount <= 5, `Expected brief invuln frames, got ${invulnCount}`);
    assert.ok(recoveryCount >= 14, `Expected punishable recovery frames, got ${recoveryCount}`);
    assert.ok(match.fighters[0].body.x > startX + 45, 'SideSpecial must vault forward');
  });
});
