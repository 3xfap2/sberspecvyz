// Mirror verifyProgram in 0.3. Keep the global 3600-frame cap in the caller.
export const movementBudget = game => Math.ceil(game.radius * 10) + 10
