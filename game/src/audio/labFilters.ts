export type LabFilters = { radio: number; metal: number; bypass: boolean };

const saturation = Float32Array.from({ length: 2049 }, (_, i) =>
  0.59 * Math.tanh(2.35 * (i / 1024 - 1)),
);

// Two serial dry/wet stages, so the metallic signal can also go through the radio.
export function connectLabFilters(ctx: AudioContext, input: AudioNode, output: AudioNode, algenib: boolean) {
  const sum = ctx.createGain();
  const plain = ctx.createGain();
  input.connect(plain).connect(sum);
  const metallic = ctx.createGain();
  const carrier = ctx.createOscillator();
  if (algenib) {
    const mod = ctx.createGain();
    mod.gain.value = 0;
    carrier.frequency.value = 43;
    carrier.connect(mod.gain);
    input.connect(mod).connect(metallic).connect(sum);
    const resonance = ctx.createDelay(0.02);
    resonance.delayTime.value = 0.0065;
    const echo = ctx.createGain();
    echo.gain.value = 0.42;
    input.connect(resonance).connect(echo).connect(metallic);
    carrier.start();
  }
  const direct = ctx.createGain();
  sum.connect(direct).connect(output);
  const high = ctx.createBiquadFilter();
  high.type = 'highpass';
  high.frequency.value = 340;
  const mid = ctx.createBiquadFilter();
  mid.type = 'peaking';
  mid.frequency.value = 1550;
  mid.gain.value = 4;
  const drive = ctx.createWaveShaper();
  drive.curve = saturation;
  const low = ctx.createBiquadFilter();
  low.type = 'lowpass';
  low.frequency.value = 3150;
  const radio = ctx.createGain();
  sum.connect(high).connect(mid).connect(drive).connect(low).connect(radio).connect(output);

  let first = true;
  return {
    update(settings: LabFilters) {
      const m = settings.bypass || !algenib ? 0 : settings.metal / 100;
      const r = settings.bypass ? 0 : settings.radio / 100;
      const set = (node: GainNode, value: number) => {
        if (first) node.gain.value = value;
        else node.gain.setTargetAtTime(value, ctx.currentTime, 0.012);
      };
      set(plain, 1 - 0.65 * m);
      set(metallic, m);
      set(direct, 1 - r);
      set(radio, r);
      first = false;
    },
    dispose() {
      if (algenib) carrier.stop();
      carrier.disconnect();
      direct.disconnect();
      radio.disconnect();
    },
  };
}
