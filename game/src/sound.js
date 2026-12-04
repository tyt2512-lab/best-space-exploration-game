// Tiny synthesised sound: no audio files, everything is an oscillator blip
// through a lazily created AudioContext. Silent until the first user gesture
// (browsers will not start audio before one), and silent forever if audio is
// unavailable — the game never depends on it.

export function createSound() {
  let context = null;

  function ensure() {
    if (context) return context;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return null;
      context = new AudioContext();
    } catch {
      return null;
    }
    return context;
  }

  function blip(frequency, seconds, type, gain) {
    const audio = ensure();
    if (!audio) return;
    try {
      if (audio.state === 'suspended') void audio.resume();
      const oscillator = audio.createOscillator();
      const amp = audio.createGain();
      oscillator.type = type;
      oscillator.frequency.value = frequency;
      amp.gain.setValueAtTime(gain, audio.currentTime);
      amp.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + seconds);
      oscillator.connect(amp).connect(audio.destination);
      oscillator.start();
      oscillator.stop(audio.currentTime + seconds);
    } catch {
      // Sound is garnish: a failure here never stops the game.
    }
  }

  return {
    /** Unlock audio on a gesture (start, click, keypress). */
    unlock() {
      ensure();
    },
    /** A survey lands: a rising two-note chime. */
    survey() {
      blip(660, 0.14, 'sine', 0.12);
      setTimeout(() => blip(990, 0.22, 'sine', 0.12), 90);
    },
    /** An anomaly is revealed: a low shimmer. */
    reveal() {
      blip(330, 0.3, 'triangle', 0.1);
      setTimeout(() => blip(495, 0.35, 'triangle', 0.08), 120);
    },
    /** Hull hit: a dull thud. */
    hit() {
      blip(110, 0.25, 'sawtooth', 0.14);
    },
    /** Sonar ping: a single soft tick. */
    ping() {
      blip(880, 0.08, 'sine', 0.07);
    },
  };
}
