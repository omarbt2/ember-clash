import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  Arena,
  createEmptyCombatIntent,
  createEmptyPlayerIntent,
  Fighter,
  FighterState,
  MOVEMENT_CONFIG,
  PHYSICS_CONFIG,
} from '../../src/engine/index.ts';

function emptyCombat() {
  return createEmptyCombatIntent();
}

describe('Phase 1C: Headless Fighter Physics, Movement, Landing & Tech', () => {
  it('accelerates smoothly on ground, separates walk vs run speeds, brakes on turnaround, and decays with friction', () => {
    const arena = new Arena();
    const f = new Fighter(0, 'cat_01', arena);

    // Tick 1: smooth acceleration (not instant snap to 6.0)
    f.update({ ...createEmptyPlayerIntent(), moveRight: true }, emptyCombat(), arena);
    assert.ok(f.velocity.x > 0 && f.velocity.x < PHYSICS_CONFIG.walkSpeed);
    assert.ok(Math.abs(f.velocity.x - MOVEMENT_CONFIG.groundAccel) < 1e-9);

    // Hold right for 8 ticks -> reaches walkSpeed (6.0) before run ramp completes
    for (let i = 0; i < 8; i++) {
      f.update({ ...createEmptyPlayerIntent(), moveRight: true }, emptyCombat(), arena);
    }
    assert.ok(Math.abs(f.velocity.x - PHYSICS_CONFIG.walkSpeed) < 1e-6);

    // Continue holding past runRampTicks -> transitions smoothly to groundRunSpeed (8.4)
    for (let i = 0; i < 12; i++) {
      f.update({ ...createEmptyPlayerIntent(), moveRight: true }, emptyCombat(), arena);
    }
    assert.ok(f.velocity.x > PHYSICS_CONFIG.walkSpeed);
    assert.ok(Math.abs(f.velocity.x - MOVEMENT_CONFIG.groundRunSpeed) < 1e-6);

    // Turnaround: hold left while running right -> turnaroundTraction brakes faster than normal accel
    const beforeTurn = f.velocity.x;
    f.update({ ...createEmptyPlayerIntent(), moveLeft: true }, emptyCombat(), arena);
    assert.ok(Math.abs(beforeTurn - f.velocity.x - MOVEMENT_CONFIG.turnaroundTraction) < 1e-6);

    // Release input -> friction brings velocity smoothly to 0
    for (let i = 0; i < 20; i++) {
      f.update(createEmptyPlayerIntent(), emptyCombat(), arena);
    }
    assert.equal(f.velocity.x, 0);
  });

  it('distinguishes short hop (released jump) from full hop (held jump) and resets jumps on landing', () => {
    const arena = new Arena();
    const shortHopper = new Fighter(0, 'cat_01', arena);
    const fullHopper = new Fighter(0, 'cat_01', arena);

    const startY = shortHopper.body.y;

    // Takeoff frame
    shortHopper.update(
      { ...createEmptyPlayerIntent(), jumpPressed: true, jumpHeld: false },
      emptyCombat(),
      arena
    );
    fullHopper.update(
      { ...createEmptyPlayerIntent(), jumpPressed: true, jumpHeld: true },
      emptyCombat(),
      arena
    );

    let shortMinY = shortHopper.body.y;
    let fullMinY = fullHopper.body.y;

    for (let i = 0; i < 45; i++) {
      shortHopper.update(
        { ...createEmptyPlayerIntent(), jumpHeld: false },
        emptyCombat(),
        arena
      );
      fullHopper.update(
        { ...createEmptyPlayerIntent(), jumpHeld: true },
        emptyCombat(),
        arena
      );
      shortMinY = Math.min(shortMinY, shortHopper.body.y);
      fullMinY = Math.min(fullMinY, fullHopper.body.y);
    }

    const shortApex = startY - shortMinY;
    const fullApex = startY - fullMinY;

    assert.ok(shortApex > 30, `Expected meaningful short-hop apex, got ${shortApex}`);
    assert.ok(fullApex > shortApex + 40, `Expected full hop (${fullApex}) > short hop (${shortApex})`);
    assert.equal(shortHopper.grounded, true);
    assert.equal(fullHopper.grounded, true);
    assert.equal(shortHopper.jumpsRemaining, 2);
    assert.equal(fullHopper.jumpsRemaining, 2);
  });

  it('honors 6-frame jump buffering before landing and ignores expired buffers', () => {
    const arena = new Arena();
    const f = new Fighter(0, 'cat_01', arena);

    // Place fighter falling 4 frames above main floor (vy = 8 -> lands within 4 ticks)
    const floorY = arena.mainFloor!.aabb.y;
    f.grounded = false;
    f.coyoteFrames = 0;
    f.jumpsRemaining = 0; // Exhaust air jumps so ONLY buffered ground jump can trigger!
    f.body.y = floorY - f.body.h - 24;
    f.velocity.y = 8;

    // Press jump 3 frames before touching floor
    f.update({ ...createEmptyPlayerIntent(), jumpPressed: true, jumpHeld: true }, emptyCombat(), arena);
    assert.equal(f.lastJumpedType, 'none');

    let bufferedJumpFired = false;
    for (let i = 0; i < 8; i++) {
      f.update({ ...createEmptyPlayerIntent(), jumpHeld: true }, emptyCombat(), arena);
      if ((f.lastJumpedType as string) === 'first') {
        bufferedJumpFired = true;
        break;
      }
    }
    assert.equal(bufferedJumpFired, true, 'Expected buffered jump to execute automatically on landing');

    // Now verify expired buffer (>6 frames above floor) does NOT fire on landing
    const f2 = new Fighter(0, 'cat_01', arena);
    f2.grounded = false;
    f2.coyoteFrames = 0;
    f2.jumpsRemaining = 0;
    f2.body.y = floorY - f2.body.h - 140;
    f2.velocity.y = 6;
    f2.update({ ...createEmptyPlayerIntent(), jumpPressed: true, jumpHeld: true }, emptyCombat(), arena);

    let firedLate = false;
    for (let i = 0; i < 20; i++) {
      f2.update(createEmptyPlayerIntent(), emptyCombat(), arena);
      if (f2.lastJumpedType !== 'none') firedLate = true;
    }
    assert.equal(firedLate, false, 'Expired jump buffer (>6f) must not trigger jump');
  });

  it('honors 5-frame coyote time after walking off a ledge and consumes double jump after expiry', () => {
    const arena = new Arena();
    const main = arena.mainFloor!;

    // Fighter 1: walks off right ledge, jumps 3 frames later -> first jump (1 jump left!)
    const fCoyote = new Fighter(0, 'cat_01', arena);
    fCoyote.body.x = main.aabb.x + main.aabb.w - 4;
    fCoyote.body.y = main.aabb.y - fCoyote.body.h;
    fCoyote.velocity.x = 6;

    // Step off ledge
    fCoyote.update({ ...createEmptyPlayerIntent(), moveRight: true }, emptyCombat(), arena);
    assert.equal(fCoyote.grounded, false);
    // Wait 2 airborne ticks (still inside 5-frame coyote grace)
    fCoyote.update(createEmptyPlayerIntent(), emptyCombat(), arena);
    fCoyote.update(createEmptyPlayerIntent(), emptyCombat(), arena);
    assert.ok(fCoyote.coyoteFrames > 0);

    fCoyote.update({ ...createEmptyPlayerIntent(), jumpPressed: true, jumpHeld: true }, emptyCombat(), arena);
    assert.equal(fCoyote.lastJumpedType, 'first');
    assert.equal(fCoyote.jumpsRemaining, 1);

    // Fighter 2: walks off right ledge, waits 6 airborne frames -> coyote expired -> double jump
    const fExpired = new Fighter(0, 'cat_01', arena);
    fExpired.body.x = main.aabb.x + main.aabb.w - 4;
    fExpired.body.y = main.aabb.y - fExpired.body.h;
    fExpired.velocity.x = 6;

    fExpired.update({ ...createEmptyPlayerIntent(), moveRight: true }, emptyCombat(), arena);
    for (let i = 0; i < MOVEMENT_CONFIG.coyoteTimeFrames + 1; i++) {
      fExpired.update(createEmptyPlayerIntent(), emptyCombat(), arena);
    }
    assert.equal(fExpired.coyoteFrames, 0);

    fExpired.update({ ...createEmptyPlayerIntent(), jumpPressed: true, jumpHeld: true }, emptyCombat(), arena);
    assert.equal(fExpired.lastJumpedType, 'double');
    assert.equal(fExpired.jumpsRemaining, 1); // 2 -> 1 consumed as double jump when falling off without first jump
  });

  it('applies bounded air control, fast-fall terminal velocity cap, and Directional Influence during hitstun', () => {
    const arena = new Arena();

    // Air control & fast-fall terminal velocity
    const flyer = new Fighter(0, 'cat_01', arena);
    flyer.grounded = false;
    flyer.coyoteFrames = 0;
    flyer.body.y = 100;
    flyer.velocity = { x: 0, y: 1 };

    flyer.update({ ...createEmptyPlayerIntent(), moveRight: true, fastFallHeld: true }, emptyCombat(), arena);
    assert.ok(Math.abs(flyer.velocity.x - MOVEMENT_CONFIG.airAccel) < 1e-9);
    assert.ok(
      Math.abs(flyer.velocity.y - (1 + PHYSICS_CONFIG.gravity * PHYSICS_CONFIG.fastFallMultiplier)) <
        1e-9
    );

    for (let i = 0; i < 30; i++) {
      flyer.body.y = 100; // keep airborne to observe terminal velocity cap
      flyer.update({ ...createEmptyPlayerIntent(), moveRight: true, fastFallHeld: true }, emptyCombat(), arena);
    }
    assert.equal(flyer.velocity.y, PHYSICS_CONFIG.terminalVelocity);
    assert.ok(Math.abs(flyer.velocity.x - MOVEMENT_CONFIG.airMaxSpeed) < 1e-6);

    // Directional Influence (DI): compare neutral hitstun vs inward/upward survival DI
    const fNeutral = new Fighter(1, 'cat_02', arena);
    const fDi = new Fighter(1, 'cat_02', arena);
    fNeutral.body.x = 600;
    fNeutral.body.y = 400;
    fNeutral.grounded = false;
    fDi.body.x = 600;
    fDi.body.y = 400;
    fDi.grounded = false;

    // Seed defender's held DI before launch hit connects
    fDi.update({ ...createEmptyPlayerIntent(), moveLeft: true, jumpHeld: true }, emptyCombat(), arena);
    fNeutral.update(createEmptyPlayerIntent(), emptyCombat(), arena);

    fNeutral.applyHit(10, { x: 14, y: -6 }, 22);
    fDi.applyHit(10, { x: 14, y: -6 }, 22);

    for (let i = 0; i < 18; i++) {
      fNeutral.update(createEmptyPlayerIntent(), emptyCombat(), arena);
      fDi.update({ ...createEmptyPlayerIntent(), moveLeft: true, jumpHeld: true }, emptyCombat(), arena);
    }

    // Survival DI pulling left/up should end up meaningfully further left and higher than neutral
    assert.ok(
      fDi.body.x < fNeutral.body.x - 20,
      `Expected DI left (${fDi.body.x}) < neutral (${fNeutral.body.x})`
    );
    assert.ok(
      fDi.body.y < fNeutral.body.y - 10,
      `Expected DI up (${fDi.body.y}) < neutral (${fNeutral.body.y})`
    );
  });

  it('transitions cleanly through landing lag, missed-tech knockdown, and timely ground tech roll', () => {
    const arena = new Arena();
    const floorY = arena.mainFloor!.aabb.y;

    // 1) Aerial attack landing lag
    const aerialFighter = new Fighter(0, 'cat_01', arena);
    aerialFighter.grounded = false;
    aerialFighter.coyoteFrames = 0;
    aerialFighter.body.y = floorY - aerialFighter.body.h - 20;
    aerialFighter.velocity.y = 6;
    aerialFighter.update(
      createEmptyPlayerIntent(),
      { ...emptyCombat(), nairPressed: true },
      arena
    );
    assert.equal(aerialFighter.state, FighterState.Attacking);

    for (let i = 0; i < 6; i++) {
      aerialFighter.update(createEmptyPlayerIntent(), emptyCombat(), arena);
      if (aerialFighter.grounded) break;
    }
    assert.equal(aerialFighter.grounded, true);
    assert.equal(aerialFighter.state, FighterState.Landing);
    assert.equal(aerialFighter.landingLagFrames, MOVEMENT_CONFIG.aerialLandingLagFrames);

    for (let i = 0; i < MOVEMENT_CONFIG.aerialLandingLagFrames; i++) {
      aerialFighter.update(createEmptyPlayerIntent(), emptyCombat(), arena);
    }
    assert.equal(aerialFighter.state, FighterState.Idle);

    // 2) Hitstun landing WITHOUT tech -> Knockdown -> Idle with getup invulnerability
    const noTech = new Fighter(1, 'cat_02', arena);
    noTech.grounded = false;
    noTech.body.y = floorY - noTech.body.h - 14;
    noTech.applyHit(8, { x: 4, y: 6 }, 15);
    for (let i = 0; i < 6; i++) {
      noTech.update(createEmptyPlayerIntent(), emptyCombat(), arena);
      if (noTech.grounded) break;
    }
    assert.equal(noTech.state, FighterState.Knockdown);
    assert.equal(noTech.knockdownFrames, MOVEMENT_CONFIG.knockdownDurationFrames);

    for (let i = 0; i < MOVEMENT_CONFIG.knockdownDurationFrames; i++) {
      noTech.update(createEmptyPlayerIntent(), emptyCombat(), arena);
    }
    assert.equal(noTech.state, FighterState.Idle);
    assert.ok(noTech.invulnFrames > 0, 'Expected brief getup invulnerability after knockdown');

    // 3) Hitstun landing WITH tech input -> TechRoll with invulnerability & directional roll
    const techFighter = new Fighter(1, 'cat_02', arena);
    techFighter.grounded = false;
    techFighter.body.y = floorY - techFighter.body.h - 14;
    techFighter.applyHit(8, { x: 4, y: 6 }, 15);

    // Press tech + moveRight right before ground impact
    techFighter.update(
      { ...createEmptyPlayerIntent(), techPressed: true, moveRight: true },
      emptyCombat(),
      arena
    );
    for (let i = 0; i < 6 && !techFighter.grounded; i++) {
      techFighter.update({ ...createEmptyPlayerIntent(), moveRight: true }, emptyCombat(), arena);
    }
    assert.equal(techFighter.grounded, true);
    assert.equal(techFighter.state, FighterState.TechRoll);
    assert.equal(techFighter.lastLandedTech, true);
    assert.ok(techFighter.invulnFrames >= MOVEMENT_CONFIG.techRollInvulnFrames);
    assert.ok(techFighter.velocity.x > 0, 'Expected directional tech roll rightward velocity');

    for (let i = 0; i < MOVEMENT_CONFIG.techRollDurationFrames; i++) {
      techFighter.update(createEmptyPlayerIntent(), emptyCombat(), arena);
    }
    assert.equal(techFighter.state, FighterState.Idle);
  });
});
