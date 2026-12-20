// Normalized KOFTE exports: one mesh, one material, 1K albedo and one embedded clip.
export const FISH_SWIM_CLIP = 'FishSwim'
// The waterline offset raises the model origin by a fraction of its height.
export function kofteFish(number: string, height: number, waterlineOffset: number) {
  return { model: 'assets/Models/KOFTE/Fish_' + number + '.glb', height, modelScale: 1.8, waterlineOffset }
}

export const FISH_MODELS = {
  clownfish: { model: 'assets/Models/KOFTE/Fish_05_smooth_surface_v1.glb', height: 0.8041143, modelScale: 1.8, waterlineOffset: 0.10 },
  orangeClownfish: { model: 'assets/Models/KOFTE/Orange_Clownfish.glb', height: 0.8041143, modelScale: 1.8, waterlineOffset: 0.17 },
  common: { model: 'assets/Models/KOFTE/Fish_07.glb', height: 0.7499561, modelScale: 1.8, waterlineOffset: 0.08 },
  uncommon: { model: 'assets/Models/KOFTE/Fish_17.glb', height: 0.6472916, modelScale: 1.8, waterlineOffset: 0.12 },
  rare: { model: 'assets/Models/KOFTE/Fish_06.glb', height: 0.544007, modelScale: 1.8, waterlineOffset: 0.12 },
  shark: { model: 'assets/Models/KOFTE/Fish_20.glb', height: 0.5735123, modelScale: 1.8, waterlineOffset: 0.25 }
} as const
