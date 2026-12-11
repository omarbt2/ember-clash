import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createEmptyPlayerIntent,
  PHYSICS_CONFIG,
  stepMotion,
} from '../../src/engine/index.ts';

describe('Physics configuration and baseline motion invariants', () => {
  it('matches verified PhysicsConfig.h constants verbatim', () => {
    assert.equal(PHYSICS_CONFIG.gravity, 0.8);
    assert.equal(PHYSICS_CONFIG.walkSpeed, 6.0);
    assert.equal(PHYSICS_CONFIG.firstJumpVelocity, -14.0);
    assert.equal(PHYSICS_CONFIG.doubleJumpVelocity, -12.0);
    assert.equal(PHYSICS_CONFIG.airControl, 0.7);
    assert.equal(PHYSICS_CONFIG.terminalVelocity, 16.0);
    assert.equal(PHYSICS_CONFIG.fastFallMultiplier, 1.5);
  });

  it('applies exact ground walk velocity and cancels opposing left/right inputs', () => {
    const base = { velocity: { x: 0, y: 0 }, grounded: true, jumpsRemaining: 2 };

    const right = stepMotion(base, { ...createEmptyPlayerIntent(), moveRight: true });
    assert.equal(right.velocity.x, PHYSICS_CONFIG.walkSpeed);

    const left = stepMotion(base, { ...createEmptyPlayerIntent(), moveLeft: true });
    assert.equal(left.velocity.x, -PHYSICS_CONFIG.walkSpeed);

    const neutral = stepMotion(base, {
      ...createEmptyPlayerIntent(),
      moveLeft: true,
      moveRight: true,
    });
    assert.equal(neutral.velocity.x, 0);
  });

  it('executes first jump from ground and double jump in air, then blocks third jump', () => {
    const groundedStart = { velocity: { x: 0, y: 0 }, grounded: true, jumpsRemaining: 2 };
    const first = stepMotion(groundedStart, {
      ...createEmptyPlayerIntent(),
      jumpPressed: true,
    });

    assert.equal(first.jumpedType, 'first');
    assert.equal(first.grounded, false);
    assert.equal(first.jumpsRemaining, 1);
    assert.ok(
      Math.abs(first.velocity.y - (PHYSICS_CONFIG.firstJumpVelocity + PHYSICS_CONFIG.gravity)) <
        1e-9
    );

    const second = stepMotion(
      { velocity: first.velocity, grounded: first.grounded, jumpsRemaining: first.jumpsRemaining },
      { ...createEmptyPlayerIntent(), jumpPressed: true }
    );
    assert.equal(second.jumpedType, 'double');
    assert.equal(second.jumpsRemaining, 0);
    assert.ok(
      Math.abs(second.velocity.y - (PHYSICS_CONFIG.doubleJumpVelocity + PHYSICS_CONFIG.gravity)) <
        1e-9
    );

    const third = stepMotion(
      { velocity: second.velocity, grounded: false, jumpsRemaining: 0 },
      { ...createEmptyPlayerIntent(), jumpPressed: true }
    );
    assert.equal(third.jumpedType, 'none');
    assert.equal(third.jumpsRemaining, 0);
  });

  it('clamps airborne horizontal acceleration to airControl * walkSpeed', () => {
    const airState = { velocity: { x: 0, y: 0 }, grounded: false, jumpsRemaining: 1 };
    const stepped = stepMotion(airState, { ...createEmptyPlayerIntent(), moveRight: true });
    const expectedDelta = PHYSICS_CONFIG.airControl * PHYSICS_CONFIG.walkSpeed;
    assert.ok(Math.abs(stepped.velocity.x - expectedDelta) < 1e-9);
  });

  it('applies fast-fall multiplier only while descending and caps at terminalVelocity', () => {
    const rising = stepMotion(
      { velocity: { x: 0, y: -5 }, grounded: false, jumpsRemaining: 1 },
      { ...createEmptyPlayerIntent(), fastFallHeld: true }
    );
    assert.ok(Math.abs(rising.velocity.y - (-5 + PHYSICS_CONFIG.gravity)) < 1e-9);

    const falling = stepMotion(
      { velocity: { x: 0, y: 2 }, grounded: false, jumpsRemaining: 1 },
      { ...createEmptyPlayerIntent(), fastFallHeld: true }
    );
    assert.ok(
      Math.abs(
        falling.velocity.y - (2 + PHYSICS_CONFIG.gravity * PHYSICS_CONFIG.fastFallMultiplier)
      ) < 1e-9
    );

    const capped = stepMotion(
      { velocity: { x: 0, y: PHYSICS_CONFIG.terminalVelocity }, grounded: false, jumpsRemaining: 1 },
      { ...createEmptyPlayerIntent(), fastFallHeld: true }
    );
    assert.equal(capped.velocity.y, PHYSICS_CONFIG.terminalVelocity);
  });
});
