// ------------------------------------------------------------
// Aim-line tick sound. Procedural Web Audio only. It observes the drawn active
// line and never changes gate decisions, line state, scoring, or timing.
// ------------------------------------------------------------
const SOUND_TICK_FILTER_Q = 4;
const SOUND_TICK_LEVEL_JITTER = 0.1;
const SOUND_TICK_NOISE_SECONDS = 0.06;
const SOUND_TICK_MAX_LOOKAHEAD_SECONDS = 0.08; // ticks that would play later than this are dropped, never queued.
const SOUND_TICK_LEAD_SECONDS = 0.01; // small headroom so a tick is never scheduled in the audio past.
let audioNextTickTime = 0;
let audioClockOffset = -Infinity;
let audioContext = null;
let audioMasterGain = null;
let audioTickNoise = null;
let audioUnavailable = false;

function createAudioTickNoiseBuffer(context) {
  const length = Math.max(1, Math.floor(context.sampleRate * SOUND_TICK_NOISE_SECONDS));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
  return buffer;
}

// Creates the audio context and the master gain once (plan 049: also called at page load, not started).
// Does not resume the context; the first click does that in ensureAudio().
function createAudioGraph() {
  if (audioContext) return audioContext;
  try {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
    audioMasterGain = audioContext.createGain();
    audioMasterGain.connect(audioContext.destination);
  } catch (error) {
    audioUnavailable = true;
    audioContext = null;
    audioMasterGain = null;
    return null;
  }
  return audioContext;
}

function ensureAudio() {
  if (audioUnavailable || !CONFIG.soundEnabled) return null;

  if (!createAudioGraph()) return null;
  if (!audioTickNoise) audioTickNoise = createAudioTickNoiseBuffer(audioContext);
  // The hit is normally loaded at page load (startLoadingSound); this is the fallback when sound was off then.
  if (!orchHitBufferRequested) loadOrchHitBuffer(audioContext);

  if (audioContext.state === "suspended" && !gamePaused) {
    const resumed = audioContext.resume();
    if (resumed && typeof resumed.catch === "function") resumed.catch(() => {});
  }
  return audioContext;
}

// AudioContext.currentTime only advances in audio-block steps (often 10-20 ms),
// so scheduling straight from it makes evenly spaced ticks land unevenly. This
// follows the high-resolution clock instead, locked to the freshest audio time
// seen, so ticks keep their real spacing.
function audioClockNow() {
  const perfSeconds = performance.now() / 1000;
  audioClockOffset = Math.max(audioClockOffset, audioContext.currentTime - perfSeconds);
  return perfSeconds + audioClockOffset;
}

function playAimLineTick(startTime) {
  const context = audioContext;
  if (!context || !audioMasterGain || !audioTickNoise) return;

  const pitchVariation = clamp(Number(CONFIG.soundTickPitchVariation) || 0, 0, 0.9);
  const pitchSpread = 1 + (Math.random() * 2 - 1) * pitchVariation;
  const levelSpread = 1 + (Math.random() * 2 - 1) * SOUND_TICK_LEVEL_JITTER;
  const peak = clamp(Number(CONFIG.soundVolume) || 0, 0, 1) * levelSpread;
  const decaySeconds = positiveNumber(CONFIG.soundTickDecayMs, 22, 2) / 1000;
  const start = Math.max(startTime, context.currentTime);

  const source = context.createBufferSource();
  source.buffer = audioTickNoise;

  const filter = context.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = positiveNumber(CONFIG.soundTickPitchHz, 2400, 100) * pitchSpread;
  filter.Q.value = SOUND_TICK_FILTER_Q;

  const envelope = context.createGain();
  envelope.gain.setValueAtTime(peak, start);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + decaySeconds);

  source.connect(filter);
  filter.connect(envelope);
  envelope.connect(audioMasterGain);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    envelope.disconnect();
  };
  source.start(start);
  source.stop(start + decaySeconds + 0.01);
}

