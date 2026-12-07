// Greenfield Cup — synthesized sound. Every effect is a few
// oscillators through WebAudio: no audio files, nothing to download.
// A headless browser may refuse an AudioContext; everything is guarded.

export function createAudio() {
  const audio = { ctx: null, muted: false };
  // Browsers only let sound start after a user gesture: warm the context
  // up on the first pointer press so the first effect is not swallowed.
  const warm = () => {
    const ctx = ensure(audio);
    if (ctx && ctx.state === 'suspended') void ctx.resume();
  };
  window.addEventListener('pointerdown', warm, { once: true });
  return audio;
}

function ensure(audio) {
  if (audio.ctx) return audio.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audio.ctx = new AC();
    return audio.ctx;
  } catch {
    return null;
  }
}

function tone(audio, freq, startAt, dur, type = 'sine', vol = 0.12, slideTo = null) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime + startAt);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + startAt + dur);
    }
    gain.gain.setValueAtTime(0, ctx.currentTime + startAt);
    gain.gain.linearRampToValueAtTime(vol, ctx.currentTime + startAt + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + startAt + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + startAt);
    osc.stop(ctx.currentTime + startAt + dur + 0.05);
  } catch {
    // Sound is garnish; a failure never breaks the game.
  }
}

// A short crowd roar: filtered noise, built fresh each time.
function cheer(audio) {
  const ctx = ensure(audio);
  if (!ctx || audio.muted) return;
  try {
    if (ctx.state === 'suspended') void ctx.resume();
    const dur = 1.1;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      const env = Math.min(1, i / (ctx.sampleRate * 0.08)) * (1 - i / data.length);
      data[i] = (Math.random() * 2 - 1) * 0.25 * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = 0.5;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  } catch {
    // Sound is garnish; a failure never breaks the game.
  }
}

export function playSound(audio, name) {
  if (!audio || audio.muted) return;
  switch (name) {
    case 'click':
      tone(audio, 660, 0, 0.07, 'triangle', 0.08);
      break;
    case 'kick':
      // A boot thump: low sine sliding down.
      tone(audio, 150, 0, 0.14, 'sine', 0.22, 55);
      break;
    case 'bounce':
      tone(audio, 220, 0, 0.05, 'sine', 0.05, 140);
      break;
    case 'whistle':
      // Two blasts: kick-off, and three at full time is the same call.
      tone(audio, 2350, 0, 0.28, 'square', 0.05);
      tone(audio, 2350, 0.38, 0.45, 'square', 0.05);
      break;
    case 'goal':
      cheer(audio);
      tone(audio, 523, 0, 0.12, 'sine', 0.12);
      tone(audio, 659, 0.1, 0.12, 'sine', 0.12);
      tone(audio, 784, 0.2, 0.28, 'sine', 0.13);
      tone(audio, 2350, 0.55, 0.4, 'square', 0.04);
      break;
    default:
      break;
  }
}
