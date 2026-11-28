public:
    static constexpr int kFighterCount = 2;

    // High-level match state. Fighting is the normal play loop. MatchOver
    // is entered when one fighter's stocks_remaining hits 0; the player
    // can press R (handled in App) to reset the match back to Fighting.
    enum class Phase { Fighting, MatchOver };

    // Complete, fixed-layout match state for deterministic rollback/replay.
    // Runtime ownership (textures/controllers) is recreated from these values.
    struct Snapshot {
        std::uint32_t version{3};
        std::uint64_t move_content_hash{0};