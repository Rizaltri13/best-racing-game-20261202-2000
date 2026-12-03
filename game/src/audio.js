// Every sound is synthesised with WebAudio: an engine hum that follows the speed, a skid hiss,
// countdown beeps and a finish fanfare. No audio files, no network. The context is created on
// the first user gesture, so browsers never block it.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineOsc2 = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      context = new Ctor();
    } catch {
      return false;
    }
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc2 = context.createOscillator();
    engineOsc2.type = 'square';
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineOsc.connect(filter);
    engineOsc2.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(context.destination);
    engineOsc.start();
    engineOsc2.start();

    const length = context.sampleRate;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    skidSource = context.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const skidFilter = context.createBiquadFilter();
    skidFilter.type = 'bandpass';
    skidFilter.frequency.value = 1400;
    skidGain = context.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(skidFilter);
    skidFilter.connect(skidGain);
    skidGain.connect(context.destination);
    skidSource.start();
    return true;
  }

  function beep(frequency, seconds, when, type = 'sine', volume = 0.16) {
    if (!context) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(volume, context.currentTime + when);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + when + seconds);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(context.currentTime + when);
    osc.stop(context.currentTime + when + seconds + 0.02);
  }

  return {
    /** Call from any user gesture; safe to call repeatedly. */
    unlock() {
      if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
    },
    /** Engine hum follows speed (0..1) and throttle; call every frame while racing. */
    engine(speedRatio, throttle, drifting) {
      if (!context || muted) return;
      const target = throttle > 0 ? 0.05 + speedRatio * 0.06 : 0.02;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      const freq = 62 + speedRatio * 175 + (throttle > 0 ? 14 : 0);
      engineOsc.frequency.setTargetAtTime(freq, context.currentTime, 0.06);
      engineOsc2.frequency.setTargetAtTime(freq * 1.5 + 3, context.currentTime, 0.06);
      skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, context.currentTime, 0.05);
    },
    idle() {
      if (!context) return;
      engineGain.gain.setTargetAtTime(0, context.currentTime, 0.1);
      skidGain.gain.setTargetAtTime(0, context.currentTime, 0.05);
    },
    count() {
      beep(440, 0.14, 0);
    },
    go() {
      beep(880, 0.4, 0, 'sine', 0.22);
    },
    bump() {
      beep(110, 0.12, 0, 'triangle', 0.2);
    },
    lap() {
      beep(660, 0.12, 0);
      beep(990, 0.2, 0.12);
    },
    best() {
      beep(784, 0.12, 0);
      beep(988, 0.12, 0.1);
      beep(1175, 0.24, 0.2);
    },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.28, i * 0.13, 'triangle', 0.18));
    },
    toggleMute() {
      muted = !muted;
      if (muted && context) {
        engineGain.gain.value = 0;
        skidGain.gain.value = 0;
      }
      return muted;
    },
  };
}
