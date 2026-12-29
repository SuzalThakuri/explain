import type * as THREE from 'three';

export type ColorName = 'ground' | 'surface' | 'line' | 'text' | 'muted' | 'genai' | 'agentic';

export interface SceneContext {
  /** Already has a studio environment map, so Standard/Physical materials are lit before you add a light. */
  scene: THREE.Scene;
  /**
   * Yours to move. The engine sets aspect and view offset, and updates the projection for you.
   * Its view is the area clear of text and never narrower than square, so what fits a square view always fits.
   */
  camera: THREE.PerspectiveCamera;
  quality: 'high' | 'low';
  /** The current track's colour. */
  accent: THREE.Color;
  colors: Record<ColorName, THREE.Color>;
}

export interface Frame {
  /** (step + stepProgress) / number of steps. Step k starts at exactly k / steps, whatever the step heights. */
  progress: number;
  step: number;
  stepProgress: number;
  /** Seconds since the stage appeared, for idle motion only. Runs down to a stop 5s after the last scroll or pointer move. */
  time: number;
  dt: number;
  /** -1..1 on each axis, y up. Stays 0,0 on touch screens. */
  pointer: { x: number; y: number };
}

export interface SceneInstance {
  update(frame: Frame): void;
  /** Only for things outside ctx.scene. The engine disposes everything inside it. */
  dispose?(): void;
}

export type CreateScene = (ctx: SceneContext) => SceneInstance;

export interface SceneModule {
  default: CreateScene;
  /** Progress used for the still image. Default 0.6. */
  posterProgress?: number;
}
