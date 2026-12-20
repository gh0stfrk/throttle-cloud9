/**
 * Shared procedural audio buffers and waveshaper curves generated once per AudioContext.
 * Keeps runtime audio 100% offline with zero per-event buffer allocations.
 */
export interface SharedAudioBuffers {
  readonly whiteNoise: AudioBuffer;
  readonly pinkNoise: AudioBuffer;
  readonly exhaustSaturationCurve: Float32Array<ArrayBuffer>;
  readonly impactCrunchCurve: Float32Array<ArrayBuffer>;
}

export function createSharedAudioBuffers(context: AudioContext): SharedAudioBuffers {
  const sampleRate = context.sampleRate;
  const durationSeconds = 2.0;
  const length = Math.floor(sampleRate * durationSeconds);

  const whiteNoise = context.createBuffer(1, length, sampleRate);
  const whiteData = whiteNoise.getChannelData(0);
  for (let i = 0; i < length; i++) {
    whiteData[i] = Math.random() * 2 - 1;
  }

  // Paul Kellet's 3-pole pink noise approximation for warm wind, tire & exhaust noise
  const pinkNoise = context.createBuffer(1, length, sampleRate);
  const pinkData = pinkNoise.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    const sample = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    pinkData[i] = Math.max(-1, Math.min(1, sample));
    b6 = white * 0.115926;
  }

  return {
    whiteNoise,
    pinkNoise,
    exhaustSaturationCurve: makeSoftClipCurve(2.8),
    impactCrunchCurve: makeSoftClipCurve(7.5),
  };
}

function makeSoftClipCurve(drive: number): Float32Array<ArrayBuffer> {
  const samples = 1024;
  const curve = new Float32Array(new ArrayBuffer(samples * 4));
  const norm = Math.tanh(drive);
  for (let i = 0; i < samples; i++) {
    const x = (i * 2) / (samples - 1) - 1;
    // Slight asymmetry adds even harmonics characteristic of 4-stroke exhaust resonance
    curve[i] = Math.tanh(x * drive + 0.12 * x * x) / norm;
  }
  return curve;
}
