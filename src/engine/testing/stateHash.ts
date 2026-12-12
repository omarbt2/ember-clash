import type { ArenaSnapshot } from '../arenas/types.ts';
import type { HitEvent, IntroBannerState, MatchPhase } from '../core/types.ts';
import type { FighterSnapshot } from '../fighters/types.ts';

/**
 * Standard 64-bit FNV-1a constants matching src/Gameplay/Match.cpp::state_hash().
 */
export const FNV1A_64_OFFSET = 0xcbf29ce484222325n;
export const FNV1A_64_PRIME = 0x100000001b3n;
const UINT64_MASK = 0xffffffffffffffffn;

export interface MatchStateSnapshot {
  readonly arena: ArenaSnapshot;
  readonly fighters: readonly [FighterSnapshot, FighterSnapshot];
  readonly phase: MatchPhase;
  readonly koBannerTimer: number;
  readonly matchStartupTicks: number;
  readonly introBannerState: IntroBannerState;
  readonly liveTicks: number;
  readonly respawnTimer: readonly [number, number];
  readonly hitSparkAge: number;
  readonly lastHit: Readonly<HitEvent>;
  readonly hitStopFrames: number;
  readonly koShakeFrames: number;
  readonly koShakeOffsetX: number;
  readonly koShakeOffsetY: number;
}

/**
 * Low-level 64-bit FNV-1a hasher mirroring the exact byte-folding helpers
 * in src/Gameplay/Match.cpp:409-522 (mix32, mix_f32, mix_f64, mix_dbl_as_i32).
 */
export class Fnv1a64Hasher {
  private hash: bigint = FNV1A_64_OFFSET;

  get value(): bigint {
    return this.hash;
  }

  mixUint32(v: number): void {
    const u32 = v >>> 0;
    for (let i = 0; i < 4; i++) {
      const byte = BigInt((u32 >>> (i * 8)) & 0xff);
      this.hash = ((this.hash ^ byte) * FNV1A_64_PRIME) & UINT64_MASK;
    }
  }

  mixTruncInt32(n: number): void {
    const truncated = Math.trunc(n) | 0;
    this.mixUint32(truncated >>> 0);
  }

  mixTruncInt64(n: number): void {
    const bi = BigInt.asIntN(64, BigInt(Math.trunc(n)));
    const low = Number(bi & 0xffffffffn) >>> 0;
    const high = Number((bi >> 32n) & 0xffffffffn) >>> 0;
    this.mixUint32(low);
    this.mixUint32(high);
  }
}

/**
 * Computes a deterministic 64-bit FNV-1a fingerprint over simulation-affecting
 * match state, matching the field order and truncation semantics of C++
 * Match::state_hash() plus Phase 1 movement/combat fields.
 */
export function computeMatchStateHash(snapshot: MatchStateSnapshot): bigint {
  const h = new Fnv1a64Hasher();

  // --- Arena ---
  for (const p of snapshot.arena.platforms) {
    h.mixTruncInt32(p.aabb.x);
    h.mixTruncInt32(p.aabb.y);
    h.mixTruncInt32(p.aabb.w);
    h.mixTruncInt32(p.aabb.h);
    h.mixUint32(p.oneWay ? 1 : 0);
  }
  h.mixTruncInt32(snapshot.arena.deathZoneY);
  if (snapshot.arena.blastZones) {
    h.mixTruncInt32(snapshot.arena.blastZones.left);
    h.mixTruncInt32(snapshot.arena.blastZones.right);
    h.mixTruncInt32(snapshot.arena.blastZones.top);
    h.mixTruncInt32(snapshot.arena.blastZones.bottom);
  }
  h.mixTruncInt32(snapshot.arena.spawnXs[0]);
  h.mixTruncInt32(snapshot.arena.spawnXs[1]);
  h.mixTruncInt32(snapshot.arena.spawnY);

  // --- Per-fighter state ---
  for (let i = 0; i < 2; i++) {
    const f = snapshot.fighters[i];
    h.mixTruncInt32(Math.round(f.body.x * 16));
    h.mixTruncInt32(Math.round(f.body.y * 16));
    h.mixTruncInt32(f.body.w);
    h.mixTruncInt32(f.body.h);
    h.mixTruncInt32(Math.round(f.velocity.x * 16));
    h.mixTruncInt32(Math.round(f.velocity.y * 16));
    h.mixUint32(f.grounded ? 1 : 0);
    h.mixUint32(f.dead ? 1 : 0);
    h.mixUint32(f.playerIndex);
    h.mixUint32(f.damagePercent);
    h.mixUint32(f.stocks);
    h.mixUint32(f.facing);
    h.mixUint32(f.jumpsRemaining);
    h.mixUint32(f.state);
    h.mixUint32(f.currentAttackId);
    h.mixUint32(f.attackFrame);
    h.mixUint32(f.hitGroupsHit ?? (f.attackHasHit ? 1 : 0));
    h.mixUint32(f.hitstunFrames);
    h.mixUint32(f.invulnFrames);
    h.mixUint32(f.coyoteFrames ?? 0);
    h.mixUint32(f.jumpBufferFrames ?? 0);
    h.mixUint32(f.dropThroughFrames ?? 0);
    h.mixUint32(f.landingLagFrames ?? 0);
    h.mixUint32(f.knockdownFrames ?? 0);
    h.mixUint32(f.techFrames ?? 0);
    h.mixUint32(f.shieldHp ?? 0);
    h.mixUint32(f.shieldStunFrames ?? 0);
    h.mixUint32(f.shieldBreakFrames ?? 0);
    h.mixUint32(f.dodgeFrames ?? 0);
    h.mixUint32(f.helpless ? 1 : 0);
  }

  // --- Match flow ---
  h.mixUint32(snapshot.phase);
  h.mixTruncInt64(snapshot.koBannerTimer);

  // --- P15 intro sequence ---
  h.mixUint32(snapshot.matchStartupTicks);
  h.mixUint32(snapshot.introBannerState);
  h.mixUint32(snapshot.liveTicks);

  // --- Per-fighter respawn timers ---
  for (let i = 0; i < 2; i++) {
    h.mixTruncInt64(Math.round(snapshot.respawnTimer[i] * 1000));
  }

  // --- Hit-spark ---
  h.mixUint32(snapshot.hitSparkAge);
  h.mixTruncInt32(snapshot.lastHit.x);
  h.mixTruncInt32(snapshot.lastHit.y);
  h.mixUint32(snapshot.lastHit.valid ? 1 : 0);

  // --- Hit-stop ---
  h.mixUint32(snapshot.hitStopFrames);

  // --- KO shake ---
  h.mixUint32(snapshot.koShakeFrames);
  h.mixTruncInt32(Math.round(snapshot.koShakeOffsetX * 16));
  h.mixTruncInt32(Math.round(snapshot.koShakeOffsetY * 16));

  return h.value;
}
