import { PHYSICS_CONFIG } from './config.ts';
import type { PlayerIntent, Vec2 } from '../core/types.ts';

export interface MotionState {
  velocity: Vec2;
  grounded: boolean;
  jumpsRemaining: number;
}

export interface MotionResult {
  velocity: Vec2;
  grounded: boolean;
  jumpsRemaining: number;
  jumpedType: 'none' | 'first' | 'double';
}

export function stepMotion(current: MotionState, intent: PlayerIntent): MotionResult {
  const velocity: Vec2 = { x: current.velocity.x, y: current.velocity.y };
  let grounded = current.grounded;
  let jumpsRemaining = current.grounded ? 2 : current.jumpsRemaining;
  let jumpedType: 'none' | 'first' | 'double' = 'none';

  // Horizontal velocity
  let targetVx = 0;
  if (intent.moveLeft) targetVx -= PHYSICS_CONFIG.walkSpeed;
  if (intent.moveRight) targetVx += PHYSICS_CONFIG.walkSpeed;

  if (grounded) {
    velocity.x = targetVx;
  } else {
    const maxDelta = PHYSICS_CONFIG.airControl * PHYSICS_CONFIG.walkSpeed;
    if (velocity.x < targetVx) {
      velocity.x = Math.min(velocity.x + maxDelta, targetVx);
    } else if (velocity.x > targetVx) {
      velocity.x = Math.max(velocity.x - maxDelta, targetVx);
    }
  }

  // Edge-triggered jump
  if (intent.jumpPressed && jumpsRemaining > 0 && !grounded) {
    const isFirst = jumpsRemaining === 2;
    velocity.y = isFirst ? PHYSICS_CONFIG.firstJumpVelocity : PHYSICS_CONFIG.doubleJumpVelocity;
    jumpsRemaining -= 1;
    jumpedType = isFirst ? 'first' : 'double';
  } else if (intent.jumpPressed && grounded) {
    velocity.y = PHYSICS_CONFIG.firstJumpVelocity;
    jumpsRemaining = 1;
    grounded = false;
    jumpedType = 'first';
  }

  // Gravity & fast-fall
  let g = PHYSICS_CONFIG.gravity;
  if (intent.fastFallHeld && velocity.y > 0) {
    g *= PHYSICS_CONFIG.fastFallMultiplier;
  }
  velocity.y += g;
  if (velocity.y > PHYSICS_CONFIG.terminalVelocity) {
    velocity.y = PHYSICS_CONFIG.terminalVelocity;
  }

  return { velocity, grounded, jumpsRemaining, jumpedType };
}
