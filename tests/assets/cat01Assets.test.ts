import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { AttackId } from '../../src/engine/core/types.ts';
import { CAT_01_ATTACKS } from '../../src/engine/combat/characterMovesets.ts';
import {
  REQUIRED_CAT01_ANIMATIONS,
  validateCharacterAssets,
} from '../../tools/pixel-pipeline/validateAssets.ts';

describe('CAT_01 Siamese Blade Sprite Assets & Manifest', () => {
  it('passes full lossless RGBA PNG, geometry, clipping, and engineTiming validation for all 38 animations', () => {
    const report = validateCharacterAssets('assets/characters/cat_01');
    assert.equal(report.characterId, 'cat_01');
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.warnings, []);
    assert.equal(report.valid, true);
    assert.equal(report.checkedAnimations, 38);
    assert.equal(report.totalFrames, 193);
  });

  it('covers every required movement, ground, aerial, special, and defensive animation with zero gaps', () => {
    const manifest = JSON.parse(
      fs.readFileSync(path.join('assets/characters/cat_01', 'manifest.json'), 'utf8')
    );

    assert.equal(manifest.characterId, 'cat_01');
    assert.equal(manifest.cellWidth, 160);
    assert.equal(manifest.cellHeight, 128);
    assert.equal(manifest.groundBaseline, 116);
    assert.deepEqual(manifest.pivot, { x: 80, y: 116 });
    assert.equal(manifest.facingDirection, 'right');

    for (const animId of REQUIRED_CAT01_ANIMATIONS) {
      assert.ok(manifest.animations[animId], `Missing animation ${animId}`);
      const spritePath = path.join('assets/characters/cat_01', manifest.animations[animId].filePath);
      assert.equal(fs.existsSync(spritePath), true, `Missing sprite PNG ${spritePath}`);
    }

    // All 17 moves in CAT_01_ATTACKS must map to valid animations and match engine frame totals
    const moveIds = Object.values(AttackId).filter(
      (v): v is AttackId => typeof v === 'number' && v !== AttackId.None
    );
    assert.equal(moveIds.length, 17);
    for (const moveId of moveIds) {
      const enumName = AttackId[moveId];
      const animId = manifest.moveToAnimationMap[enumName];
      assert.ok(animId, `Missing move mapping for ${enumName}`);
      const anim = manifest.animations[animId];
      const engineAttack = CAT_01_ATTACKS[moveId];
      assert.equal(anim.engineTiming.startupFrames, engineAttack.startupFrames);
      assert.equal(anim.engineTiming.activeFrames, engineAttack.activeFrames);
      assert.equal(anim.engineTiming.recoveryFrames, engineAttack.recoveryFrames);
      assert.equal(
        anim.engineTiming.totalEngineTicks,
        engineAttack.startupFrames + engineAttack.activeFrames + engineAttack.recoveryFrames
      );
    }

    // Visual contact sheets must exist for all 4 categories
    for (const contactFile of [
      'movement_contact.png',
      'ground_combat_contact.png',
      'aerial_special_contact.png',
      'defensive_contact.png',
    ]) {
      assert.equal(
        fs.existsSync(path.join('assets/characters/cat_01/contact_sheets', contactFile)),
        true,
        `Missing contact sheet ${contactFile}`
      );
    }
  });
});
