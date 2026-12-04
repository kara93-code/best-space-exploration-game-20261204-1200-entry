// Kitewake Salvage — offline sound: tiny WebAudio synth, no files.
// One job: a blip for every game event (lock, delivery, scan, alarm),
// created lazily on first user input so autoplay rules never block play.

export function buildAudio() {
  let ctx = null;
  let master = null;
  const audio = { enabled: true };

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, dur, type, slideTo) {
    if (!audio.enabled || !ensure() || ctx.state === 'suspended') return;
    try {
      ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + dur);
      gain.gain.setValueAtTime(0.9, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch {
      // Sound is garnish: a failure here must never break the game.
    }
  }

  audio.unlock = () => ensure();
  audio.lock = () => tone(620, 0.12, 'square', 880);
  audio.scan = () => { tone(440, 0.35, 'sine', 1320); };
  audio.deliver = () => {
    tone(523, 0.14, 'triangle');
    setTimeout(() => tone(659, 0.14, 'triangle'), 110);
    setTimeout(() => tone(784, 0.28, 'triangle'), 220);
  };
  audio.alarm = () => tone(220, 0.3, 'sawtooth', 160);
  audio.thrust = () => tone(90, 0.08, 'sawtooth', 70);
  return audio;
}
