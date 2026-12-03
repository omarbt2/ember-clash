#include "Gameplay/AiController.h"
#include "Gameplay/Fighter.h"
#include "World/Arena.h"
#include <cassert>

int main() {
    using namespace ember;
    Arena arena;
    Fighter opponent(0, arena);
    Fighter bot_left(1, arena);
    Fighter bot_right(1, arena);
    bot_left.body() = Aabb{-500.0f, 200.0f, Fighter::kWidth, Fighter::kHeight};
    bot_right.body() = Aabb{1500.0f, 200.0f, Fighter::kWidth, Fighter::kHeight};
    bot_left.set_grounded_for_test(false);
    bot_right.set_grounded_for_test(false);

    AiController left_ai;
    AiController right_ai;
    left_ai.set_skip_grace_for_test(true);
    right_ai.set_skip_grace_for_test(true);
    PlayerIntent left_motion{}, right_motion{};
    CombatIntent left_combat{}, right_combat{};
    left_ai.decide(bot_left, opponent, arena, 100, left_motion, left_combat);
    right_ai.decide(bot_right, opponent, arena, 100, right_motion, right_combat);
    assert(left_ai.state() == AiController::State::Recover);
    assert(right_ai.state() == AiController::State::Recover);
    return 0;
}