// The correct-click sound (plan 058): a light low "thud" made of noise. One layer of the shared noise buffer goes through
// two low-pass filters in series (nothing bright is left) with a 1.5 ms soft attack, so it blends with the real mouse
// click instead of adding a second high click on top. Fixed pitch unless soundClickPitchVariation is set (default 0). It is scheduled just ahead of
// the audio clock (plan 057) so a lagging currentTime can never make it silent.
function playCorrectClickSound() {
  if (!CONFIG.soundEnabled) return;
  const context = ensureAudio();
  if (!context || !audioMasterGain || !audioTickNoise) return;
  const peak = clamp(Number(CONFIG.soundClickVolume) || 0, 0, 1);
  if (peak <= 0) return;
  // The shared noise buffer is 60 ms long: soft attack (1.5 ms) plus decay must stay inside it, so the decay is at most 50 ms.
  const attackSeconds = 0.0015;
  const decaySeconds = Math.min(positiveNumber(CONFIG.soundClickDecayMs, 24, 2), 50) / 1000;
  const pitchVariation = clamp(Number(CONFIG.soundClickPitchVariation) || 0, 0, 0.9);
  const pitchSpread = 1 + (Math.random() * 2 - 1) * pitchVariation;
  const cutoffHz = positiveNumber(CONFIG.soundClickPitchHz, 800, 100) * pitchSpread;
  // Never in the audio past (plan 057): currentTime can lag the audio that is being rendered, which would skip the
  // short envelopes and make the click silent. Same clock and headroom as the aim-line tick.
  const start = Math.max(audioClockNow(), context.currentTime) + SOUND_TICK_LEAD_SECONDS;

  const source = context.createBufferSource();
  source.buffer = audioTickNoise;
  const lowPassA = context.createBiquadFilter();
  lowPassA.type = "lowpass";
  lowPassA.frequency.value = cutoffHz;
  lowPassA.Q.value = 0.7;
  const lowPassB = context.createBiquadFilter();
  lowPassB.type = "lowpass";
  lowPassB.frequency.value = cutoffHz;
  lowPassB.Q.value = 0.7;
  const envelope = context.createGain();
  envelope.gain.setValueAtTime(0.0001, start);
  envelope.gain.linearRampToValueAtTime(peak, start + attackSeconds);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + attackSeconds + decaySeconds);
  source.connect(lowPassA);
  lowPassA.connect(lowPassB);
  lowPassB.connect(envelope);
  envelope.connect(audioMasterGain);
  source.onended = () => {
    source.disconnect();
    lowPassA.disconnect();
    lowPassB.disconnect();
    envelope.disconnect();
  };
  source.start(start);
  source.stop(start + attackSeconds + decaySeconds + 0.01);
}

// One orchestra hit from assets/audio. The mp3 is shipped inside
// assets/audio/orch-hit-worth-pulse.js as base64 and loaded with a script tag, so it
// also loads when index.html is opened from disk (file://), where fetch is blocked.
// The rise is a pitch shift that keeps the length (orchHitShiftChannel), rendered once
// per pitch and cached.
const ORCH_HIT_SOUND_SCRIPT = "assets/audio/orch-hit-worth-pulse.js";
let orchHitStep = 0;
let orchHitLastPlayedAt = -Infinity; // gameNow() of the last hit that played (plan 044)
let orchHitBuffer = null;
let orchHitBufferRequested = false;
const orchHitPitchCache = new Map();

