/**
 * Fachada principal do sistema de retratos 2.4D do Mad Earth.
 * Mantém 100% de compatibilidade com a assinatura original (`createPortrait`, `palette`,
 * `layers`, `effects`, `reacts`, `presets`) e expõe o catálogo modular + gerador de DNA.
 */
export { palette, layers, effects, reacts, presets, mouthLabels, browPoseLabels, presetBrowPose, eyePoseLabels, presetEyePose } from './engine/expressions.js';
export { createPortrait } from './engine/rig.js';
export { generatePilotDNA, normalizeDNA, serializeDNA, parseDNA } from './engine/dna.js';
export { catalog, getPart } from './parts/index.js';
export { characterPresets } from './presets/characters.js';
