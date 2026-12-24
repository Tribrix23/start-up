export type AnimationBudget = { particles: number; sparks: number; fps: number; pixelRatio: number };

export function animationBudget({ compact, cores, memory, saveData }: { compact: boolean; cores?: number; memory?: number; saveData?: boolean }): AnimationBudget {
  if (compact) return { particles: 450, sparks: 70, fps: 45, pixelRatio: 1 };
  if (saveData || (cores !== undefined && cores <= 4) || (memory !== undefined && memory <= 4)) {
    return { particles: 600, sparks: 80, fps: 30, pixelRatio: 1 };
  }
  return { particles: 2000, sparks: 240, fps: 60, pixelRatio: 1.25 };
}

// Only downshift during a visit: repeatedly changing quality creates visible oscillation.
export function lighterAnimationBudget(budget: AnimationBudget): AnimationBudget {
  return {
    particles: Math.max(240, Math.floor(budget.particles / 2)),
    sparks: Math.max(24, Math.floor(budget.sparks / 2)),
    fps: budget.fps,
    pixelRatio: 1,
  };
}