function base64ToArrayBuffer(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

// done (optional) is called once: when the pitches are cached, or at once if the decode fails (plan 049).
function loadOrchHitBuffer(context, done) {
  if (orchHitBufferRequested) return;
  orchHitBufferRequested = true;
  const script = document.createElement("script");
  script.src = ORCH_HIT_SOUND_SCRIPT;
  script.onload = () => {
    context.decodeAudioData(base64ToArrayBuffer(window.ORCH_HIT_MP3_BASE64 || ""))
      .then((buffer) => {
        orchHitBuffer = buffer;
        warmOrchHitPitches(context, done);
      })
      .catch(() => {
        // Without the sound the hit is silent; the game runs unchanged.
        if (done) done();
      });
  };
  document.head.appendChild(script);
}

// Renders the pitches a chain will reach (plan 045) in budgeted slices (plan 049), in chain order, so a worth
// pulse finds its pitch already cached. The list uses the same formula as the line-end code, with duplicates removed.
function warmOrchHitPitches(context, done) {
  const startSemitones = Number(CONFIG.orchHitStartSemitones) || 0;
  const stepSemitones = positiveNumber(CONFIG.orchHitStepSemitones, 1, 0);
  const maxSemitones = positiveNumber(CONFIG.orchHitMaxSemitones, 24, 0);
  const list = [];
  for (let k = 0; ; k += 1) {
    const rise = Math.min(k * stepSemitones, maxSemitones);
    const pitch = startSemitones + rise;
    if (!list.includes(pitch)) list.push(pitch);
    if (rise >= maxSemitones || stepSemitones <= 0) break;
  }
  const warm = { context, list, index: 0, current: null, done: done || null };
  requestAnimationFrame(() => runOrchHitWarmSlice(warm));
}

// Runs the warm-up queue for up to ORCH_HIT_SLICE_MS, then waits for the next animation frame. A pitch is rendered
// one channel at a time, in frame slices. A pitch already in the cache is skipped.
function runOrchHitWarmSlice(warm) {
  const deadline = performance.now() + ORCH_HIT_SLICE_MS;
  const channels = orchHitBuffer.numberOfChannels;
  for (;;) {
    if (!warm.current) {
      if (warm.index >= warm.list.length) {
        if (warm.done) warm.done();
        return;
      }
      const pitch = warm.list[warm.index];
      warm.index += 1;
      if (orchHitPitchCache.has(pitch)) continue;
      const ratio = Math.pow(2, pitch / 12);
      warm.current = {
        pitch,
        ratio,
        channel: 0,
        buffer: warm.context.createBuffer(channels, orchHitBuffer.length, orchHitBuffer.sampleRate),
        job: new OrchHitShiftJob(orchHitBuffer.getChannelData(0), ratio),
      };
    }
    const current = warm.current;
    if (current.job.step(ORCH_HIT_FRAMES_PER_SLICE)) {
      current.buffer.copyToChannel(current.job.output(), current.channel);
      current.channel += 1;
      if (current.channel >= channels) {
        if (!orchHitPitchCache.has(current.pitch)) orchHitPitchCache.set(current.pitch, current.buffer);
        warm.current = null;
      } else {
        current.job = new OrchHitShiftJob(orchHitBuffer.getChannelData(current.channel), current.ratio);
      }
    }
    if (performance.now() >= deadline) break;
  }
  requestAnimationFrame(() => runOrchHitWarmSlice(warm));
}

// Phase-vocoder pitch shift. It moves the spectrum by ratio and keeps the length,
// so a lower or higher hit lasts as long as the original sample.
const ORCH_HIT_FFT_SIZE = 2048;
const ORCH_HIT_HOP = 512;
const ORCH_HIT_FRAMES_PER_SLICE = 16; // STFT frames per OrchHitShiftJob.step() call during the warm-up (plan 049)
const ORCH_HIT_SLICE_MS = 12; // time budget per animation frame for the pitch warm-up (plan 049)

function createOrchHitTables() {
  const n = ORCH_HIT_FFT_SIZE;
  const cosTable = new Float64Array(n / 2);
  const sinTable = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i += 1) {
    cosTable[i] = Math.cos((2 * Math.PI * i) / n);
    sinTable[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const bits = Math.log2(n);
  const bitReverse = new Uint32Array(n);
  for (let i = 0; i < n; i += 1) {
    let reversed = 0;
    for (let b = 0; b < bits; b += 1) reversed |= ((i >> b) & 1) << (bits - 1 - b);
    bitReverse[i] = reversed;
  }
  const hann = new Float64Array(n);
  for (let i = 0; i < n; i += 1) hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
  return { cosTable, sinTable, bitReverse, hann };
}

const ORCH_HIT_TABLES = createOrchHitTables();

// In-place radix-2 FFT of size ORCH_HIT_FFT_SIZE. The inverse includes the 1/N scale.
function orchHitFft(re, im, inverse) {
  const n = ORCH_HIT_FFT_SIZE;
  const { cosTable, sinTable, bitReverse } = ORCH_HIT_TABLES;
  for (let i = 0; i < n; i += 1) {
    const j = bitReverse[i];
    if (j > i) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  const sign = inverse ? 1 : -1;
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2;
    const step = n / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < half; k += 1) {
        const wr = cosTable[k * step];
        const wi = sign * sinTable[k * step];
        const a = start + k;
        const b = a + half;
        const tr = re[b] * wr - im[b] * wi;
        const ti = re[b] * wi + im[b] * wr;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i += 1) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

// One channel's phase-vocoder shift as a resumable job (plan 049). The math and the order of the operations are the
// same as the one-call version it replaces, so the output is identical. step() runs STFT frames in order; output()
// is read once step() has returned true.
class OrchHitShiftJob {
  constructor(input, ratio) {
    const n = ORCH_HIT_FFT_SIZE;
    const half = n / 2;
    this.input = input;
    this.ratio = ratio;
    this.length = input.length;
    this.sum = new Float64Array(this.length);
    this.weight = new Float64Array(this.length);
    this.expected = new Float64Array(half + 1);
    for (let b = 0; b <= half; b += 1) this.expected[b] = (2 * Math.PI * b * ORCH_HIT_HOP) / n;
    this.lastPhase = new Float64Array(half + 1);
    this.synPhase = new Float64Array(half + 1);
    this.synMag = new Float64Array(half + 1);
    this.synFreq = new Float64Array(half + 1);
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
    this.frames = Math.ceil((this.length + n) / ORCH_HIT_HOP) + 1;
    this.m = 0;
  }

  // Runs up to frameLimit frames. Returns true when all frames are done.
  step(frameLimit) {
    let count = 0;
    while (this.m < this.frames && count < frameLimit) {
      this.frame(this.m);
      this.m += 1;
      count += 1;
    }
    return this.m >= this.frames;
  }

  frame(m) {
    const n = ORCH_HIT_FFT_SIZE;
    const hop = ORCH_HIT_HOP;
    const half = n / 2;
    const { hann } = ORCH_HIT_TABLES;
    const { input, ratio, length, sum, weight, expected, lastPhase, synPhase, synMag, synFreq, re, im } = this;

    const start = m * hop - n;
    for (let k = 0; k < n; k += 1) {
      const index = start + k;
      re[k] = index >= 0 && index < length ? input[index] * hann[k] : 0;
      im[k] = 0;
    }
    orchHitFft(re, im, false);

    for (let j = 0; j <= half; j += 1) {
      synMag[j] = 0;
      synFreq[j] = expected[j];
    }
    for (let b = 0; b <= half; b += 1) {
      const mag = Math.hypot(re[b], im[b]);
      const phase = Math.atan2(im[b], re[b]);
      if (m === 0) synPhase[b] = phase;
      let delta = phase - lastPhase[b] - expected[b];
      delta -= 2 * Math.PI * Math.round(delta / (2 * Math.PI));
      lastPhase[b] = phase;
      const target = Math.round(b * ratio);
      if (target <= half && mag > synMag[target]) {
        synMag[target] = mag;
        synFreq[target] = (expected[b] + delta) * ratio;
      }
    }

    for (let j = 0; j <= half; j += 1) {
      if (m > 0) synPhase[j] += synFreq[j];
      re[j] = synMag[j] * Math.cos(synPhase[j]);
      im[j] = synMag[j] * Math.sin(synPhase[j]);
    }
    im[0] = 0;
    im[half] = 0;
    for (let j = 1; j < half; j += 1) {
      re[n - j] = re[j];
      im[n - j] = -im[j];
    }
    orchHitFft(re, im, true);

    for (let k = 0; k < n; k += 1) {
      const index = start + k;
      if (index < 0 || index >= length) continue;
      sum[index] += re[k] * hann[k];
      weight[index] += hann[k] * hann[k];
    }
  }

  output() {
    const output = new Float32Array(this.length);
    for (let i = 0; i < this.length; i += 1) {
      output[i] = this.weight[i] > 1e-9 ? this.sum[i] / this.weight[i] : 0;
    }
    return output;
  }
}

// Runs the whole job in one call (used by getOrchHitBuffer for a pitch not yet cached).
function orchHitShiftChannel(input, ratio) {
  const job = new OrchHitShiftJob(input, ratio);
  while (!job.step(ORCH_HIT_FRAMES_PER_SLICE)) {
    // keep stepping until every frame is done
  }
  return job.output();
}

function getOrchHitBuffer(context, semitones) {
  const cached = orchHitPitchCache.get(semitones);
  if (cached) return cached;
  const ratio = Math.pow(2, semitones / 12);
  const buffer = context.createBuffer(
    orchHitBuffer.numberOfChannels,
    orchHitBuffer.length,
    orchHitBuffer.sampleRate
  );
  for (let c = 0; c < orchHitBuffer.numberOfChannels; c += 1) {
    buffer.copyToChannel(orchHitShiftChannel(orchHitBuffer.getChannelData(c), ratio), c);
  }
  orchHitPitchCache.set(semitones, buffer);
  return buffer;
}

function playOrchHit(semitones) {
  const context = ensureAudio();
  if (!context || !audioMasterGain || !orchHitBuffer) return;
  const volume = clamp(Number(CONFIG.orchHitVolume) || 0, 0, 1);
  if (volume <= 0) return;

  const source = context.createBufferSource();
  source.buffer = getOrchHitBuffer(context, semitones);
  const gain = context.createGain();
  gain.gain.value = volume;
  source.connect(gain);
  gain.connect(audioMasterGain);
  source.onended = () => {
    source.disconnect();
    gain.disconnect();
  };
  source.start(context.currentTime);
}

// Places one tick on the audio timeline. Never closer than soundTickMinGapMs to
// the previous tick, and dropped (not queued) if it would play past the lookahead.
function scheduleAimLineTick(start) {
  const minGapSeconds = positiveNumber(CONFIG.soundTickMinGapMs, 20, 1) / 1000;
  const scheduled = Math.max(start, audioNextTickTime + minGapSeconds);
  if (scheduled > audioClockNow() + SOUND_TICK_LEAD_SECONDS + SOUND_TICK_MAX_LOOKAHEAD_SECONDS) return;
  audioNextTickTime = scheduled;
  playAimLineTick(scheduled);
}

// Rate-driven ticker: the smoothed drawn-line speed sets how often ticks occur,
// and a phase accumulator places them evenly. Distance crossings are not used.
function playAimLineTicks() {
  if (!CONFIG.soundEnabled || !CONFIG.straightLineEnabled) return;
  if (lineState !== LINE_STATE.TRACKING && lineState !== LINE_STATE.LANDED) return;
  if (!hasStraightLineGeometry()) return;

  const lineLength = Math.hypot(lineEndYaw - lineStartYaw, lineEndPitch - lineStartPitch);
  const now = performance.now();

  // First call for a stroke plays one reveal tick. The length that appeared with
  // the line is not replayed, and speed is measured from the next call on.
  if (lineTickLastTime === 0) {
    lineTickLastLength = lineLength;
    lineTickLastTime = now;
    lineTickSpeed = -1;
    lineTickPhase = 0;
    if (!ensureAudio()) return;
    scheduleAimLineTick(audioClockNow() + SOUND_TICK_LEAD_SECONDS);
    return;
  }

  const dtMs = clamp(now - lineTickLastTime, 4, 50);
  const growth = Math.max(0, lineLength - lineTickLastLength);
  const rawSpeed = growth / (dtMs / 1000);
  lineTickLastLength = lineLength;
  lineTickLastTime = now;

  if (lineTickSpeed < 0) {
    lineTickSpeed = rawSpeed;
  } else {
    const smoothingMs = positiveNumber(CONFIG.soundTickSpeedSmoothingMs, 60, 1);
    const blend = 1 - Math.exp(-dtMs / smoothingMs);
    lineTickSpeed += (rawSpeed - lineTickSpeed) * blend;
  }

  // Slow tail: below the cutoff the line is silent and the phase restarts.
  const minSpeedValue = Number(CONFIG.soundTickMinSpeedDegPerSec);
  const minSpeed = Number.isFinite(minSpeedValue) && minSpeedValue >= 0 ? minSpeedValue : 20;
  if (lineTickSpeed < minSpeed) {
    lineTickPhase = 0;
    return;
  }

  const spacing = positiveNumber(CONFIG.soundTickSpacingDegrees, 3, 0.1);
  const minGapMs = positiveNumber(CONFIG.soundTickMinGapMs, 20, 1);
  const rate = Math.min(lineTickSpeed / spacing, 1000 / minGapMs);
  const phaseStart = lineTickPhase;
  lineTickPhase += rate * dtMs / 1000;
  if (lineTickPhase < 1) return;

  if (!ensureAudio()) return;

  // Each tick sits where the phase crossed a whole number inside this frame, so
  // ticks are evenly spaced at the current rate (one frame of latency).
  const base = audioClockNow() + SOUND_TICK_LEAD_SECONDS;
  let k = 1;
  while (lineTickPhase >= 1) {
    lineTickPhase -= 1;
    const offsetSeconds = (k - phaseStart) / rate;
    scheduleAimLineTick(base + offsetSeconds);
    k += 1;
  }
}

