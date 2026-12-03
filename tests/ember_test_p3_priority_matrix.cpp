#include "Data/HitboxEngine.h"

#include <cassert>

using namespace ember;

namespace {

data::ActiveHitbox box(float x, float y, int damage,
                       data::HitboxShape shape = data::HitboxShape::Aabb,
                       float size = 20.0f) {
    data::ActiveHitbox hitbox{};
    hitbox.shape = shape;
    hitbox.bounds = Aabb{x, y, size, size};
    hitbox.damage = damage;
    return hitbox;
}

} // namespace

int main() {
    constexpr int kPriorityMargin = 9;
    const auto equal_a = box(0.0f, 0.0f, 8);
    const auto equal_b = box(10.0f, 0.0f, 8);

    assert(data::resolve_hitbox_clash(equal_a, equal_b, kPriorityMargin)
           == data::ClashOutcome::MutualClank);
    assert(data::resolve_hitbox_clash(box(0, 0, 17), box(10, 0, 9), kPriorityMargin)
           == data::ClashOutcome::MutualClank); // difference 8

    // The boundary is inclusive: exactly 9 points wins and only the weaker
    // attack is cancelled. Verify both player-order directions.
    assert(data::resolve_hitbox_clash(box(0, 0, 18), box(10, 0, 9), kPriorityMargin)
           == data::ClashOutcome::FighterAWins); // difference 9
    assert(data::resolve_hitbox_clash(box(0, 0, 9), box(10, 0, 18), kPriorityMargin)
           == data::ClashOutcome::FighterBWins);
    assert(data::resolve_hitbox_clash(box(0, 0, 30), box(10, 0, 1), kPriorityMargin)
           == data::ClashOutcome::FighterAWins);

    assert(data::resolve_hitbox_clash(box(0, 0, 30), box(40, 0, 1), kPriorityMargin)
           == data::ClashOutcome::NoClash);

    assert(data::resolve_hitbox_clash(
        box(0, 0, 12, data::HitboxShape::Circle, 20),
        box(10, 0, 3, data::HitboxShape::Circle, 20),
        kPriorityMargin) == data::ClashOutcome::FighterAWins);
    assert(data::resolve_hitbox_clash(
        box(0, 0, 8, data::HitboxShape::Circle, 20),
        box(10, 0, 8, data::HitboxShape::Aabb, 20),
        kPriorityMargin) == data::ClashOutcome::MutualClank);
    assert(data::resolve_hitbox_clash(
        box(0, 0, 20, data::HitboxShape::Circle, 12),
        box(30, 0, 1, data::HitboxShape::Aabb, 12),
        kPriorityMargin) == data::ClashOutcome::NoClash);

    // Invalid/non-positive margins fail closed to mutual clank on contact.
    assert(data::resolve_hitbox_clash(equal_a, equal_b, 0)
           == data::ClashOutcome::MutualClank);
    return 0;
}
