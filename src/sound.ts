const MASTER_VOLUME = 0.18;
const SILENCE = 0.0001;

export function createSound() {
  let enabled = true;
  let context: AudioContext | undefined;
  let master: GainNode | undefined;
  let startRequest = 0;
  const active = new Set<OscillatorNode>();

  function openAudio() {
    if (context) return context;

    const browser = globalThis as typeof globalThis & { webkitAudioContext?: typeof AudioContext };
    const Audio = browser.AudioContext ?? browser.webkitAudioContext;
    if (!Audio) return;

    try {
      const audio = new Audio();
      const volume = audio.createGain();
      volume.gain.value = MASTER_VOLUME;
      volume.connect(audio.destination);
      master = volume;
      context = audio;
      return audio;
    } catch {
      // A browser without working audio can still play the game.
    }
  }

  function tone(
    type: OscillatorType,
    at: number,
    frequency: number,
    duration: number,
    peak: number,
    endFrequency = frequency,
  ) {
    if (!context || !master) return;

    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    const end = at + duration;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, at);
    if (endFrequency !== frequency) oscillator.frequency.exponentialRampToValueAtTime(endFrequency, end);
    envelope.gain.setValueAtTime(SILENCE, at);
    envelope.gain.exponentialRampToValueAtTime(peak, at + 0.002);
    envelope.gain.exponentialRampToValueAtTime(SILENCE, end);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.onended = () => {
      active.delete(oscillator);
      oscillator.disconnect();
      envelope.disconnect();
    };
    active.add(oscillator);
    oscillator.start(at);
    oscillator.stop(end);
  }

  function start() {
    if (!enabled) return;
    const audio = openAudio();
    if (!audio) return;

    const request = ++startRequest;
    const click = () => {
      if (!enabled || request !== startRequest || audio.state !== 'running') return;
      const at = audio.currentTime;
      tone('triangle', at, 340, 0.045, 0.23, 130);
      tone('square', at, 1370, 0.018, 0.06, 810);
    };
    if (audio.state === 'running') click();
    else void audio.resume().then(click, () => {});
  }

  function stop() {
    if (!enabled || context?.state !== 'running') return;
    const at = context.currentTime;
    tone('triangle', at, 235, 0.032, 0.19, 105);
    tone('sine', at, 1470, 0.021, 0.11, 950);
  }

  function win() {
    if (!enabled || context?.state !== 'running') return;
    const at = context.currentTime + 0.035;
    tone('triangle', at, 659.25, 0.084, 0.18);
    tone('triangle', at + 0.047, 830.61, 0.094, 0.15);
    tone('triangle', at + 0.094, 987.77, 0.135, 0.16);
  }

  function blast() {
    if (!enabled || context?.state !== 'running') return;
    const at = context.currentTime;
    tone('triangle', at, 153, 0.16, 0.28, 47);
    tone('sine', at, 82, 0.21, 0.17, 42);
    tone('triangle', at + 0.045, 620, 0.12, 0.075, 205);
    tone('sine', at + 0.18, 392, 0.12, 0.13);
    tone('triangle', at + 0.23, 587.33, 0.14, 0.1);
  }

  function setEnabled(next: boolean) {
    if (next === enabled) return;
    enabled = next;
    if (!context || !master) return;

    const at = context.currentTime;
    master.gain.setValueAtTime(enabled ? MASTER_VOLUME : 0, at);
    if (enabled) return;

    // Discard pending starts and chime notes so they stay silent after unmuting.
    startRequest++;
    for (const oscillator of active) oscillator.stop(at);
    active.clear();
  }

  return { start, stop, win, blast, setEnabled };
}
