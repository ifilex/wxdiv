var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server.ts
var import_express = __toESM(require("express"), 1);
var import_http = __toESM(require("http"), 1);
var import_node_fs3 = __toESM(require("node:fs"), 1);
var import_path = __toESM(require("path"), 1);
var import_vite = require("vite");
var import_genai2 = require("@google/genai");
var import_dotenv = __toESM(require("dotenv"), 1);

// src/engine/sound.ts
var SoundEngine = class {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.soundCache = /* @__PURE__ */ new Map();
    this.customSounds = /* @__PURE__ */ new Map();
    this.pcmBuffers = /* @__PURE__ */ new Map();
    this.pendingWavBytes = /* @__PURE__ */ new Map();
    this.activeChannels = /* @__PURE__ */ new Map();
    this.nextChannelId = 1;
    this.isMuted = false;
    this.masterVolume = 1;
    this.registerDefaults();
  }
  initCtx() {
    try {
      if (!this.ctx && typeof window !== "undefined") {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
          this.masterGain = this.ctx.createGain();
          this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
          this.masterGain.connect(this.ctx.destination);
        }
      }
      if (this.ctx && this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {
        });
      }
    } catch {
      this.ctx = null;
      this.masterGain = null;
    }
  }
  setMasterVolume(vol) {
    this.masterVolume = Math.max(0, Math.min(1, vol / 100));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(this.masterVolume, this.ctx.currentTime);
    }
  }
  registerDefaults() {
    this.soundCache.set(1, (vol = 1, pitch = 1, ch = 0) => this.playLaser(vol, pitch, ch));
    this.soundCache.set(2, (vol = 1, pitch = 1, ch = 0) => this.playExplosion(vol, pitch, ch));
    this.soundCache.set(3, (vol = 1, pitch = 1, ch = 0) => this.playHit(vol, pitch, ch));
    this.soundCache.set(4, (vol = 1, pitch = 1, ch = 0) => this.playCoin(vol, pitch, ch));
    this.soundCache.set(5, (vol = 1, pitch = 1, ch = 0) => this.playJump(vol, pitch, ch));
    this.soundCache.set(6, (vol = 1, pitch = 1, ch = 0) => this.playPowerup(vol, pitch, ch));
    this.soundCache.set(7, (vol = 1, pitch = 1, ch = 0) => this.playBlip(vol, pitch, ch));
    this.soundCache.set(8, (vol = 1, pitch = 1, ch = 0) => this.playDoor(vol, pitch, ch));
    this.soundCache.set(9, (vol = 1, pitch = 1, ch = 0) => this.playSwitch(vol, pitch, ch));
    this.soundCache.set(10, (vol = 1, pitch = 1, ch = 0) => this.playAmmo(vol, pitch, ch));
    this.soundCache.set(11, (vol = 1, pitch = 1, ch = 0) => this.playMedikit(vol, pitch, ch));
    this.soundCache.set(12, (vol = 1, pitch = 1, ch = 0) => this.playKey(vol, pitch, ch));
    this.soundCache.set(
      13,
      (vol = 1, pitch = 1, ch = 0) => this.playMusicVoice(440 * pitch, 0.16, "square", vol * 0.22, ch, 13)
    );
    this.soundCache.set(
      14,
      (vol = 1, pitch = 1, ch = 0) => this.playMusicVoice(220 * pitch, 0.22, "triangle", vol * 0.34, ch, 14)
    );
    this.soundCache.set(
      15,
      (vol = 1, pitch = 1, ch = 0) => this.playMusicVoice(440 * pitch, 0.24, "sine", vol * 0.26, ch, 15)
    );
    this.soundCache.set(
      16,
      (vol = 1, pitch = 1, ch = 0) => this.playPercTick(vol * 0.24, pitch, ch)
    );
  }
  registerCustomSound(sound) {
    this.customSounds.set(sound.id, sound);
    this.soundCache.set(sound.id, (vol = 1, pitch = 1, ch = 0) => {
      return this.playCustomSound({
        ...sound,
        volume: sound.volume * vol,
        frequency: sound.frequency * pitch
      }, ch);
    });
  }
  registerPcmWavSound(id, name, wavBytes, dataUri) {
    this.pcmBuffers.delete(id);
    this.pendingWavBytes.set(id, wavBytes);
    this.customSounds.set(id, {
      id,
      name,
      waveform: "noise",
      attack: 0.01,
      decay: 0.1,
      sustain: 0.1,
      release: 0.05,
      frequency: 256,
      pitchSlide: 0,
      vibratoDepth: 0,
      vibratoSpeed: 0,
      volume: 1,
      dataUri
    });
    this.soundCache.set(id, (vol = 1, pitch = 1, ch = 0) => {
      return this.playPcmSound(id, vol, pitch, ch);
    });
  }
  playPcmSound(id, vol = 1, pitch = 1, channelId = 0) {
    this.initCtx();
    if (!this.ctx || this.isMuted) return;
    const triggerBuffer = (audioBuf) => {
      const ctx = this.ctx;
      const source = ctx.createBufferSource();
      source.buffer = audioBuf;
      source.playbackRate.setValueAtTime(Math.max(0.25, Math.min(4, pitch || 1)), ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(Math.max(0, Math.min(1, vol)), ctx.currentTime);
      source.connect(gain);
      gain.connect(this.masterGain || ctx.destination);
      source.start(ctx.currentTime);
      return {
        id: channelId,
        soundId: id,
        gainNode: gain,
        sourceNode: source,
        baseFrequency: 256,
        startTime: ctx.currentTime,
        duration: audioBuf.duration / Math.max(0.25, pitch || 1)
      };
    };
    const cached = this.pcmBuffers.get(id);
    if (cached) {
      return triggerBuffer(cached);
    }
    const rawBytes = this.pendingWavBytes.get(id);
    if (!rawBytes) return;
    const copy = rawBytes.slice().buffer;
    this.ctx.decodeAudioData(
      copy,
      (decoded) => {
        this.pcmBuffers.set(id, decoded);
        triggerBuffer(decoded);
      },
      () => {
        this.playBlip(vol, pitch, channelId);
      }
    );
  }
  getCustomSounds() {
    return Array.from(this.customSounds.values());
  }
  /**
   * Plays sound and returns unique positive channel ID (DIV Games Studio sound() return value)
   */
  playSound(id, volume = 100, frequency = 256) {
    if (this.isMuted) return 0;
    try {
      this.initCtx();
      if (!this.ctx) return 0;
      const channelId = this.nextChannelId++;
      const normalizedVol = Math.max(0, Math.min(1, volume / 100));
      const normalizedPitch = Math.max(0.2, Math.min(4, frequency / 256));
      const synth = this.soundCache.get(id);
      let channel;
      if (synth) {
        channel = synth(normalizedVol, normalizedPitch, channelId);
      } else {
        channel = this.playTone(440 * normalizedPitch, 0.12, "square", normalizedVol, channelId);
      }
      if (channel) {
        this.activeChannels.set(channelId, channel);
        setTimeout(() => {
          this.activeChannels.delete(channelId);
        }, (channel.duration + 0.1) * 1e3);
      }
      return channelId;
    } catch {
      return 0;
    }
  }
  /**
   * Stops a specific sound channel or all channels (DIV stop_sound)
   */
  stopSound(channelId) {
    this.initCtx();
    if (!this.ctx) return;
    if (channelId && channelId > 0) {
      const ch = this.activeChannels.get(channelId);
      if (ch) {
        try {
          ch.gainNode.gain.setValueAtTime(1e-4, this.ctx.currentTime);
          if (ch.oscillator) ch.oscillator.stop(this.ctx.currentTime + 0.01);
          if (ch.sourceNode) ch.sourceNode.stop(this.ctx.currentTime + 0.01);
        } catch (e) {
        }
        this.activeChannels.delete(channelId);
      }
    } else {
      this.activeChannels.forEach((ch) => {
        try {
          ch.gainNode.gain.setValueAtTime(1e-4, this.ctx.currentTime);
          if (ch.oscillator) ch.oscillator.stop(this.ctx.currentTime + 0.01);
          if (ch.sourceNode) ch.sourceNode.stop(this.ctx.currentTime + 0.01);
        } catch (e) {
        }
      });
      this.activeChannels.clear();
    }
  }
  stopAll() {
    this.stopSound();
  }
  /**
   * Modifies volume and frequency of an active sound channel in real time (DIV change_sound)
   */
  changeSound(channelId, volume, frequency) {
    if (!channelId || channelId <= 0) return;
    this.initCtx();
    if (!this.ctx) return;
    const ch = this.activeChannels.get(channelId);
    if (!ch) return;
    const t = this.ctx.currentTime;
    const normalizedVol = Math.max(0, Math.min(1, volume / 100));
    ch.gainNode.gain.setValueAtTime(normalizedVol, t);
    if (frequency !== void 0 && ch.oscillator) {
      const normalizedPitch = Math.max(0.2, Math.min(4, frequency / 256));
      ch.oscillator.frequency.setValueAtTime(ch.baseFrequency * normalizedPitch, t);
    }
  }
  /**
   * Checks if a sound channel is currently playing (DIV is_playing_sound)
   */
  isPlayingSound(channelId) {
    return this.activeChannels.has(channelId);
  }
  /**
   * Fades sound channel volume gradually (DIV fade_sound)
   */
  fadeSound(channelId, targetVolume, speed = 10) {
    if (!channelId || channelId <= 0) return;
    this.initCtx();
    if (!this.ctx) return;
    const ch = this.activeChannels.get(channelId);
    if (!ch) return;
    const t = this.ctx.currentTime;
    const duration = Math.max(0.05, 1 / Math.max(1, speed));
    const normalizedVol = Math.max(0, Math.min(1, targetVolume / 100));
    ch.gainNode.gain.linearRampToValueAtTime(normalizedVol, t + duration);
  }
  playLaser(vol = 0.5, pitch = 1, channelId = 0) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(880 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(110 * pitch, t + 0.15);
    gain.gain.setValueAtTime(0.3 * vol, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
    return {
      id: channelId,
      soundId: 1,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: 880,
      startTime: t,
      duration: 0.15
    };
  }
  playExplosion(vol = 0.6, pitch = 1, channelId = 0) {
    this.initCtx();
    if (!this.ctx) return;
    const bufferSize = this.ctx.sampleRate * 0.35;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(800 * pitch, this.ctx.currentTime);
    filter.frequency.linearRampToValueAtTime(50 * pitch, this.ctx.currentTime + 0.35);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4 * vol, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + 0.35);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    noise.start();
    return {
      id: channelId,
      soundId: 2,
      gainNode: gain,
      sourceNode: noise,
      baseFrequency: 800,
      startTime: this.ctx.currentTime,
      duration: 0.35
    };
  }
  playHit(vol = 0.5, pitch = 1, channelId = 0) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(60 * pitch, t + 0.1);
    gain.gain.setValueAtTime(0.4 * vol, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
    return {
      id: channelId,
      soundId: 3,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: 240,
      startTime: t,
      duration: 0.1
    };
  }
  playCoin(vol = 0.5, pitch = 1, channelId = 0) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(987 * pitch, t);
    osc.frequency.setValueAtTime(1318 * pitch, t + 0.08);
    gain.gain.setValueAtTime(0.25 * vol, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.3);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.3);
    return {
      id: channelId,
      soundId: 4,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: 987,
      startTime: t,
      duration: 0.3
    };
  }
  playJump(vol = 0.4, pitch = 1, channelId = 0) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(150 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(600 * pitch, t + 0.15);
    gain.gain.setValueAtTime(0.25 * vol, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.15);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
    return {
      id: channelId,
      soundId: 5,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: 150,
      startTime: t,
      duration: 0.15
    };
  }
  playPowerup(vol = 0.5, pitch = 1, channelId = 0) {
    return this.playTone(659 * pitch, 0.25, "square", vol * 0.3, channelId);
  }
  playBlip(vol = 0.3, pitch = 1, channelId = 0) {
    return this.playTone(600 * pitch, 0.05, "sine", vol * 0.3, channelId);
  }
  // 3D Engine specific sounds
  playDoor(vol = 0.6, pitch = 1, channelId = 0) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(120 * pitch, t);
    osc.frequency.linearRampToValueAtTime(80 * pitch, t + 0.5);
    gain.gain.setValueAtTime(0.3 * vol, t);
    gain.gain.linearRampToValueAtTime(0.01, t + 0.5);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + 0.5);
    return {
      id: channelId,
      soundId: 8,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: 120,
      startTime: t,
      duration: 0.5
    };
  }
  playSwitch(vol = 0.5, pitch = 1, channelId = 0) {
    return this.playTone(750 * pitch, 0.06, "square", vol * 0.4, channelId);
  }
  playAmmo(vol = 0.4, pitch = 1, channelId = 0) {
    return this.playTone(600 * pitch, 0.12, "triangle", vol * 0.3, channelId);
  }
  playMedikit(vol = 0.5, pitch = 1, channelId = 0) {
    return this.playTone(659 * pitch, 0.25, "sine", vol * 0.35, channelId);
  }
  playKey(vol = 0.4, pitch = 1, channelId = 0) {
    return this.playTone(1200 * pitch, 0.15, "square", vol * 0.3, channelId);
  }
  /**
   * Plays a custom configured retro sound with ADSR envelope, pitch slide and filter
   */
  playCustomSound(params, channelId = 0) {
    this.initCtx();
    if (!this.ctx || this.isMuted) return;
    const t = this.ctx.currentTime;
    const duration = params.attack + params.decay + params.sustain + params.release;
    const totalDuration = Math.max(0.05, Math.min(3, duration));
    if (params.waveform === "noise") {
      const bufferSize = Math.floor(this.ctx.sampleRate * totalDuration);
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const gain2 = this.ctx.createGain();
      gain2.gain.setValueAtTime(0.01, t);
      gain2.gain.linearRampToValueAtTime(params.volume, t + params.attack);
      gain2.gain.linearRampToValueAtTime(params.volume * 0.7, t + params.attack + params.decay);
      gain2.gain.linearRampToValueAtTime(1e-3, t + totalDuration);
      if (params.filterCutoff) {
        const filter = this.ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(params.filterCutoff, t);
        noise.connect(filter);
        filter.connect(gain2);
      } else {
        noise.connect(gain2);
      }
      gain2.connect(this.masterGain || this.ctx.destination);
      noise.start(t);
      return {
        id: channelId,
        soundId: params.id,
        gainNode: gain2,
        sourceNode: noise,
        baseFrequency: 440,
        startTime: t,
        duration: totalDuration
      };
    }
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = params.waveform;
    const startFreq = Math.max(20, params.frequency);
    const endFreq = Math.max(20, startFreq + params.pitchSlide);
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + totalDuration);
    if (params.vibratoDepth > 0 && params.vibratoSpeed > 0) {
      const lfo = this.ctx.createOscillator();
      const lfoGain = this.ctx.createGain();
      lfo.frequency.setValueAtTime(params.vibratoSpeed, t);
      lfoGain.gain.setValueAtTime(params.vibratoDepth, t);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(t);
      lfo.stop(t + totalDuration);
    }
    gain.gain.setValueAtTime(1e-3, t);
    gain.gain.linearRampToValueAtTime(params.volume, t + params.attack);
    gain.gain.linearRampToValueAtTime(params.volume * 0.7, t + params.attack + params.decay);
    gain.gain.setValueAtTime(params.volume * 0.7, t + params.attack + params.decay + params.sustain);
    gain.gain.exponentialRampToValueAtTime(1e-4, t + totalDuration);
    if (params.filterCutoff && params.filterCutoff < 18e3) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(params.filterCutoff, t);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + totalDuration);
    return {
      id: channelId,
      soundId: params.id,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: params.frequency,
      startTime: t,
      duration: totalDuration
    };
  }
  /**
   * Generates a downloadable WAV Blob from sound parameters
   */
  generateWavBlob(params) {
    const sampleRate = 22050;
    const duration = Math.max(0.08, Math.min(3, params.attack + params.decay + params.sustain + params.release));
    const numSamples = Math.floor(sampleRate * duration);
    const buffer = new Int16Array(numSamples);
    let phase = 0;
    const startFreq = Math.max(20, params.frequency);
    const endFreq = Math.max(20, startFreq + params.pitchSlide);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const progress = i / numSamples;
      const currentFreq = startFreq + (endFreq - startFreq) * progress;
      const vib = params.vibratoDepth > 0 ? Math.sin(t * Math.PI * 2 * params.vibratoSpeed) * params.vibratoDepth : 0;
      phase += (currentFreq + vib) / sampleRate * Math.PI * 2;
      let sample = 0;
      if (params.waveform === "square") {
        sample = Math.sin(phase) >= 0 ? 0.75 : -0.75;
      } else if (params.waveform === "sawtooth") {
        sample = 2 * (phase / (Math.PI * 2) % 1) - 1;
      } else if (params.waveform === "triangle") {
        sample = Math.asin(Math.sin(phase)) * (2 / Math.PI);
      } else if (params.waveform === "noise") {
        sample = Math.random() * 2 - 1;
      } else {
        sample = Math.sin(phase);
      }
      let env = 0;
      if (t < params.attack) {
        env = t / Math.max(1e-3, params.attack);
      } else if (t < params.attack + params.decay) {
        const decayProgress = (t - params.attack) / Math.max(1e-3, params.decay);
        env = 1 - decayProgress * 0.3;
      } else if (t < params.attack + params.decay + params.sustain) {
        env = 0.7;
      } else {
        const relProgress = (t - params.attack - params.decay - params.sustain) / Math.max(1e-3, params.release);
        env = Math.max(0, 0.7 * (1 - relProgress));
      }
      const finalVal = Math.max(-32767, Math.min(32767, Math.floor(sample * env * params.volume * 28e3)));
      buffer[i] = finalVal;
    }
    const wavHeader = new ArrayBuffer(44);
    const view = new DataView(wavHeader);
    view.setUint32(0, 1380533830, false);
    view.setUint32(4, 36 + numSamples * 2, true);
    view.setUint32(8, 1463899717, false);
    view.setUint32(12, 1718449184, false);
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    view.setUint32(36, 1684108385, false);
    view.setUint32(40, numSamples * 2, true);
    return new Blob([wavHeader, buffer], { type: "audio/wav" });
  }
  playTone(freq, duration, type = "sine", vol = 0.3, channelId = 0) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.linearRampToValueAtTime(1e-3, t + duration);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
    return {
      id: channelId,
      soundId: 0,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: freq,
      startTime: t,
      duration
    };
  }
  playMusicVoice(freq, duration, type, vol, channelId, soundId) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const safeFreq = Math.max(40, Math.min(4e3, freq));
    const safeVol = Math.max(5e-3, Math.min(0.45, vol));
    osc.type = type;
    osc.frequency.setValueAtTime(safeFreq, t);
    gain.gain.setValueAtTime(1e-4, t);
    gain.gain.linearRampToValueAtTime(safeVol, t + 0.012);
    gain.gain.setValueAtTime(safeVol * 0.78, t + Math.max(0.03, duration * 0.45));
    gain.gain.exponentialRampToValueAtTime(1e-4, t + duration);
    osc.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    osc.start(t);
    osc.stop(t + duration + 0.01);
    return {
      id: channelId,
      soundId,
      gainNode: gain,
      oscillator: osc,
      baseFrequency: safeFreq,
      startTime: t,
      duration
    };
  }
  playPercTick(vol, pitch, channelId) {
    this.initCtx();
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const duration = 0.055;
    const bufferSize = Math.max(128, Math.floor(this.ctx.sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = pitch < 0.8 ? "lowpass" : "highpass";
    filter.frequency.setValueAtTime(pitch < 0.8 ? 320 : 2400 * pitch, t);
    const gain = this.ctx.createGain();
    const safeVol = Math.max(5e-3, Math.min(0.4, vol));
    gain.gain.setValueAtTime(safeVol, t);
    gain.gain.exponentialRampToValueAtTime(1e-4, t + duration);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain || this.ctx.destination);
    noise.start(t);
    return {
      id: channelId,
      soundId: 16,
      gainNode: gain,
      sourceNode: noise,
      baseFrequency: 1e3,
      startTime: t,
      duration
    };
  }
  /**
   * Plays a validated synthesizer tone using the shared WebAudio context & master gain.
   */
  playSynthTone(waveform, freqHz, durationMs, volNorm) {
    if (this.isMuted) return 0;
    try {
      this.initCtx();
      if (!this.ctx) return 0;
      const channelId = this.nextChannelId++;
      const safeVol = Math.max(5e-3, Math.min(0.65, Number.isFinite(volNorm) ? volNorm : 0.35));
      const safeFreq = Math.max(30, Math.min(4e3, Number.isFinite(freqHz) ? freqHz : 440));
      const durSec = Math.max(0.02, Math.min(2.5, (Number.isFinite(durationMs) ? durationMs : 180) / 1e3));
      let channel;
      if (waveform === "noise") {
        channel = this.playCustomSound(
          {
            id: 0,
            name: "synth_noise",
            waveform: "noise",
            attack: Math.min(0.02, durSec * 0.15),
            decay: Math.min(0.08, durSec * 0.3),
            sustain: Math.max(0.01, durSec * 0.35),
            release: Math.max(0.02, durSec * 0.2),
            frequency: safeFreq,
            pitchSlide: 0,
            vibratoDepth: 0,
            vibratoSpeed: 0,
            volume: safeVol,
            filterCutoff: Math.max(300, Math.min(12e3, safeFreq * 2))
          },
          channelId
        );
      } else {
        channel = this.playMusicVoice(safeFreq, durSec, waveform, safeVol, channelId, 13);
      }
      if (channel) {
        this.activeChannels.set(channelId, channel);
        setTimeout(() => {
          this.activeChannels.delete(channelId);
        }, (channel.duration + 0.1) * 1e3);
      }
      return channelId;
    } catch {
      return 0;
    }
  }
  /**
   * Plays procedural retro drum hits ("kick" | "snare" | "hihat")
   */
  playDrumHit(kind, volNorm) {
    if (this.isMuted) return 0;
    try {
      this.initCtx();
      if (!this.ctx) return 0;
      const channelId = this.nextChannelId++;
      const safeVol = Math.max(0.01, Math.min(0.75, Number.isFinite(volNorm) ? volNorm : 0.45));
      const t = this.ctx.currentTime;
      let channel;
      if (kind === "kick") {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(150, t);
        osc.frequency.exponentialRampToValueAtTime(42, t + 0.14);
        gain.gain.setValueAtTime(safeVol * 0.7, t);
        gain.gain.exponentialRampToValueAtTime(1e-3, t + 0.16);
        osc.connect(gain);
        gain.connect(this.masterGain || this.ctx.destination);
        osc.start(t);
        osc.stop(t + 0.17);
        channel = {
          id: channelId,
          soundId: 16,
          gainNode: gain,
          oscillator: osc,
          baseFrequency: 150,
          startTime: t,
          duration: 0.17
        };
      } else if (kind === "snare") {
        channel = this.playPercTick(safeVol * 0.55, 0.7, channelId);
      } else {
        channel = this.playPercTick(safeVol * 0.4, 1.35, channelId);
      }
      if (channel) {
        this.activeChannels.set(channelId, channel);
        setTimeout(() => {
          this.activeChannels.delete(channelId);
        }, (channel.duration + 0.1) * 1e3);
      }
      return channelId;
    } catch {
      return 0;
    }
  }
};
var soundEngine = new SoundEngine();

// src/engine/audioPrecodeLibrary.ts
var AUDIO_PRECODE_FUNCTION_SPECS = {
  play_music_loop: {
    name: "play_music_loop",
    minArgs: 0,
    maxArgs: 3,
    description: "Inicia un bucle musical chiptune por estilo o desde una URL de audio con volumen/BPM validados.",
    example: 'play_music_loop("arcade", 120, 65);',
    params: [
      {
        name: "estilo_o_url",
        type: "string_or_number",
        defaultValue: "arcade",
        allowedStrings: ["arcade", "adventure", "boss", "dungeon", "synthwave"],
        autoQuoteBareString: true
      },
      { name: "bpm_o_volumen", type: "number", defaultValue: 120, min: 0, max: 240 },
      { name: "volumen_o_rate", type: "number", defaultValue: 65, min: 0, max: 100 }
    ]
  },
  stop_music_loop: {
    name: "stop_music_loop",
    minArgs: 0,
    maxArgs: 0,
    description: "Detiene inmediatamente el bucle musical activo.",
    example: "stop_music_loop();",
    params: []
  },
  set_music_tempo: {
    name: "set_music_tempo",
    minArgs: 1,
    maxArgs: 1,
    description: "Ajusta el tempo en BPM (40..240) del bucle musical activo.",
    example: "set_music_tempo(140);",
    params: [{ name: "bpm", type: "number", required: true, defaultValue: 120, min: 40, max: 240 }]
  },
  is_music_loop_playing: {
    name: "is_music_loop_playing",
    minArgs: 0,
    maxArgs: 0,
    description: "Devuelve 1 si hay un bucle musical reproduci\xE9ndose o 0 si est\xE1 detenido.",
    example: "IF (is_music_loop_playing() == 1) ... END",
    params: []
  },
  sfx_explosion: {
    name: "sfx_explosion",
    minArgs: 0,
    maxArgs: 2,
    description: "Dispara un efecto de explosi\xF3n retro con volumen (0..100) y tono (32..1024).",
    example: "sfx_explosion(90, 256);",
    params: [
      { name: "volumen", type: "number", defaultValue: 90, min: 0, max: 100 },
      { name: "tono", type: "number", defaultValue: 256, min: 32, max: 1024 }
    ]
  },
  sfx_laser: {
    name: "sfx_laser",
    minArgs: 0,
    maxArgs: 2,
    description: "Dispara un efecto l\xE1ser arcade con par\xE1metros validados.",
    example: "sfx_laser(80, 320);",
    params: [
      { name: "volumen", type: "number", defaultValue: 80, min: 0, max: 100 },
      { name: "tono", type: "number", defaultValue: 256, min: 32, max: 1024 }
    ]
  },
  sfx_hit: {
    name: "sfx_hit",
    minArgs: 0,
    maxArgs: 2,
    description: "Dispara un efecto de impacto/da\xF1o validado.",
    example: "sfx_hit(85, 220);",
    params: [
      { name: "volumen", type: "number", defaultValue: 85, min: 0, max: 100 },
      { name: "tono", type: "number", defaultValue: 256, min: 32, max: 1024 }
    ]
  },
  sfx_coin: {
    name: "sfx_coin",
    minArgs: 0,
    maxArgs: 2,
    description: "Dispara un efecto cl\xE1sico de moneda o gema recolectada.",
    example: "sfx_coin(85, 256);",
    params: [
      { name: "volumen", type: "number", defaultValue: 85, min: 0, max: 100 },
      { name: "tono", type: "number", defaultValue: 256, min: 32, max: 1024 }
    ]
  },
  sfx_jump: {
    name: "sfx_jump",
    minArgs: 0,
    maxArgs: 2,
    description: "Dispara un efecto de salto arcade.",
    example: "sfx_jump(80, 256);",
    params: [
      { name: "volumen", type: "number", defaultValue: 80, min: 0, max: 100 },
      { name: "tono", type: "number", defaultValue: 256, min: 32, max: 1024 }
    ]
  },
  sfx_powerup: {
    name: "sfx_powerup",
    minArgs: 0,
    maxArgs: 2,
    description: "Dispara un efecto de mejora o power-up.",
    example: "sfx_powerup(85, 320);",
    params: [
      { name: "volumen", type: "number", defaultValue: 85, min: 0, max: 100 },
      { name: "tono", type: "number", defaultValue: 256, min: 32, max: 1024 }
    ]
  },
  sfx_blip: {
    name: "sfx_blip",
    minArgs: 0,
    maxArgs: 2,
    description: "Dispara un blip corto ideal para men\xFAs o di\xE1logos RPG.",
    example: "sfx_blip(65, 256);",
    params: [
      { name: "volumen", type: "number", defaultValue: 70, min: 0, max: 100 },
      { name: "tono", type: "number", defaultValue: 256, min: 32, max: 1024 }
    ]
  },
  sfx_synth: {
    name: "sfx_synth",
    minArgs: 0,
    maxArgs: 4,
    description: "Sintetiza un efecto WebAudio (freq Hz, duraci\xF3n en segundos o ms, onda y volumen).",
    example: "sfx_synth(440, 0.2);",
    params: [
      { name: "frecuencia_hz", type: "number", defaultValue: 440, min: 20, max: 4e3 },
      { name: "duracion", type: "number", defaultValue: 0.2, min: 0.015, max: 5e3 },
      {
        name: "onda",
        type: "string_or_number",
        defaultValue: "square",
        allowedStrings: ["square", "triangle", "sawtooth", "sine"],
        autoQuoteBareString: true
      },
      { name: "volumen", type: "number", defaultValue: 65, min: 0, max: 100 }
    ]
  },
  synth_tone: {
    name: "synth_tone",
    minArgs: 0,
    maxArgs: 4,
    description: "Sintetiza un tono b\xE1sico (square, triangle, sawtooth, sine, noise) con frecuencia en Hz y duraci\xF3n en ms.",
    example: 'synth_tone("square", 440, 180, 65);',
    params: [
      {
        name: "onda",
        type: "string_or_number",
        defaultValue: "square",
        allowedStrings: ["square", "triangle", "sawtooth", "sine", "noise"],
        autoQuoteBareString: true
      },
      { name: "frecuencia_hz", type: "number", defaultValue: 440, min: 30, max: 4e3 },
      { name: "duracion_ms", type: "number", defaultValue: 180, min: 20, max: 2500 },
      { name: "volumen", type: "number", defaultValue: 65, min: 0, max: 100 }
    ]
  },
  synth_note: {
    name: "synth_note",
    minArgs: 1,
    maxArgs: 4,
    description: 'Reproduce una nota musical ("A4", "C5"), nota MIDI (21..127) o tono DIV (256=440Hz).',
    example: 'synth_note("A4", "square", 65, 200);',
    params: [
      { name: "nota", type: "string_or_number", required: true, defaultValue: 256, autoQuoteBareString: true },
      {
        name: "onda",
        type: "string_or_number",
        defaultValue: "square",
        allowedStrings: ["square", "triangle", "sawtooth", "sine", "noise"],
        autoQuoteBareString: true
      },
      { name: "volumen", type: "number", defaultValue: 65, min: 0, max: 100 },
      { name: "duracion_ms", type: "number", defaultValue: 180, min: 20, max: 2500 }
    ]
  },
  synth_arpeggio: {
    name: "synth_arpeggio",
    minArgs: 1,
    maxArgs: 4,
    description: "Toca un paso de arpegio chiptune sobre una frecuencia base DIV o nota.",
    example: 'synth_arpeggio(256, paso, "square", 60);',
    params: [
      { name: "nota_base", type: "string_or_number", required: true, defaultValue: 256 },
      { name: "paso", type: "number", defaultValue: 0, min: 0, max: 4096 },
      {
        name: "onda",
        type: "string_or_number",
        defaultValue: "square",
        allowedStrings: ["square", "triangle", "sawtooth", "sine", "noise"],
        autoQuoteBareString: true
      },
      { name: "volumen", type: "number", defaultValue: 60, min: 0, max: 100 }
    ]
  },
  synth_drum: {
    name: "synth_drum",
    minArgs: 0,
    maxArgs: 2,
    description: 'Sintetiza percusi\xF3n retro ("kick", "snare", "hihat") con volumen validado.',
    example: 'synth_drum("kick", 80);',
    params: [
      {
        name: "tipo",
        type: "string_or_number",
        defaultValue: "kick",
        allowedStrings: ["kick", "snare", "hihat"],
        autoQuoteBareString: true
      },
      { name: "volumen", type: "number", defaultValue: 75, min: 0, max: 100 }
    ]
  },
  seq_create: {
    name: "seq_create",
    minArgs: 0,
    maxArgs: 2,
    description: "Crea un secuenciador por pasos (4..64 pasos) a un tempo BPM y devuelve su ID.",
    example: "seq_id = seq_create(16, 128);",
    params: [
      { name: "pasos", type: "number", defaultValue: 16, min: 4, max: 64 },
      { name: "bpm", type: "number", defaultValue: 120, min: 40, max: 240 }
    ]
  },
  seq_set_step: {
    name: "seq_set_step",
    minArgs: 3,
    maxArgs: 5,
    description: "Asigna nota, onda y volumen a un paso espec\xEDfico de un secuenciador creado.",
    example: 'seq_set_step(1, 0, "A4", "square", 65);',
    params: [
      { name: "seq_id", type: "number", required: true, defaultValue: 1, min: 1, max: 64 },
      { name: "paso", type: "number", required: true, defaultValue: 0, min: 0, max: 63 },
      { name: "nota", type: "string_or_number", required: true, defaultValue: 256, autoQuoteBareString: true },
      {
        name: "onda",
        type: "string_or_number",
        defaultValue: "square",
        allowedStrings: ["square", "triangle", "sawtooth", "sine", "noise"],
        autoQuoteBareString: true
      },
      { name: "volumen", type: "number", defaultValue: 65, min: 0, max: 100 }
    ]
  },
  seq_step: {
    name: "seq_step",
    minArgs: 1,
    maxArgs: 3,
    description: "Ejecuta manualmente un paso del secuenciador dentro de un LOOP DIV.",
    example: "seq_step(1, paso_actual, 70);",
    params: [
      { name: "seq_id", type: "number", required: true, defaultValue: 1, min: 1, max: 64 },
      { name: "paso", type: "number", defaultValue: 0, min: 0, max: 1e5 },
      { name: "volumen", type: "number", defaultValue: 65, min: 0, max: 100 }
    ]
  },
  seq_play_pattern: {
    name: "seq_play_pattern",
    minArgs: 1,
    maxArgs: 4,
    description: 'Reproduce un paso desde una cadena de patr\xF3n CSV (ej. "256,0,304,384" o "A4,0,C5,E5").',
    example: 'seq_play_pattern("256,0,304,384,342,0,228,192", paso, "square", 65);',
    params: [
      { name: "patron", type: "string", required: true, defaultValue: "256,0,304,384" },
      { name: "paso", type: "number", defaultValue: 0, min: 0, max: 1e5 },
      {
        name: "onda",
        type: "string_or_number",
        defaultValue: "square",
        allowedStrings: ["square", "triangle", "sawtooth", "sine", "noise"],
        autoQuoteBareString: true
      },
      { name: "volumen", type: "number", defaultValue: 65, min: 0, max: 100 }
    ]
  },
  seq_start: {
    name: "seq_start",
    minArgs: 0,
    maxArgs: 1,
    description: "Inicia la reproducci\xF3n autom\xE1tica en segundo plano de un secuenciador creado.",
    example: "seq_start(1);",
    params: [{ name: "seq_id", type: "number", defaultValue: 1, min: 1, max: 64 }]
  },
  seq_stop: {
    name: "seq_stop",
    minArgs: 0,
    maxArgs: 1,
    description: "Detiene un secuenciador por ID o todos si no se pasa argumento.",
    example: "seq_stop(1);",
    params: [{ name: "seq_id", type: "number", defaultValue: 0, min: 0, max: 64 }]
  }
};
var AUDIO_PRECODE_FUNCTION_NAMES = Object.keys(AUDIO_PRECODE_FUNCTION_SPECS);
var NOTE_SEMITONE_OFFSETS = {
  C: -9,
  "C#": -8,
  DB: -8,
  D: -7,
  "D#": -6,
  EB: -6,
  E: -5,
  F: -4,
  "F#": -3,
  GB: -3,
  G: -2,
  "G#": -1,
  AB: -1,
  A: 0,
  "A#": 1,
  BB: 1,
  B: 2
};
function clampNum(val, min, max, fallback) {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, num));
}
function sanitizeVolume(volume, fallback = 80) {
  return Math.round(clampNum(volume, 0, 100, fallback));
}
function sanitizePitch(pitch, fallback = 256) {
  return Math.round(clampNum(pitch, 32, 1024, fallback));
}
function sanitizeBpm(bpm, fallback = 120) {
  return Math.round(clampNum(bpm, 40, 240, fallback));
}
function sanitizeAudioLoopStyle(style) {
  if (typeof style === "number") {
    if (style === 2) return "adventure";
    if (style === 3) return "boss";
    if (style === 4) return "dungeon";
    if (style === 5) return "synthwave";
    return "arcade";
  }
  const s = String(style || "arcade").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (s === "2" || s.includes("advent") || s.includes("avent") || s.includes("rpg") || s.includes("chill")) {
    return "adventure";
  }
  if (s === "3" || s.includes("boss") || s.includes("jefe") || s.includes("accion") || s.includes("batalla")) {
    return "boss";
  }
  if (s === "4" || s.includes("dung") || s.includes("mazm") || s.includes("horror") || s.includes("terror")) {
    return "dungeon";
  }
  if (s === "5" || s.includes("synth") || s.includes("cyber") || s.includes("neon")) {
    return "synthwave";
  }
  return "arcade";
}
function sanitizeWaveform(waveform) {
  if (typeof waveform === "number") {
    const idx = Math.abs(Math.floor(waveform)) % 5;
    return ["square", "triangle", "sawtooth", "sine", "noise"][idx];
  }
  const w = String(waveform || "square").trim().toLowerCase();
  if (w === "triangle" || w === "tri" || w === "triangular" || w === "1") return "triangle";
  if (w === "sawtooth" || w === "saw" || w === "sierra" || w === "2") return "sawtooth";
  if (w === "sine" || w === "sin" || w === "seno" || w === "3") return "sine";
  if (w === "noise" || w === "ruido" || w === "4") return "noise";
  return "square";
}
function sanitizeDrumKind(drum) {
  if (typeof drum === "number") {
    const idx = Math.abs(Math.floor(drum)) % 3;
    return ["kick", "snare", "hihat"][idx];
  }
  const d = String(drum || "kick").trim().toLowerCase();
  if (d.includes("snare") || d.includes("caja") || d === "1") return "snare";
  if (d.includes("hat") || d.includes("plat") || d === "2") return "hihat";
  return "kick";
}
function resolveNoteToHz(noteOrPitch, fallbackHz = 440) {
  if (noteOrPitch === null || noteOrPitch === void 0) return fallbackHz;
  if (typeof noteOrPitch === "number") {
    if (!Number.isFinite(noteOrPitch) || noteOrPitch <= 0) return 0;
    if (noteOrPitch >= 21 && noteOrPitch <= 127) {
      return 440 * Math.pow(2, (noteOrPitch - 69) / 12);
    }
    const normalized = Math.max(0.15, Math.min(4, noteOrPitch / 256));
    return 440 * normalized;
  }
  const raw = String(noteOrPitch).trim();
  if (!raw || raw === "0" || raw === "-" || raw.toLowerCase() === "r" || raw.toLowerCase() === "rest") {
    return 0;
  }
  const num = Number(raw);
  if (Number.isFinite(num)) {
    return resolveNoteToHz(num, fallbackHz);
  }
  const noteMatch = raw.toUpperCase().match(/^([A-G])([#B]?)(-?\d)$/);
  if (noteMatch) {
    const key = `${noteMatch[1]}${noteMatch[2]}`;
    const octave = parseInt(noteMatch[3], 10);
    const semi = NOTE_SEMITONE_OFFSETS[key];
    if (semi !== void 0) {
      const midi = (octave + 1) * 12 + 9 + semi;
      return 440 * Math.pow(2, (midi - 69) / 12);
    }
  }
  return fallbackHz;
}
var MUSIC_PATTERNS = {
  arcade: {
    lead: [256, 0, 304, 0, 384, 0, 342, 0, 256, 0, 304, 0, 228, 0, 192, 0],
    bass: [128, 0, 0, 0, 128, 0, 0, 0, 152, 0, 0, 0, 114, 0, 0, 0],
    leadVoice: 13,
    percSteps: "offbeat"
  },
  adventure: {
    lead: [256, 0, 304, 0, 342, 0, 384, 0, 342, 0, 304, 0, 228, 0, 256, 0],
    bass: [128, 0, 0, 0, 0, 0, 0, 0, 152, 0, 0, 0, 114, 0, 0, 0],
    leadVoice: 15,
    percSteps: "sparse"
  },
  boss: {
    lead: [192, 228, 256, 304, 192, 228, 287, 256, 192, 228, 256, 304, 342, 304, 256, 228],
    bass: [114, 0, 114, 0, 128, 0, 114, 0, 114, 0, 114, 0, 152, 0, 128, 0],
    leadVoice: 13,
    percSteps: "driving"
  },
  dungeon: {
    lead: [192, 0, 0, 203, 0, 0, 192, 0, 171, 0, 0, 152, 0, 0, 143, 0],
    bass: [96, 0, 0, 0, 0, 0, 0, 0, 86, 0, 0, 0, 0, 0, 0, 0],
    leadVoice: 15,
    percSteps: "sparse"
  },
  synthwave: {
    lead: [256, 384, 304, 384, 256, 384, 342, 384, 228, 342, 287, 342, 228, 304, 256, 192],
    bass: [128, 128, 0, 128, 128, 128, 0, 128, 114, 114, 0, 114, 152, 152, 0, 128],
    leadVoice: 13,
    percSteps: "driving"
  }
};
var AudioPrecodeEngine = class {
  constructor() {
    this.loopTimer = null;
    this.loopState = {
      active: false,
      style: "arcade",
      bpm: 120,
      volume: 65,
      step: 0,
      lastNotePitch: 256
    };
    this.sequencers = /* @__PURE__ */ new Map();
    this.seqTimers = /* @__PURE__ */ new Map();
    this.nextSeqId = 1;
  }
  getLoopSnapshot() {
    return { ...this.loopState };
  }
  isMusicLoopPlaying() {
    return this.loopState.active ? 1 : 0;
  }
  startLoopInterval() {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    const stepMs = Math.max(45, Math.round(6e4 / this.loopState.bpm / 4));
    this.loopTimer = setInterval(() => {
      if (!this.loopState.active) return;
      const pattern = MUSIC_PATTERNS[this.loopState.style] || MUSIC_PATTERNS.arcade;
      const s = this.loopState.step % 16;
      const volScale = this.loopState.volume / 100;
      const lead = pattern.lead[s] || 0;
      const bass = pattern.bass[s] || 0;
      if (lead > 0) {
        soundEngine.playSound(pattern.leadVoice, Math.round(72 * volScale), lead);
        this.loopState.lastNotePitch = lead;
      }
      if (bass > 0) {
        soundEngine.playSound(14, Math.round(80 * volScale), bass);
      }
      if (pattern.percSteps === "driving") {
        if (s % 4 === 0) soundEngine.playDrumHit("kick", 0.55 * volScale);
        else if (s % 4 === 2) soundEngine.playDrumHit("snare", 0.45 * volScale);
        else soundEngine.playDrumHit("hihat", 0.25 * volScale);
      } else if (pattern.percSteps === "offbeat" && s % 4 === 2) {
        soundEngine.playSound(16, Math.round(42 * volScale), 256);
      } else if (pattern.percSteps === "sparse" && s % 8 === 4) {
        soundEngine.playSound(16, Math.round(28 * volScale), 200);
      }
      this.loopState.step = (s + 1) % 16;
    }, stepMs);
  }
  playMusicLoop(style = "arcade", bpm = 120, volume = 65) {
    const safeStyle = sanitizeAudioLoopStyle(style);
    const defaultBpm = safeStyle === "boss" ? 150 : safeStyle === "adventure" ? 100 : 120;
    const safeBpm = sanitizeBpm(bpm, defaultBpm);
    const safeVol = sanitizeVolume(volume, 65);
    this.loopState = {
      active: true,
      style: safeStyle,
      bpm: safeBpm,
      volume: safeVol,
      step: 0,
      lastNotePitch: 256
    };
    if (typeof window !== "undefined") {
      this.startLoopInterval();
    }
    return 1;
  }
  stopMusicLoop() {
    if (this.loopTimer !== null) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.loopState.active = false;
    return 0;
  }
  setMusicTempo(bpm = 120) {
    const safeBpm = sanitizeBpm(bpm, this.loopState.bpm || 120);
    this.loopState.bpm = safeBpm;
    if (this.loopState.active && typeof window !== "undefined") {
      this.startLoopInterval();
    }
    return safeBpm;
  }
  // Validated SFX shortcuts
  sfxExplosion(volume = 90, pitch = 256) {
    return soundEngine.playSound(2, sanitizeVolume(volume, 90), sanitizePitch(pitch, 256));
  }
  sfxLaser(volume = 80, pitch = 256) {
    return soundEngine.playSound(1, sanitizeVolume(volume, 80), sanitizePitch(pitch, 256));
  }
  sfxHit(volume = 85, pitch = 256) {
    return soundEngine.playSound(3, sanitizeVolume(volume, 85), sanitizePitch(pitch, 256));
  }
  sfxCoin(volume = 85, pitch = 256) {
    return soundEngine.playSound(4, sanitizeVolume(volume, 85), sanitizePitch(pitch, 256));
  }
  sfxJump(volume = 80, pitch = 256) {
    return soundEngine.playSound(5, sanitizeVolume(volume, 80), sanitizePitch(pitch, 256));
  }
  sfxPowerup(volume = 85, pitch = 256) {
    return soundEngine.playSound(6, sanitizeVolume(volume, 85), sanitizePitch(pitch, 256));
  }
  sfxBlip(volume = 70, pitch = 256) {
    return soundEngine.playSound(7, sanitizeVolume(volume, 70), sanitizePitch(pitch, 256));
  }
  // Basic Synthesizers
  synthTone(waveform = "square", freqHz = 440, durationMs = 180, volume = 65) {
    const wf = sanitizeWaveform(waveform);
    const freq = clampNum(freqHz, 30, 4e3, 440);
    const dur = clampNum(durationMs, 20, 2500, 180);
    const vol = sanitizeVolume(volume, 65) / 100;
    return soundEngine.playSynthTone(wf, freq, dur, vol * 0.45);
  }
  synthNote(noteOrPitch = 256, waveform = "square", volume = 65, durationMs = 180) {
    const hz = resolveNoteToHz(noteOrPitch, 440);
    if (hz <= 0) return 0;
    return this.synthTone(waveform, hz, durationMs, volume);
  }
  synthArpeggio(baseFreq = 256, stepIndex = 0, waveform = "square", volume = 60) {
    const baseHz = resolveNoteToHz(baseFreq, 440);
    if (baseHz <= 0) return 0;
    const ratios = [1, 1.189207, 1.498307, 2];
    const idx = Math.abs(Math.floor(clampNum(stepIndex, 0, 1e5, 0))) % ratios.length;
    return this.synthTone(waveform, baseHz * ratios[idx], 130, volume);
  }
  synthDrum(drumType = "kick", volume = 75) {
    const kind = sanitizeDrumKind(drumType);
    const vol = sanitizeVolume(volume, 75) / 100;
    return soundEngine.playDrumHit(kind, vol);
  }
  // Step Sequencers
  seqCreate(steps = 16, bpm = 120) {
    const safeSteps = Math.round(clampNum(steps, 4, 64, 16));
    const safeBpm = sanitizeBpm(bpm, 120);
    const id = this.nextSeqId++;
    this.sequencers.set(id, {
      id,
      steps: safeSteps,
      bpm: safeBpm,
      currentStep: 0,
      pattern: new Array(safeSteps).fill(null)
    });
    return id;
  }
  ensureSequencer(seqId) {
    const id = Math.max(1, Math.round(clampNum(seqId, 1, 64, 1)));
    let seq = this.sequencers.get(id);
    if (!seq) {
      seq = {
        id,
        steps: 16,
        bpm: 120,
        currentStep: 0,
        pattern: new Array(16).fill(null)
      };
      this.sequencers.set(id, seq);
    }
    return seq;
  }
  seqSetStep(seqId = 1, stepIndex = 0, noteOrPitch = 256, waveform = "square", volume = 65) {
    const seq = this.ensureSequencer(seqId);
    const idx = Math.abs(Math.floor(clampNum(stepIndex, 0, 1e5, 0))) % seq.steps;
    const hz = resolveNoteToHz(noteOrPitch, 0);
    if (hz <= 0) {
      seq.pattern[idx] = null;
      return 0;
    }
    seq.pattern[idx] = {
      note: hz,
      waveform: sanitizeWaveform(waveform),
      volume: sanitizeVolume(volume, 65)
    };
    return 1;
  }
  seqStep(seqId = 1, stepIndex = 0, volumeOverride) {
    const seq = this.ensureSequencer(seqId);
    const idx = Math.abs(Math.floor(clampNum(stepIndex, 0, 1e5, 0))) % seq.steps;
    const cell = seq.pattern[idx];
    if (!cell) return 0;
    const vol = volumeOverride !== void 0 ? sanitizeVolume(volumeOverride, cell.volume) : cell.volume;
    return this.synthTone(cell.waveform, cell.note, 150, vol);
  }
  seqPlayPattern(pattern = "256,0,304,384", stepIndex = 0, waveform = "square", volume = 65) {
    const tokens = String(pattern || "256,0,304,384").split(/[\s,|]+/).map((s) => s.trim()).filter(Boolean);
    if (tokens.length === 0) return 0;
    const idx = Math.abs(Math.floor(clampNum(stepIndex, 0, 1e5, 0))) % tokens.length;
    const hz = resolveNoteToHz(tokens[idx], 0);
    if (hz <= 0) return 0;
    return this.synthTone(waveform, hz, 160, volume);
  }
  seqStart(seqId = 1) {
    const seq = this.ensureSequencer(seqId);
    this.seqStop(seq.id);
    if (typeof window === "undefined") return 1;
    const stepMs = Math.max(45, Math.round(6e4 / seq.bpm / 4));
    const timer = setInterval(() => {
      this.seqStep(seq.id, seq.currentStep);
      seq.currentStep = (seq.currentStep + 1) % seq.steps;
    }, stepMs);
    this.seqTimers.set(seq.id, timer);
    return 1;
  }
  seqStop(seqId) {
    if (seqId === void 0 || seqId === null || Number(seqId) <= 0) {
      this.seqTimers.forEach((t2) => clearInterval(t2));
      this.seqTimers.clear();
      return 0;
    }
    const id = Math.round(Number(seqId));
    const t = this.seqTimers.get(id);
    if (t !== void 0) {
      clearInterval(t);
      this.seqTimers.delete(id);
    }
    return 0;
  }
  stopAllLoops() {
    this.stopMusicLoop();
    this.seqStop();
  }
};
var audioPrecodeEngine = new AudioPrecodeEngine();
function splitTopLevelArgs(argsRaw) {
  const trimmed = argsRaw.trim();
  if (!trimmed) return [];
  const args = [];
  let cur = "";
  let depth = 0;
  let quote = null;
  for (let i = 0; i < argsRaw.length; i++) {
    const ch = argsRaw[i];
    const prev = i > 0 ? argsRaw[i - 1] : "";
    if (quote) {
      cur += ch;
      if (ch === quote && prev !== "\\") {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === "(" || ch === "[") {
      depth++;
      cur += ch;
      continue;
    }
    if (ch === ")" || ch === "]") {
      if (depth > 0) depth--;
      cur += ch;
      continue;
    }
    if (ch === "," && depth === 0) {
      args.push(cur.trim());
      cur = "";
      continue;
    }
    cur += ch;
  }
  args.push(cur.trim());
  return args;
}
function scanAudioPrecodeCalls(code) {
  const results = [];
  const src = code || "";
  if (!src) return results;
  let line = 1;
  let lineStart = 0;
  let i = 0;
  let quote = null;
  const lineAt = (idx) => {
    const slice = src.slice(0, idx);
    const parts = slice.split("\n");
    return { line: parts.length, col: parts[parts.length - 1].length + 1 };
  };
  while (i < src.length) {
    const ch = src[i];
    if (ch === "\n") {
      line++;
      lineStart = i + 1;
      i++;
      continue;
    }
    if (quote) {
      if (ch === quote && src[i - 1] !== "\\") {
        quote = null;
      }
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i++;
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") i++;
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      i += 2;
      while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
        if (src[i] === "\n") line++;
        i++;
      }
      i += 2;
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      const ident = src.slice(start, i);
      const low = ident.toLowerCase();
      const spec = AUDIO_PRECODE_FUNCTION_SPECS[low];
      if (!spec) continue;
      let ws = i;
      while (ws < src.length && /[ \t]/.test(src[ws])) ws++;
      if (src[ws] !== "(") continue;
      const beforeCtx = src.slice(Math.max(0, start - 20), start);
      const isDeclaration = /\b(?:PROCESS|FUNCTION)\s+$/i.test(beforeCtx);
      let depth = 1;
      let j = ws + 1;
      let innerQuote = null;
      while (j < src.length && depth > 0) {
        const jc = src[j];
        if (innerQuote) {
          if (jc === innerQuote && src[j - 1] !== "\\") innerQuote = null;
        } else if (jc === '"' || jc === "'") {
          innerQuote = jc;
        } else if (jc === "(") {
          depth++;
        } else if (jc === ")") {
          depth--;
          if (depth === 0) break;
        }
        j++;
      }
      if (depth === 0) {
        const argsRaw = src.slice(ws + 1, j);
        const pos = lineAt(start);
        results.push({
          fnName: low,
          spec,
          startIndex: start,
          endIndex: j + 1,
          argsStartIndex: ws + 1,
          argsEndIndex: j,
          argsRaw,
          args: splitTopLevelArgs(argsRaw),
          line: pos.line,
          column: pos.col,
          isDeclaration
        });
        i = j + 1;
        continue;
      }
    }
    i++;
  }
  void line;
  void lineStart;
  return results;
}
function validateDivAudioCalls(code) {
  const diagnostics = [];
  const calls = scanAudioPrecodeCalls(code);
  for (const call of calls) {
    if (call.isDeclaration) continue;
    const { spec, args, line, column } = call;
    if (args.some((a) => a === "")) {
      diagnostics.push({
        line,
        column,
        severity: "error",
        message: `Llamada a '${spec.name}()' en l\xEDnea ${line} tiene una coma suelta o argumento vac\xEDo. Ejemplo v\xE1lido: ${spec.example}`,
        rule: "audio-empty-arg"
      });
      continue;
    }
    if (args.length < spec.minArgs) {
      diagnostics.push({
        line,
        column,
        severity: "warning",
        message: `'${spec.name}()' requiere al menos ${spec.minArgs} argumento(s) en l\xEDnea ${line}. Ejemplo: ${spec.example}`,
        rule: "audio-missing-args"
      });
    } else if (args.length > spec.maxArgs) {
      diagnostics.push({
        line,
        column,
        severity: "warning",
        message: `'${spec.name}()' acepta m\xE1ximo ${spec.maxArgs} argumento(s) en l\xEDnea ${line} (recibidos ${args.length}).`,
        rule: "audio-extra-args"
      });
    }
    args.forEach((arg, idx) => {
      const pSpec = spec.params[idx];
      if (!pSpec) return;
      if (pSpec.autoQuoteBareString && /^[A-Za-z_][A-Za-z0-9_#-]*$/.test(arg) && pSpec.allowedStrings && pSpec.allowedStrings.includes(arg.toLowerCase())) {
        diagnostics.push({
          line,
          column,
          severity: "warning",
          message: `El par\xE1metro '${pSpec.name}' en '${spec.name}()' (l\xEDnea ${line}) debe ir entre comillas: "${arg.toLowerCase()}".`,
          rule: "audio-unquoted-enum"
        });
      }
      if (pSpec.type === "number" && /^[-+]?\d+(?:\.\d+)?$/.test(arg)) {
        const val = Number(arg);
        if (pSpec.min !== void 0 && val < pSpec.min || pSpec.max !== void 0 && val > pSpec.max) {
          diagnostics.push({
            line,
            column,
            severity: "warning",
            message: `Par\xE1metro '${pSpec.name}'=${val} fuera de rango (${pSpec.min}..${pSpec.max}) en '${spec.name}()' (l\xEDnea ${line}); ser\xE1 acotado autom\xE1ticamente.`,
            rule: "audio-param-range"
          });
        }
      }
    });
  }
  return diagnostics;
}
function repairDivAudioCalls(code) {
  const calls = scanAudioPrecodeCalls(code);
  if (calls.length === 0) return { code, repairs: [] };
  let updated = code;
  const repairs = [];
  for (let idx = calls.length - 1; idx >= 0; idx--) {
    const call = calls[idx];
    if (call.isDeclaration) continue;
    const { spec, args } = call;
    let changed = false;
    let cleanedArgs = args.filter((a) => a !== "");
    if (cleanedArgs.length !== args.length) {
      repairs.push(`Elimin\xE9 argumentos vac\xEDos/comas extra en '${spec.name}()' (l\xEDnea ${call.line}).`);
      changed = true;
    }
    while (cleanedArgs.length < spec.minArgs) {
      const pSpec = spec.params[cleanedArgs.length];
      if (!pSpec) break;
      const defLiteral = typeof pSpec.defaultValue === "string" ? JSON.stringify(pSpec.defaultValue) : String(pSpec.defaultValue);
      cleanedArgs.push(defLiteral);
      repairs.push(`Complet\xE9 par\xE1metro faltante '${pSpec.name}' en '${spec.name}()' (l\xEDnea ${call.line}).`);
      changed = true;
    }
    if (cleanedArgs.length > spec.maxArgs) {
      cleanedArgs = cleanedArgs.slice(0, spec.maxArgs);
      repairs.push(`Ajust\xE9 el n\xFAmero de argumentos de '${spec.name}()' a m\xE1ximo ${spec.maxArgs} (l\xEDnea ${call.line}).`);
      changed = true;
    }
    cleanedArgs = cleanedArgs.map((arg, i) => {
      const pSpec = spec.params[i];
      if (!pSpec) return arg;
      if (pSpec.autoQuoteBareString && /^[A-Za-z_][A-Za-z0-9_#-]*$/.test(arg) && (pSpec.allowedStrings && pSpec.allowedStrings.includes(arg.toLowerCase()) || /^[A-G][#b]?\d$/i.test(arg))) {
        changed = true;
        repairs.push(`Cit\xE9 el par\xE1metro '${arg}' en '${spec.name}()' (l\xEDnea ${call.line}).`);
        return JSON.stringify(/^[A-G][#b]?\d$/i.test(arg) ? arg.toUpperCase() : arg.toLowerCase());
      }
      if (pSpec.type === "number" && /^[-+]?\d+(?:\.\d+)?$/.test(arg)) {
        const rawNum = Number(arg);
        const clamped = clampNum(
          rawNum,
          pSpec.min ?? -Infinity,
          pSpec.max ?? Infinity,
          Number(pSpec.defaultValue) || 0
        );
        if (clamped !== rawNum) {
          changed = true;
          const formatted = Number.isInteger(pSpec.min ?? 0) && Number.isInteger(rawNum) ? String(Math.round(clamped)) : String(clamped);
          repairs.push(
            `Acot\xE9 '${pSpec.name}' de ${rawNum} a ${formatted} en '${spec.name}()' (l\xEDnea ${call.line}).`
          );
          return formatted;
        }
      }
      return arg;
    });
    if (changed) {
      const replacementArgs = cleanedArgs.join(", ");
      updated = updated.slice(0, call.argsStartIndex) + replacementArgs + updated.slice(call.argsEndIndex);
    }
  }
  return { code: updated, repairs };
}

// src/engine/divParser.ts
var DIV_KEYWORDS = /* @__PURE__ */ new Set([
  "PROGRAM",
  "GLOBAL",
  "LOCAL",
  "PRIVATE",
  "CONST",
  "BEGIN",
  "END",
  "PROCESS",
  "FUNCTION",
  "FRAME",
  "LOOP",
  "WHILE",
  "REPEAT",
  "UNTIL",
  "FOR",
  "IF",
  "ELSE",
  "ELSIF",
  "SWITCH",
  "CASE",
  "DEFAULT",
  "BREAK",
  "CONTINUE",
  "RETURN",
  "CLONE",
  "FROM",
  "TO",
  "STEP",
  "TYPE",
  "STRUCT",
  "ONEXIT",
  "INT",
  "BYTE",
  "WORD",
  "STRING",
  "FLOAT",
  "DOUBLE",
  "CHAR",
  // WXDIV 3.0 App & Multiplatform Declarations
  "STORE",
  "LAYOUT",
  "FIELD",
  "BUTTON",
  "ON",
  "NAVIGATE",
  "BIND",
  "COMPONENT",
  "EVENT",
  // WXDIV 3.0 Web & HTML5 Native Landing Page Declarations
  "LANDING_PAGE",
  "WEB_PAGE",
  "PAGE",
  "HERO",
  "FEATURES",
  "NAVBAR",
  "FORM",
  "INPUT",
  "TEXTAREA",
  "SELECT",
  "CARD",
  "FOOTER",
  "SECTION",
  "MODAL",
  "ALERT",
  "HEADER"
]);
var DIV_BUILTINS = /* @__PURE__ */ new Set([
  // Web & HTML5 Native Primitives
  "set_html5_mode",
  "set_html_mode",
  "m_html5",
  "draw_html_form",
  "draw_landing_page",
  "set_title",
  "web_page",
  "web_navbar",
  "web_hero",
  "web_image",
  "web_card",
  "web_stat",
  "web_feature",
  "web_pricing",
  "web_testimonial",
  "web_faq",
  "web_contact_form",
  "web_cta_banner",
  "web_footer",
  "navbar",
  "hero",
  "add_feature",
  "add_pricing",
  "add_testimonial",
  "add_faq",
  "add_web_stat",
  "cta_banner",
  "add_form_input",
  "add_form_textarea",
  "add_form_select",
  "add_form_checkbox",
  "add_card",
  "add_footer",
  "show_toast",
  "show_alert",
  "navigate_html5",
  "export_html5_page",
  "html_toast",
  "features",
  "form",
  "end_form",
  "footer",
  "card",
  "html_render",
  "html_form_submit",
  "html_input_value",
  // Graphics & Display
  "set_mode",
  "set_fps",
  "screen_color",
  "load_fpg",
  "unload_fpg",
  "load_map",
  "unload_map",
  "put_screen",
  "put",
  "fade_on",
  "fade_off",
  "clear_screen",
  "start_scroll",
  "stop_scroll",
  "refresh_scroll",
  "draw_image",
  "draw_picturebox",
  "load_pal",
  "load_wld",
  "save_wld",
  "load_fmp",
  "unload_wld",
  "start_raycast",
  "stop_raycast",
  // Text
  "write",
  "write_int",
  "write_string",
  "delete_text",
  "move_text",
  "load_fnt",
  "draw_text",
  // Drawing primitives
  "draw_box",
  "draw_outline_box",
  "draw_line",
  "draw_circle",
  "draw_fcircle",
  // Math & Geometry
  "get_dist",
  "get_angle",
  "advance",
  "xadvance",
  "near_angle",
  "rand",
  "abs",
  "sqrt",
  "cos",
  "sin",
  "fget_dist",
  "fget_angle",
  // Process Management & Signals
  "collision",
  "signal",
  "let_me_alone",
  "exists",
  "exit",
  "out_region",
  // Sound
  "sound",
  "sound_play",
  "stop_sound",
  "sound_stop",
  "change_sound",
  "is_playing_sound",
  "fade_sound",
  "set_volume",
  "set_sound_volume",
  "set_music_volume",
  "load_wav",
  "unload_wav",
  "load_snd",
  "unload_snd",
  "load_pcm",
  "unload_pcm",
  "load_song",
  "unload_song",
  "song",
  "stop_song",
  ...AUDIO_PRECODE_FUNCTION_NAMES,
  // Palette & Color
  "roll_palette",
  "set_color",
  "get_color",
  "rgb",
  "rgba",
  // Inputs
  "key",
  // 3D Engine (Modo 7 y Modo 8 Hexen / GZDoom Hybrid & DIV2 Raycaster)
  "load_pal",
  "load_fmp",
  "load_wld",
  "save_wld",
  "start_raycast",
  "stop_raycast",
  "start_mode7",
  "stop_mode7",
  "start_mode8",
  "stop_mode8",
  "draw_box",
  "draw_outline_box",
  "draw_text",
  // Text & Display continued
  "start_mode8_hybrid",
  "start_mode8_doom2",
  "m8_engine_mode",
  "m8_set_doom_map",
  "m8_set_doom_sector",
  "tan",
  "atan2",
  "cos_rad",
  "sin_rad",
  "floor",
  "ceil",
  "round",
  "min",
  "max",
  "clamp",
  "pow",
  "hypot",
  "int",
  "float",
  "str",
  "len",
  "atof",
  "ftoa",
  "to_fixed",
  "pad_zero",
  "str_upper",
  "str_lower",
  "str_slice",
  "str_contains",
  "sfx_drum",
  "key_down",
  "joy_active",
  "joy_x",
  "joy_y",
  "joy_mag",
  "joy_forward",
  "joy_strafe",
  "set_title",
  "get_id",
  "m8_add_doom_line",
  "m8_add_doom_staircase",
  "m8_add_doom_vertex",
  "m8_place_voxel",
  "m8_place_model",
  "m8_workers",
  "m8_set_weapon",
  "m8_attack",
  "m8_set_menu",
  "m8_set_hud",
  "m8_set_sky",
  "m8_set_fog",
  "m8_set_fov",
  "m8_set_player_model",
  "m8_set_wall_clip",
  "m8_set_auto_step",
  "m8_clear_world",
  "m8_clear_models",
  "m8_clear_voxels",
  "m8_clear_lights",
  "m8_clear_entities",
  "m8_rebuild_sectors",
  "m8_sector_floor",
  "m8_set_camera_mode",
  "m8_set_camera_pos",
  "m8_set_chase_cam",
  "m8_set_cockpit_input",
  "m8_set_walk_cycle",
  "m8_screen_flash",
  "m8_get_health",
  "m8_set_health",
  "m8_damage_player",
  "m8_get_armor",
  "m8_set_armor",
  "m8_get_ammo",
  "m8_set_ammo",
  "m8_get_kills",
  "m8_set_kills",
  "m8_set_key",
  "m8_has_key",
  "m8_init_grid_map",
  "m8_set_grid_cell",
  "m8_move_collide",
  "m8_res_x",
  "m8_res_y",
  "m8_has_los",
  "m8_set_model_pos",
  "m8_set_model_anim",
  "m8_set_model_visual",
  "m8_set_model_hp",
  "m8_set_model_speed",
  "m8_set_model_kit",
  "m8_remove_model",
  "m8_get_model_count",
  "m8_get_model_id",
  "m8_get_model_x",
  "m8_get_model_y",
  "m8_get_model_z",
  "m8_get_model_yaw",
  "m8_get_model_hp",
  "m8_get_model_max_hp",
  "m8_get_model_hit_flash",
  "m8_get_model_role",
  "m8_get_model_name",
  "m8_get_voxel_count",
  "m8_get_voxel_x",
  "m8_get_voxel_y",
  "m8_get_voxel_z",
  "m8_get_voxel_yaw",
  "m8_get_voxel_collected",
  "m8_get_voxel_type",
  "m8_get_voxel_name",
  "m8_collect_voxel",
  "m8_get_entity_count",
  "m8_get_entity_type",
  "m8_get_entity_x",
  "m8_get_entity_y",
  "m8_remove_entity",
  "m8_spawn_entity",
  "m8_shoot",
  "m8_toggle_automap",
  "m8_open_doom_door",
  "m8_activate_doom_lift",
  "m8_teleport",
  "m8_play_doom_sound",
  "m8_mode",
  "m8_set_height",
  "m8_set_sector",
  "m8_add_light",
  "m8_explosion",
  "m8_particle_burst",
  "m8_clear_particles",
  "m8_add_model",
  "m8_add_voxel",
  "m8_set_fluid",
  "m8_raytracing",
  "load_md2",
  "load_md3",
  "open_mode8_door",
  "close_mode8_door",
  "toggle_mode8_door",
  "interact_mode8",
  // WXDIV 3.0 App UI Primitives
  "draw_button",
  "draw_input",
  "draw_select",
  "draw_table",
  "draw_modal",
  "draw_tabs",
  "draw_checkbox",
  "set_ui_theme",
  // WXDIV 3.0 Layout System
  "layout_begin",
  "layout_next",
  "layout_end",
  // WXDIV 3.0 State, Router & Data Persistence
  "store_create",
  "store_get",
  "store_set",
  "store_watch",
  "on_data_change",
  "onDataChange",
  "save_json",
  "load_json",
  "load_sqlite",
  "sqlite_query",
  "sqlite_create_table",
  "fetch_api",
  "http_get",
  "http_post",
  "navigate",
  "on_route_change",
  "on_click",
  "on_submit",
  "auth_login",
  "auth_logout",
  "auth_is_logged",
  // Google AdMob Mobile & Reward Functions
  "admob_init",
  "admob_show_banner",
  "admob_hide_banner",
  "admob_show_interstitial",
  "admob_show_rewarded",
  "admob_grant_reward"
]);
function tokenizeDiv(code) {
  const tokens = [];
  let line = 1;
  let col = 1;
  let i = 0;
  while (i < code.length) {
    const char = code[i];
    if (char === "\n") {
      line++;
      col = 1;
      i++;
      continue;
    }
    if (/\s/.test(char)) {
      col++;
      i++;
      continue;
    }
    if (char === "/" && code[i + 1] === "/") {
      const startCol = col;
      let val = "";
      while (i < code.length && code[i] !== "\n") {
        val += code[i];
        i++;
        col++;
      }
      tokens.push({ type: "COMMENT" /* COMMENT */, value: val, line, column: startCol });
      continue;
    }
    if (char === "/" && code[i + 1] === "*") {
      const startCol = col;
      const startLine = line;
      let val = "/*";
      i += 2;
      col += 2;
      while (i < code.length && !(code[i] === "*" && code[i + 1] === "/")) {
        if (code[i] === "\n") {
          line++;
          col = 1;
        } else {
          col++;
        }
        val += code[i];
        i++;
      }
      if (i < code.length) {
        val += "*/";
        i += 2;
        col += 2;
      }
      tokens.push({ type: "COMMENT" /* COMMENT */, value: val, line: startLine, column: startCol });
      continue;
    }
    if (char === '"' || char === "'") {
      const quote = char;
      const startCol = col;
      const startLine = line;
      let val = "";
      i++;
      col++;
      while (i < code.length && code[i] !== quote && code[i] !== "\n") {
        if (code[i] === "\\" && i + 1 < code.length) {
          val += code[i] + code[i + 1];
          i += 2;
          col += 2;
          continue;
        }
        val += code[i];
        i++;
        col++;
      }
      let closed = false;
      if (i < code.length && code[i] === quote) {
        closed = true;
        i++;
        col++;
      }
      tokens.push({
        type: "STRING" /* STRING */,
        value: val,
        line: startLine,
        column: startCol,
        unclosed: !closed,
        quoteChar: quote
      });
      continue;
    }
    if (char === "0" && (code[i + 1] === "x" || code[i + 1] === "X") && /[0-9a-fA-F]/.test(code[i + 2] || "")) {
      const startCol = col;
      let val = code.slice(i, i + 2);
      i += 2;
      col += 2;
      while (i < code.length && /[0-9a-fA-F]/.test(code[i])) {
        val += code[i];
        i++;
        col++;
      }
      tokens.push({ type: "NUMBER" /* NUMBER */, value: val, line, column: startCol });
      continue;
    }
    if (/[0-9]/.test(char)) {
      const startCol = col;
      let val = "";
      while (i < code.length && /[0-9.]/.test(code[i])) {
        val += code[i];
        i++;
        col++;
      }
      tokens.push({ type: "NUMBER" /* NUMBER */, value: val, line, column: startCol });
      continue;
    }
    if (/[a-zA-Z_]/.test(char)) {
      const startCol = col;
      let val = "";
      while (i < code.length && /[a-zA-Z0-9_]/.test(code[i])) {
        val += code[i];
        i++;
        col++;
      }
      const upper = val.toUpperCase();
      if (DIV_KEYWORDS.has(upper)) {
        tokens.push({ type: "KEYWORD" /* KEYWORD */, value: val, line, column: startCol });
      } else {
        tokens.push({ type: "IDENTIFIER" /* IDENTIFIER */, value: val, line, column: startCol });
      }
      continue;
    }
    const twoChar = code.slice(i, i + 2);
    if (["==", "!=", "<=", ">=", "+=", "-=", "*=", "/=", "++", "--", "&&", "||"].includes(twoChar)) {
      tokens.push({ type: "OPERATOR" /* OPERATOR */, value: twoChar, line, column: col });
      i += 2;
      col += 2;
      continue;
    }
    if (["+", "-", "*", "/", "%", "=", "<", ">", "!", "&", "|", "^"].includes(char)) {
      tokens.push({ type: "OPERATOR" /* OPERATOR */, value: char, line, column: col });
      i++;
      col++;
      continue;
    }
    if ([";", ",", "(", ")", "[", "]", "{", "}", ":", "."].includes(char)) {
      tokens.push({ type: "PUNCTUATION" /* PUNCTUATION */, value: char, line, column: col });
      i++;
      col++;
      continue;
    }
    tokens.push({ type: "UNKNOWN" /* UNKNOWN */, value: char, line, column: col });
    i++;
    col++;
  }
  return tokens;
}
function validateDivSyntax(code) {
  const diagnostics = [];
  const lines = code.split("\n");
  if (!code.trim()) {
    return diagnostics;
  }
  const upperCode = code.toUpperCase();
  if (!upperCode.includes("PROGRAM")) {
    diagnostics.push({
      line: 1,
      column: 1,
      severity: "warning",
      message: "Se recomienda declarar 'PROGRAM nombre_juego;' al inicio del archivo.",
      rule: "header-missing"
    });
  }
  const tokens = tokenizeDiv(code);
  for (const t of tokens) {
    if (t.type === "STRING" /* STRING */ && t.unclosed) {
      diagnostics.push({
        line: t.line,
        column: t.column,
        severity: "error",
        message: `Cadena de texto sin cerrar iniciada con ${t.quoteChar || '"'} en la l\xEDnea ${t.line}.`,
        rule: "unclosed-string"
      });
    }
  }
  let parenDepth = 0;
  const openParenStack = [];
  const blockStack = [];
  let inProcessOrFunction = false;
  let inDeclarationSection = false;
  for (let idx = 0; idx < tokens.length; idx++) {
    const t = tokens[idx];
    if (t.type === "PUNCTUATION" /* PUNCTUATION */) {
      if (t.value === "(") {
        parenDepth++;
        openParenStack.push({ line: t.line, column: t.column });
      } else if (t.value === ")") {
        if (parenDepth > 0) {
          parenDepth--;
          openParenStack.pop();
        } else {
          diagnostics.push({
            line: t.line,
            column: t.column,
            severity: "error",
            message: `Par\xE9ntesis de cierre ')' inesperado sin apertura previa en l\xEDnea ${t.line}.`,
            rule: "unmatched-paren"
          });
        }
      }
    }
    if (t.type === "KEYWORD" /* KEYWORD */) {
      const up = t.value.toUpperCase();
      if (up === "PROCESS" || up === "FUNCTION") {
        inProcessOrFunction = true;
        inDeclarationSection = false;
      } else if (up === "GLOBAL" || up === "LOCAL" || up === "PRIVATE" || up === "CONST") {
        inDeclarationSection = true;
      } else if (up === "BEGIN") {
        inDeclarationSection = false;
      }
      const isAssignmentOrVar = () => {
        if (inDeclarationSection) return true;
        for (let j = idx + 1; j < tokens.length; j++) {
          if (tokens[j].type === "COMMENT" /* COMMENT */) continue;
          const nextV = tokens[j].value;
          if (["=", "+=", "-=", "*=", "/=", "++", "--", ".", ")", ",", ";", "==", "!=", "<", ">", ":"].includes(nextV)) {
            return true;
          }
          break;
        }
        return false;
      };
      const isControlBlockWithEnd = () => {
        if (isAssignmentOrVar()) return false;
        let pDepth = 0;
        let bodyStart = -1;
        for (let j = idx + 1; j < tokens.length; j++) {
          if (tokens[j].type === "PUNCTUATION" /* PUNCTUATION */ && tokens[j].value === "(") pDepth++;
          else if (tokens[j].type === "PUNCTUATION" /* PUNCTUATION */ && tokens[j].value === ")") {
            pDepth--;
            if (pDepth === 0) {
              bodyStart = j + 1;
              break;
            }
          }
        }
        if (bodyStart === -1) return false;
        let nextNonComm = null;
        for (let j = bodyStart; j < tokens.length; j++) {
          if (tokens[j].type !== "COMMENT" /* COMMENT */ && tokens[j].type !== "WHITESPACE" /* WHITESPACE */) {
            nextNonComm = tokens[j];
            break;
          }
        }
        if (nextNonComm && nextNonComm.type === "KEYWORD" /* KEYWORD */ && nextNonComm.value.toUpperCase() === "BEGIN") {
          return false;
        }
        return true;
      };
      if (["BEGIN", "LOOP", "SWITCH", "STRUCT", "ONEXIT"].includes(up)) {
        blockStack.push({ keyword: up, line: t.line, column: t.column });
      } else if (["LANDING_PAGE", "WEB_PAGE"].includes(up)) {
        let nextNonComm = null;
        for (let j = idx + 1; j < tokens.length; j++) {
          if (tokens[j].type !== "COMMENT" /* COMMENT */ && tokens[j].type !== "WHITESPACE" /* WHITESPACE */) {
            nextNonComm = tokens[j];
            break;
          }
        }
        if (!nextNonComm || nextNonComm.value !== "(") {
          blockStack.push({ keyword: up, line: t.line, column: t.column });
        }
      } else if (["PAGE", "FORM", "SECTION", "LAYOUT", "STORE"].includes(up)) {
        if (!isAssignmentOrVar()) {
          blockStack.push({ keyword: up, line: t.line, column: t.column });
        }
      } else if (["IF", "WHILE", "FOR"].includes(up)) {
        if (isControlBlockWithEnd()) {
          blockStack.push({ keyword: up, line: t.line, column: t.column });
        }
      } else if (up === "FROM") {
        if (!isAssignmentOrVar()) {
          blockStack.push({ keyword: "FROM", line: t.line, column: t.column });
        }
      } else if (up === "REPEAT") {
        blockStack.push({ keyword: "REPEAT", line: t.line, column: t.column });
      } else if (up === "CASE" || up === "DEFAULT") {
        const top = blockStack[blockStack.length - 1];
        if (top && (top.keyword === "CASE" || top.keyword === "DEFAULT")) {
          blockStack.pop();
        }
        const hasSwitch = blockStack.some((b) => b.keyword === "SWITCH");
        if (hasSwitch) {
          blockStack.push({ keyword: up, line: t.line, column: t.column });
        }
      } else if (up === "END") {
        if (blockStack.length === 0) {
          if (inProcessOrFunction || inDeclarationSection) {
            inProcessOrFunction = false;
            inDeclarationSection = false;
          } else {
            diagnostics.push({
              line: t.line,
              column: t.column,
              severity: "error",
              message: `'END' inesperado en la l\xEDnea ${t.line}: la secci\xF3n 'GLOBAL' o 'PRIVATE' no requiere 'END' adicional y no hay bloque abierto para cerrar.`,
              rule: "extra-end"
            });
          }
        } else {
          const top = blockStack[blockStack.length - 1];
          if (top.keyword === "REPEAT") {
            diagnostics.push({
              line: t.line,
              column: t.column,
              severity: "error",
              message: `Se esperaba 'UNTIL' para cerrar el bloque 'REPEAT' de la l\xEDnea ${top.line}, no 'END'.`,
              rule: "repeat-needs-until"
            });
            blockStack.pop();
          } else {
            blockStack.pop();
            if (top.keyword === "BEGIN" && blockStack.length === 0) {
              inProcessOrFunction = false;
              inDeclarationSection = false;
            }
            if ((top.keyword === "CASE" || top.keyword === "DEFAULT") && blockStack.length > 0) {
              const parent = blockStack[blockStack.length - 1];
              if (parent.keyword === "SWITCH") {
                let nextNonWs = null;
                for (let n = idx + 1; n < tokens.length; n++) {
                  if (tokens[n].type !== "COMMENT" /* COMMENT */ && tokens[n].type !== "WHITESPACE" /* WHITESPACE */) {
                    nextNonWs = tokens[n];
                    break;
                  }
                }
                const nextVal = nextNonWs ? nextNonWs.value.toUpperCase() : "";
                if (nextVal !== "CASE" && nextVal !== "DEFAULT" && nextVal !== "END") {
                  blockStack.pop();
                }
              }
            }
          }
        }
      } else if (up === "UNTIL") {
        let repeatIdx = -1;
        for (let s = blockStack.length - 1; s >= 0; s--) {
          if (blockStack[s].keyword === "REPEAT") {
            repeatIdx = s;
            break;
          }
        }
        if (repeatIdx === -1) {
          diagnostics.push({
            line: t.line,
            column: t.column,
            severity: "error",
            message: `'UNTIL' inesperado en la l\xEDnea ${t.line}: no hay bloque 'REPEAT' correspondiente.`,
            rule: "unmatched-until"
          });
        } else {
          blockStack.splice(repeatIdx, 1);
        }
      }
      if (up === "FRAME") {
        const next = tokens[idx + 1];
        if (!next || next.value !== ";" && next.value !== "(") {
          diagnostics.push({
            line: t.line,
            column: t.column,
            severity: "error",
            message: `La instrucci\xF3n 'FRAME' en la l\xEDnea ${t.line} debe terminar con punto y coma ';' o '(porcentaje);'.`,
            rule: "frame-semicolon"
          });
        }
      }
      if (up === "PROCESS") {
        const procNameToken = tokens[idx + 1];
        if (!procNameToken || procNameToken.type !== "IDENTIFIER" /* IDENTIFIER */) {
          diagnostics.push({
            line: t.line,
            column: t.column,
            severity: "error",
            message: `Se esperaba el nombre del proceso tras la palabra clave 'PROCESS' en la l\xEDnea ${t.line}.`,
            rule: "process-name"
          });
        }
      }
    }
  }
  for (const unclosedParen of openParenStack) {
    diagnostics.push({
      line: unclosedParen.line,
      column: unclosedParen.column,
      severity: "error",
      message: `Par\xE9ntesis '(' sin cerrar iniciado en la l\xEDnea ${unclosedParen.line}.`,
      rule: "unclosed-paren"
    });
  }
  const realUnclosed = blockStack.filter(
    (b) => b.keyword !== "CASE" && b.keyword !== "DEFAULT"
  );
  for (const unclosed of realUnclosed) {
    diagnostics.push({
      line: unclosed.line,
      column: unclosed.column,
      severity: "error",
      message: `Bloque '${unclosed.keyword}' iniciado en la l\xEDnea ${unclosed.line} no ha sido cerrado con '${unclosed.keyword === "REPEAT" ? "UNTIL" : "END"}'.`,
      rule: "unclosed-block"
    });
  }
  const audioDiagnostics = validateDivAudioCalls(code);
  if (audioDiagnostics.length > 0) {
    diagnostics.push(...audioDiagnostics);
  }
  diagnostics.sort((a, b) => a.line - b.line || a.column - b.column);
  return diagnostics;
}

// src/engine/syntaxValidator.ts
var DIV_STRUCTURE_RULE_CATALOG = [
  {
    id: "process-missing-begin",
    title: "Proceso sin BEGIN",
    description: "Todo PROCESS o FUNCTION debe declarar un bloque ejecutable BEGIN ... END.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkProcessClosure",
    autoFixable: true
  },
  {
    id: "unclosed-process",
    title: "Proceso sin END",
    description: "El bloque principal de un PROCESS o FUNCTION debe cerrarse con END.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkProcessClosure",
    autoFixable: true
  },
  {
    id: "unclosed-block",
    title: "Instrucci\xF3n sin END",
    description: "Cada bloque IF, LOOP, WHILE, FOR, SWITCH, ONEXIT o BEGIN requiere su END.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkProcessClosure",
    autoFixable: true
  },
  {
    id: "loop-without-frame",
    title: "LOOP infinito sin FRAME",
    description: "Un bucle LOOP o WHILE infinito sin FRAME; interno congela el motor DIV.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkLoopFrame",
    autoFixable: true
  },
  {
    id: "extra-end",
    title: "END sobrante",
    description: "Detecta palabras END que no corresponden a ning\xFAn bloque abierto.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkProcessClosure",
    autoFixable: true
  },
  {
    id: "unexpected-else",
    title: "ELSE sin IF abierto",
    description: "Detecta cl\xE1usulas ELSE/ELSIF fuera de un bloque IF activo.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkProcessClosure",
    autoFixable: false
  },
  {
    id: "repeat-needs-until",
    title: "REPEAT cerrado con END",
    description: "Los bucles REPEAT deben cerrarse con UNTIL (condici\xF3n); y no con END.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkProcessClosure",
    autoFixable: true
  },
  {
    id: "c-style-braces",
    title: "Llaves estilo C",
    description: "DIV usa BEGIN ... END en lugar de llaves { ... }.",
    category: "process_closure",
    defaultSeverity: "error",
    configKey: "checkProcessClosure",
    autoFixable: false
  }
];
var DIV_LINTER_PRESETS = {
  estandar: {
    enabled: true,
    preset: "estandar",
    debounceMs: 260,
    rules: {
      checkHeaderProgram: true,
      checkTyping: true,
      checkBuiltinsArgs: true,
      checkProcessClosure: true,
      checkGlobalDeclarations: true,
      checkLoopFrame: true,
      checkDuplicateDeclarations: true,
      checkAudioPrecodes: true,
      checkStyleWarnings: false
    }
  },
  estricto: {
    enabled: true,
    preset: "estricto",
    debounceMs: 200,
    rules: {
      checkHeaderProgram: true,
      checkTyping: true,
      checkBuiltinsArgs: true,
      checkProcessClosure: true,
      checkGlobalDeclarations: true,
      checkLoopFrame: true,
      checkDuplicateDeclarations: true,
      checkAudioPrecodes: true,
      checkStyleWarnings: true
    }
  },
  relajado: {
    enabled: true,
    preset: "relajado",
    debounceMs: 420,
    rules: {
      checkHeaderProgram: false,
      checkTyping: true,
      checkBuiltinsArgs: false,
      checkProcessClosure: true,
      checkGlobalDeclarations: true,
      checkLoopFrame: true,
      checkDuplicateDeclarations: false,
      checkAudioPrecodes: true,
      checkStyleWarnings: false
    }
  }
};
var DEFAULT_DIV_LINTER_CONFIG = {
  ...DIV_LINTER_PRESETS.estandar,
  rules: { ...DIV_LINTER_PRESETS.estandar.rules }
};
function createDivLinterConfig(overrides) {
  const basePreset = overrides?.preset ?? "estandar";
  const presetConfig = DIV_LINTER_PRESETS[basePreset] ?? DEFAULT_DIV_LINTER_CONFIG;
  return {
    enabled: overrides?.enabled ?? presetConfig.enabled,
    preset: basePreset,
    debounceMs: typeof overrides?.debounceMs === "number" && Number.isFinite(overrides.debounceMs) ? Math.max(80, Math.min(2e3, Math.round(overrides.debounceMs))) : presetConfig.debounceMs,
    rules: {
      ...presetConfig.rules,
      ...overrides?.rules || {}
    }
  };
}
var NUMERIC_TYPE_KEYWORDS = /* @__PURE__ */ new Set(["INT", "BYTE", "WORD", "FLOAT", "DOUBLE"]);
var STRING_TYPE_KEYWORDS = /* @__PURE__ */ new Set(["STRING", "CHAR"]);
var SECTION_TRANSITION_KEYWORDS = /* @__PURE__ */ new Set([
  "PROGRAM",
  "GLOBAL",
  "CONST",
  "LOCAL",
  "PRIVATE",
  "BEGIN",
  "PROCESS",
  "FUNCTION",
  "ONEXIT",
  "STRUCT",
  "END"
]);
var NUMERIC_BUILTIN_VARS = /* @__PURE__ */ new Set([
  "x",
  "y",
  "z",
  "graph",
  "file",
  "flags",
  "size",
  "angle",
  "alpha",
  "priority",
  "region",
  "resolution",
  "ctype",
  "cnumber",
  "fps",
  "father",
  "son",
  "bigbro",
  "smallbro"
]);
var PARENTHESES_RULES = /* @__PURE__ */ new Set([
  "unclosed-paren",
  "unmatched-paren",
  "unclosed-bracket",
  "unmatched-bracket"
]);
var GLOBAL_RULES = /* @__PURE__ */ new Set([
  "global-syntax-error",
  "global-misplaced",
  "global-missing-semicolon",
  "global-invalid-initializer",
  "declaration-with-end"
]);
var TYPING_RULES = /* @__PURE__ */ new Set([
  "type-mismatch",
  "builtin-type-mismatch",
  "builtin-arg-type",
  "incomplete-declaration",
  "duplicate-declaration"
]);
var CLOSURE_RULES = /* @__PURE__ */ new Set([
  "extra-end",
  "unexpected-else",
  "repeat-needs-until",
  "unmatched-until",
  "unclosed-block",
  "process-missing-begin",
  "unclosed-process",
  "declaration-with-end",
  "loop-without-frame",
  "c-style-braces",
  "unclosed-paren",
  "unmatched-paren"
]);
var CATEGORY_LABELS = {
  parentheses: "Par\xE9ntesis",
  process_closure: "Procesos y Bloques",
  globals: "Variables GLOBAL",
  typing: "Tipado",
  syntax: "Sintaxis DIV"
};
function isStatementBoundaryToken(tok) {
  if (!tok) return true;
  if (tok.type === "PUNCTUATION" /* PUNCTUATION */ && (tok.value === ";" || tok.value === ":" || tok.value === "}")) {
    return true;
  }
  if (tok.type === "KEYWORD" /* KEYWORD */) {
    const up = tok.value.toUpperCase();
    return [
      "GLOBAL",
      "LOCAL",
      "PRIVATE",
      "CONST",
      "BEGIN",
      "LOOP",
      "REPEAT",
      "ELSE",
      "END",
      "ONEXIT"
    ].includes(up);
  }
  return false;
}
function isSimpleLiteralEnd(tok) {
  if (!tok) return true;
  if (tok.type === "PUNCTUATION" /* PUNCTUATION */ && [";", ",", ")", "]"].includes(tok.value)) {
    return true;
  }
  if (tok.type === "KEYWORD" /* KEYWORD */) {
    return ["END", "ELSE", "ELSIF", "UNTIL", "FRAME", "PROCESS", "FUNCTION", "BEGIN"].includes(
      tok.value.toUpperCase()
    );
  }
  return false;
}
function isControlInstructionRequiringEnd(tokens, idx, inDeclSection) {
  if (inDeclSection) return { requiresEnd: false, isInfiniteWhile: false };
  const kw = tokens[idx].value.toUpperCase();
  const nextImmediate = tokens[idx + 1];
  if (nextImmediate && nextImmediate.type === "PUNCTUATION" /* PUNCTUATION */ && ["=", ".", ")", ",", ";", ":"].includes(nextImmediate.value)) {
    return { requiresEnd: false, isInfiniteWhile: false };
  }
  let pDepth = 0;
  let bodyStart = -1;
  let condStart = -1;
  let condEnd = -1;
  for (let j = idx + 1; j < tokens.length; j++) {
    if (tokens[j].value === "(") {
      if (pDepth === 0) condStart = j + 1;
      pDepth++;
    } else if (tokens[j].value === ")") {
      pDepth--;
      if (pDepth === 0) {
        condEnd = j;
        bodyStart = j + 1;
        break;
      }
    }
  }
  if (bodyStart === -1) {
    return { requiresEnd: false, isInfiniteWhile: false };
  }
  const nextTok = tokens[bodyStart];
  if (nextTok && nextTok.type === "KEYWORD" /* KEYWORD */ && nextTok.value.toUpperCase() === "BEGIN") {
    return { requiresEnd: false, isInfiniteWhile: false };
  }
  let isInfiniteWhile = false;
  if (kw === "WHILE" && condStart !== -1 && condEnd > condStart) {
    const condTokens = tokens.slice(condStart, condEnd);
    if (condTokens.length === 1) {
      const cVal = condTokens[0].value.toLowerCase();
      if (cVal === "true" || condTokens[0].type === "NUMBER" /* NUMBER */ && parseFloat(cVal) !== 0) {
        isInfiniteWhile = true;
      }
    } else if (condTokens.length === 3 && condTokens[0].value === condTokens[2].value && condTokens[1].value === "==") {
      isInfiniteWhile = true;
    }
  }
  return { requiresEnd: true, isInfiniteWhile };
}
function findUnclosedBlockInstructions(events) {
  const openers = events.filter((e) => e.kind === "open").length;
  const closers = events.filter((e) => e.kind === "close").length;
  let remainingShortfall = openers - closers;
  if (remainingShortfall <= 0) return [];
  const stack = [];
  const unclosed = [];
  for (const ev of events) {
    if (ev.kind === "open") {
      stack.push(ev.block);
      continue;
    }
    if (stack.length === 0) continue;
    const top = stack[stack.length - 1];
    if (top.column === ev.column || remainingShortfall <= 0) {
      stack.pop();
      continue;
    }
    let matchIdx = -1;
    for (let s = stack.length - 1; s >= 0; s--) {
      if (stack[s].column === ev.column) {
        const innerCount = stack.length - 1 - s;
        if (innerCount > 0 && innerCount <= remainingShortfall) {
          let allStrictlyInner = true;
          for (let k = s + 1; k < stack.length; k++) {
            if (stack[k].column <= ev.column) {
              allStrictlyInner = false;
              break;
            }
          }
          if (allStrictlyInner) {
            matchIdx = s;
          }
        }
        break;
      }
    }
    if (matchIdx !== -1) {
      const skipped = stack.splice(matchIdx + 1);
      unclosed.push(...skipped);
      remainingShortfall -= skipped.length;
      stack.pop();
    } else {
      stack.pop();
    }
  }
  if (stack.length > 0) {
    unclosed.push(...stack);
  }
  return unclosed;
}
function splitTopLevelArgs2(tokens, openParenIdx) {
  const args = [];
  let current = [];
  let pDepth = 0;
  for (let i = openParenIdx; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.value === "(") {
      pDepth++;
      if (pDepth === 1) continue;
    } else if (t.value === ")") {
      pDepth--;
      if (pDepth === 0) {
        if (current.length > 0) args.push(current);
        break;
      }
    } else if (t.value === "," && pDepth === 1) {
      args.push(current);
      current = [];
      continue;
    }
    if (pDepth >= 1) {
      current.push(t);
    }
  }
  return args;
}
function resolveCategory(diag) {
  if (diag.category) return diag.category;
  const rule = diag.rule || "";
  if (PARENTHESES_RULES.has(rule)) return "parentheses";
  if (GLOBAL_RULES.has(rule)) return "globals";
  if (TYPING_RULES.has(rule)) return "typing";
  if (CLOSURE_RULES.has(rule)) return "process_closure";
  return "syntax";
}
function resolveDefaultHint(diag) {
  if (diag.hint) return diag.hint;
  const rule = diag.rule || "";
  switch (rule) {
    case "unclosed-paren":
      return "Agrega ')' para cerrar el par\xE9ntesis pendiente en la expresi\xF3n.";
    case "unmatched-paren":
      return "Elimina este ')' sobrante o agrega '(' antes de la expresi\xF3n.";
    case "unclosed-bracket":
      return "Agrega ']' para cerrar el \xEDndice de arreglo.";
    case "unmatched-bracket":
      return "Elimina este ']' sobrante o agrega '[' para abrir el \xEDndice.";
    case "unclosed-process":
      return "Agrega 'END' al final del proceso para cerrarlo correctamente.";
    case "process-missing-begin":
      return "Agrega un bloque 'BEGIN ... END' despu\xE9s de la cabecera del proceso.";
    case "unclosed-block":
      return "Agrega 'END' despu\xE9s de las instrucciones del bloque ('IF', 'LOOP', 'WHILE', 'FOR', 'SWITCH' o 'BEGIN').";
    case "extra-end":
      return "Elimina el 'END' sobrante o verifica el cierre de tus bloques anteriores.";
    case "unexpected-else":
      return "Aseg\xFArate de que exista un bloque 'IF (...) ' abierto antes de usar 'ELSE'.";
    case "declaration-with-end":
      return "En DIV, las secciones GLOBAL/LOCAL/PRIVATE no llevan 'END' al final.";
    case "global-misplaced":
      return "Mueve la secci\xF3n 'GLOBAL' al inicio del archivo, fuera de 'BEGIN' y de cualquier 'PROCESS'.";
    case "global-missing-semicolon":
      return "Termina cada declaraci\xF3n en 'GLOBAL' con punto y coma ';'.";
    case "global-invalid-initializer":
      return "Escribe un valor o expresi\xF3n v\xE1lida despu\xE9s de '=' (ejemplo: vidas = 3;).";
    case "global-syntax-error":
      return "Formato v\xE1lido en GLOBAL: 'nombre = valor;' o 'nombre[tama\xF1o];'.";
    case "duplicate-declaration":
      return "Usa un nombre distinto o reutiliza la variable ya declarada.";
    case "loop-without-frame":
      return "Incluye 'FRAME;' dentro del bucle para ceder control de cuadro al motor DIV y evitar congelamientos.";
    case "frame-semicolon":
      return "La instrucci\xF3n 'FRAME;' debe terminar con punto y coma.";
    case "c-style-braces":
      return "DIV usa 'BEGIN ... END' en lugar de llaves '{ ... }'.";
    case "type-mismatch":
    case "builtin-type-mismatch":
    case "builtin-arg-type":
      return "Aseg\xFArate de usar n\xFAmeros o cadenas seg\xFAn el tipo esperado.";
    default:
      return "Revisa la sintaxis marcada en el editor.";
  }
}
function enrichDiagnostic(diag, srcLines) {
  const lineIndex = Math.max(0, Math.min(srcLines.length - 1, diag.line - 1));
  const lineText = srcLines[lineIndex] || "";
  const col = Math.max(1, diag.column || 1);
  let length = diag.length;
  if (!length || length < 1) {
    const rest = lineText.slice(Math.max(0, col - 1));
    const tokenMatch = rest.match(
      /^(?:[a-zA-Z_][a-zA-Z0-9_]*|"(?:\\.|[^"\\])*"|\d+(?:\.\d+)?|[()[\]{};,=])/
    );
    if (tokenMatch && tokenMatch[0].length > 0) {
      length = tokenMatch[0].length;
    } else {
      const trimmedLen = lineText.trim().length;
      length = trimmedLen > 0 ? Math.min(trimmedLen, 18) : 1;
    }
  }
  const category = resolveCategory(diag);
  const hint = resolveDefaultHint(diag);
  return {
    ...diag,
    column: col,
    length,
    endColumn: diag.endColumn ?? col + length,
    category,
    hint
  };
}
function formatDiagnosticsForAiConsole(report) {
  return report.diagnostics.map((d, idx) => {
    const category = resolveCategory(d);
    return {
      id: `diag-${d.line}-${d.column}-${d.rule || idx}`,
      severity: d.severity,
      category,
      categoryLabel: CATEGORY_LABELS[category],
      line: d.line,
      column: d.column,
      message: d.message,
      hint: resolveDefaultHint(d),
      rule: d.rule || "syntax"
    };
  });
}
function lintDivSyntax(code, configOverride) {
  const config = createDivLinterConfig(configOverride);
  const src = (code || "").replace(/\r\n/g, "\n");
  const srcLines = src.split("\n");
  if (!config.enabled || !src.trim()) {
    return {
      config,
      diagnostics: [],
      errorCount: 0,
      warningCount: 0,
      infoCount: 0,
      typingIssuesCount: 0,
      closureIssuesCount: 0,
      parenthesesIssuesCount: 0,
      globalIssuesCount: 0,
      processesAnalyzed: [],
      typedVariables: [],
      globalVariables: [],
      aiConsoleMessages: [],
      structureRuleSummary: {
        totalRulesEvaluated: DIV_STRUCTURE_RULE_CATALOG.length,
        missingEndCount: 0,
        infiniteLoopCount: 0,
        unclosedProcessesCount: 0,
        triggeredRuleIds: []
      },
      score: 100,
      isValid: true
    };
  }
  const allTokens = tokenizeDiv(src).filter(
    (t) => t.type !== "COMMENT" /* COMMENT */ && t.type !== "WHITESPACE" /* WHITESPACE */
  );
  const baseDiagnostics = validateDivSyntax(src).filter((d) => {
    const rule = d.rule || "";
    if (rule === "header-missing" && !config.rules.checkHeaderProgram) return false;
    if (rule.startsWith("audio-") && !config.rules.checkAudioPrecodes) return false;
    if (!config.rules.checkProcessClosure && [
      "extra-end",
      "unexpected-else",
      "repeat-needs-until",
      "unmatched-until",
      "unclosed-block",
      "unclosed-paren",
      "unmatched-paren"
    ].includes(rule)) {
      return false;
    }
    return true;
  });
  const extraDiagnostics = [];
  const typedVariables = [];
  const globalVariables = [];
  const globalVarTypes = /* @__PURE__ */ new Map();
  const scopeVarTypes = /* @__PURE__ */ new Map();
  const scopeDeclaredLines = /* @__PURE__ */ new Map();
  const processesAnalyzed = [];
  const unclosedProcessBeginLines = /* @__PURE__ */ new Set();
  const suppressedBaseUnclosedLines = /* @__PURE__ */ new Set();
  if (config.rules.checkProcessClosure) {
    const parenStack = [];
    const bracketStack = [];
    const PAREN_BOUNDARY_KEYWORDS = /* @__PURE__ */ new Set([
      "PROGRAM",
      "GLOBAL",
      "CONST",
      "LOCAL",
      "PRIVATE",
      "BEGIN",
      "END",
      "PROCESS",
      "FUNCTION",
      "LOOP",
      "REPEAT",
      "UNTIL",
      "SWITCH",
      "ONEXIT",
      "STRUCT"
    ]);
    for (let tIdx = 0; tIdx < allTokens.length; tIdx++) {
      const tok = allTokens[tIdx];
      const prevTok = allTokens[tIdx - 1];
      if (tok.type === "KEYWORD" /* KEYWORD */ && PAREN_BOUNDARY_KEYWORDS.has(tok.value.toUpperCase())) {
        while (parenStack.length > 0) {
          const openParen = parenStack.pop();
          extraDiagnostics.push({
            line: openParen.line,
            column: openParen.column,
            length: 1,
            endColumn: openParen.column + 1,
            severity: "error",
            category: "parentheses",
            message: `Par\xE9ntesis '(' abierto en la l\xEDnea ${openParen.line}, columna ${openParen.column} sin cerrar antes de '${tok.value.toUpperCase()}'.`,
            hint: `Agrega ')' antes de '${tok.value.toUpperCase()}' para cerrar el par\xE9ntesis de la l\xEDnea ${openParen.line}.`,
            rule: "unclosed-paren"
          });
        }
        continue;
      }
      if (tok.type !== "PUNCTUATION" /* PUNCTUATION */) continue;
      if (tok.value === ";") {
        const inForHeader = parenStack.some((p) => p.isForHeader);
        if (!inForHeader) {
          while (parenStack.length > 0) {
            const openParen = parenStack.pop();
            extraDiagnostics.push({
              line: openParen.line,
              column: openParen.column,
              length: 1,
              endColumn: openParen.column + 1,
              severity: "error",
              category: "parentheses",
              message: `Par\xE9ntesis '(' abierto en la l\xEDnea ${openParen.line}, columna ${openParen.column} sin cerrar antes de ';'.`,
              hint: `Agrega ')' antes del punto y coma ';' en la l\xEDnea ${tok.line}.`,
              rule: "unclosed-paren"
            });
          }
          while (bracketStack.length > 0) {
            const openBracket = bracketStack.pop();
            extraDiagnostics.push({
              line: openBracket.line,
              column: openBracket.column,
              length: 1,
              endColumn: openBracket.column + 1,
              severity: "error",
              category: "parentheses",
              message: `Corchete '[' abierto en la l\xEDnea ${openBracket.line}, columna ${openBracket.column} sin cerrar antes de ';'.`,
              hint: `Agrega ']' antes del punto y coma ';' en la l\xEDnea ${tok.line}.`,
              rule: "unclosed-bracket"
            });
          }
        }
        continue;
      }
      if (tok.value === "(") {
        const isForHeader = Boolean(prevTok) && prevTok.type === "KEYWORD" /* KEYWORD */ && prevTok.value.toUpperCase() === "FOR";
        parenStack.push({ line: tok.line, column: tok.column, isForHeader });
      } else if (tok.value === ")") {
        if (parenStack.length === 0) {
          extraDiagnostics.push({
            line: tok.line,
            column: tok.column,
            length: 1,
            endColumn: tok.column + 1,
            severity: "error",
            category: "parentheses",
            message: `Par\xE9ntesis de cierre ')' inesperado en la l\xEDnea ${tok.line}, columna ${tok.column}: no tiene '(' correspondiente.`,
            hint: "Elimina este ')' sobrante o agrega '(' antes de la expresi\xF3n.",
            rule: "unmatched-paren"
          });
        } else {
          parenStack.pop();
        }
      } else if (tok.value === "[") {
        bracketStack.push({ line: tok.line, column: tok.column });
      } else if (tok.value === "]") {
        if (bracketStack.length === 0) {
          extraDiagnostics.push({
            line: tok.line,
            column: tok.column,
            length: 1,
            endColumn: tok.column + 1,
            severity: "error",
            category: "parentheses",
            message: `Corchete de cierre ']' inesperado en la l\xEDnea ${tok.line}, columna ${tok.column}: no tiene '[' correspondiente.`,
            hint: "Elimina este ']' sobrante o agrega '[' para abrir el \xEDndice.",
            rule: "unmatched-bracket"
          });
        } else {
          bracketStack.pop();
        }
      }
    }
    for (const openParen of parenStack) {
      extraDiagnostics.push({
        line: openParen.line,
        column: openParen.column,
        length: 1,
        endColumn: openParen.column + 1,
        severity: "error",
        category: "parentheses",
        message: `Par\xE9ntesis '(' abierto en la l\xEDnea ${openParen.line}, columna ${openParen.column} sin cerrar con ')'.`,
        hint: `Agrega ')' para cerrar el par\xE9ntesis de la l\xEDnea ${openParen.line}.`,
        rule: "unclosed-paren"
      });
    }
    for (const openBracket of bracketStack) {
      extraDiagnostics.push({
        line: openBracket.line,
        column: openBracket.column,
        length: 1,
        endColumn: openBracket.column + 1,
        severity: "error",
        category: "parentheses",
        message: `Corchete '[' abierto en la l\xEDnea ${openBracket.line}, columna ${openBracket.column} sin cerrar con ']'.`,
        hint: `Agrega ']' para cerrar el \xEDndice iniciado en la l\xEDnea ${openBracket.line}.`,
        rule: "unclosed-bracket"
      });
    }
  }
  let currentScope = "GLOBAL";
  let inDeclarationSection = null;
  let inStructDepth = 0;
  let blockStack = [];
  let mainEvents = [];
  let processEvents = [];
  let braceLiteralDepth = 0;
  let activeProcess = null;
  const pushScopeBlock = (block) => {
    blockStack.push(block);
    if (activeProcess) {
      processEvents.push({ kind: "open", block });
    } else {
      mainEvents.push({ kind: "open", block });
    }
  };
  const recordScopeEnd = (tok) => {
    const ev = { kind: "close", line: tok.line, column: tok.column };
    if (activeProcess) {
      processEvents.push(ev);
    } else {
      mainEvents.push(ev);
    }
  };
  const getLoopWithoutFrameSeverity = (hasExit) => {
    if (config.preset === "estricto") return "error";
    if (!hasExit && config.preset !== "relajado") return "error";
    return "warning";
  };
  const getScopeMap = (scope) => {
    let m = scopeVarTypes.get(scope);
    if (!m) {
      m = /* @__PURE__ */ new Map();
      scopeVarTypes.set(scope, m);
    }
    return m;
  };
  const getDeclLinesMap = (scope) => {
    let m = scopeDeclaredLines.get(scope);
    if (!m) {
      m = /* @__PURE__ */ new Map();
      scopeDeclaredLines.set(scope, m);
    }
    return m;
  };
  const resolveVarType = (name) => {
    const lower = name.toLowerCase();
    const localMap = scopeVarTypes.get(currentScope);
    if (localMap?.has(lower)) return localMap.get(lower);
    if (globalVarTypes.has(lower)) return globalVarTypes.get(lower);
    if (NUMERIC_BUILTIN_VARS.has(lower)) return "number";
    return null;
  };
  const closeActiveProcessIfAtTop = (nextProcessLine) => {
    if (!activeProcess) return;
    if (!activeProcess.closed) {
      const openLoops = blockStack.filter(
        (b) => b.keyword === "LOOP" || b.keyword === "WHILE" && b.isInfiniteWhile
      );
      if (config.rules.checkLoopFrame) {
        for (const lp of openLoops) {
          if (!lp.hasFrame) {
            const label = lp.keyword === "LOOP" ? "LOOP" : "WHILE";
            extraDiagnostics.push({
              line: lp.line,
              column: lp.column,
              length: lp.length,
              severity: getLoopWithoutFrameSeverity(lp.hasExit),
              category: "process_closure",
              message: !lp.hasExit ? `Bucle '${label}' infinito (l\xEDnea ${lp.line}) en '${activeProcess.name}' sin 'FRAME;' interno: bloquear\xE1 el motor DIV.` : `El bucle '${label}' de la l\xEDnea ${lp.line} en '${activeProcess.name}' no contiene 'FRAME;' interno.`,
              hint: "Agrega 'FRAME;' dentro del bucle para ceder el control de cuadro al motor DIV.",
              rule: "loop-without-frame"
            });
          }
        }
      }
      if (config.rules.checkProcessClosure) {
        if (activeProcess.beginLine === null) {
          extraDiagnostics.push({
            line: activeProcess.line,
            column: activeProcess.column,
            length: activeProcess.headerLength,
            severity: "error",
            category: "process_closure",
            message: `El proceso '${activeProcess.name}' (l\xEDnea ${activeProcess.line}) no tiene bloque 'BEGIN ... END'.`,
            hint: `Agrega 'BEGIN ... END' debajo de 'PROCESS ${activeProcess.name}'.`,
            rule: "process-missing-begin"
          });
        } else {
          const attributedUnclosed = findUnclosedBlockInstructions(processEvents);
          const unclosedInner = attributedUnclosed.filter((b) => b.keyword !== "BEGIN");
          const beginUnclosed = attributedUnclosed.some((b) => b.keyword === "BEGIN");
          if (unclosedInner.length > 0 && !beginUnclosed) {
            suppressedBaseUnclosedLines.add(activeProcess.beginLine);
            for (const item of unclosedInner) {
              suppressedBaseUnclosedLines.add(item.line);
              extraDiagnostics.push({
                line: item.line,
                column: item.column,
                length: item.length,
                severity: "error",
                category: "process_closure",
                message: `Falta 'END' despu\xE9s de la instrucci\xF3n '${item.keyword}' (l\xEDnea ${item.line}) dentro de '${activeProcess.name}'.`,
                hint: `Cierra la instrucci\xF3n '${item.keyword}' de la l\xEDnea ${item.line} con su correspondiente 'END'.`,
                rule: "unclosed-block"
              });
            }
          } else {
            unclosedProcessBeginLines.add(activeProcess.beginLine);
            const contextSuffix = nextProcessLine ? ` antes de declarar el siguiente proceso en la l\xEDnea ${nextProcessLine}` : " al final del archivo";
            extraDiagnostics.push({
              line: activeProcess.line,
              column: activeProcess.column,
              length: activeProcess.headerLength,
              severity: "error",
              category: "process_closure",
              message: `Proceso '${activeProcess.name}' (l\xEDnea ${activeProcess.line}) sin su respectivo 'END'${contextSuffix}.`,
              hint: `El cuerpo 'BEGIN' (l\xEDnea ${activeProcess.beginLine}) de '${activeProcess.name}' requiere su cierre con 'END'.`,
              rule: "unclosed-process"
            });
            for (const item of unclosedInner) {
              suppressedBaseUnclosedLines.add(item.line);
              extraDiagnostics.push({
                line: item.line,
                column: item.column,
                length: item.length,
                severity: "error",
                category: "process_closure",
                message: `Bloque '${item.keyword}' (l\xEDnea ${item.line}) dentro de '${activeProcess.name}' sin su respectivo 'END'.`,
                hint: `Agrega 'END' despu\xE9s de '${item.keyword}' en la l\xEDnea ${item.line}.`,
                rule: "unclosed-block"
              });
            }
          }
        }
      }
      processesAnalyzed.push({
        name: activeProcess.name,
        line: activeProcess.line,
        beginLine: activeProcess.beginLine,
        endLine: null,
        properlyClosed: false,
        unclosedDepth: activeProcess.beginLine === null ? 1 : Math.max(1, blockStack.length)
      });
    }
    activeProcess = null;
    blockStack = [];
    processEvents = [];
  };
  const parseGlobalDeclarationStatement = (startIndex, section) => {
    let idx = startIndex;
    const firstTok = allTokens[idx];
    if (!firstTok) return idx;
    let explicitKind = null;
    let rawTypeKeyword;
    if (firstTok.type === "KEYWORD" /* KEYWORD */) {
      const up = firstTok.value.toUpperCase();
      if (NUMERIC_TYPE_KEYWORDS.has(up) || STRING_TYPE_KEYWORDS.has(up)) {
        explicitKind = NUMERIC_TYPE_KEYWORDS.has(up) ? "number" : "string";
        rawTypeKeyword = firstTok.value;
        idx++;
        const afterType = allTokens[idx];
        if (!afterType || afterType.type !== "IDENTIFIER" /* IDENTIFIER */) {
          if (config.rules.checkTyping || config.rules.checkGlobalDeclarations) {
            extraDiagnostics.push({
              line: firstTok.line,
              column: firstTok.column,
              length: firstTok.value.length,
              severity: "error",
              category: "globals",
              message: `Declaraci\xF3n global de tipo '${firstTok.value}' incompleta en la l\xEDnea ${firstTok.line}: falta el nombre de la variable.`,
              hint: `Ejemplo v\xE1lido: '${firstTok.value} vidas = 3;'`,
              rule: "incomplete-declaration"
            });
          }
          while (idx < allTokens.length) {
            const t = allTokens[idx];
            if (t.value === ";") return idx;
            if (t.type === "KEYWORD" /* KEYWORD */ && SECTION_TRANSITION_KEYWORDS.has(t.value.toUpperCase())) {
              return idx - 1;
            }
            idx++;
          }
          return idx - 1;
        }
      } else {
        if (config.rules.checkGlobalDeclarations) {
          extraDiagnostics.push({
            line: firstTok.line,
            column: firstTok.column,
            length: firstTok.value.length,
            severity: "error",
            category: "globals",
            message: `Nombre de variable global inv\xE1lido '${firstTok.value}' en la l\xEDnea ${firstTok.line}: es una palabra reservada de DIV.`,
            hint: `Usa un identificador distinto que no sea una palabra clave de DIV.`,
            rule: "global-syntax-error"
          });
        }
        while (idx < allTokens.length) {
          const t = allTokens[idx];
          if (t.value === ";") return idx;
          if (t.type === "KEYWORD" /* KEYWORD */ && SECTION_TRANSITION_KEYWORDS.has(t.value.toUpperCase())) {
            return idx - 1;
          }
          idx++;
        }
        return idx - 1;
      }
    } else if (firstTok.type !== "IDENTIFIER" /* IDENTIFIER */) {
      if (config.rules.checkGlobalDeclarations) {
        extraDiagnostics.push({
          line: firstTok.line,
          column: firstTok.column,
          length: Math.max(1, firstTok.value.length),
          severity: "error",
          category: "globals",
          message: `Declaraci\xF3n inv\xE1lida en secci\xF3n '${section}' en la l\xEDnea ${firstTok.line}: se esperaba un nombre de variable antes de '${firstTok.value}'.`,
          hint: `Declara variables globales como 'vidas = 3;' o 'puntos;'.`,
          rule: "global-syntax-error"
        });
      }
      while (idx < allTokens.length) {
        const t = allTokens[idx];
        if (t.value === ";") return idx;
        if (t.type === "KEYWORD" /* KEYWORD */ && SECTION_TRANSITION_KEYWORDS.has(t.value.toUpperCase())) {
          return idx - 1;
        }
        idx++;
      }
      return idx - 1;
    }
    while (idx < allTokens.length) {
      const idTok = allTokens[idx];
      if (!idTok || idTok.type !== "IDENTIFIER" /* IDENTIFIER */) {
        if (config.rules.checkGlobalDeclarations && idTok) {
          extraDiagnostics.push({
            line: idTok.line,
            column: idTok.column,
            length: Math.max(1, idTok.value.length),
            severity: "error",
            category: "globals",
            message: `Se esperaba un nombre de variable global v\xE1lido en la l\xEDnea ${idTok.line} tras ','.`,
            hint: "Elimina la coma sobrante o agrega el identificador de la variable.",
            rule: "global-syntax-error"
          });
        }
        return idx - 1;
      }
      const varLower = idTok.value.toLowerCase();
      const globalDeclMap = getDeclLinesMap("GLOBAL");
      if (config.rules.checkDuplicateDeclarations && globalDeclMap.has(varLower)) {
        const firstLine = globalDeclMap.get(varLower);
        extraDiagnostics.push({
          line: idTok.line,
          column: idTok.column,
          length: idTok.value.length,
          severity: config.preset === "estricto" ? "error" : "warning",
          category: "globals",
          message: `Variable global '${idTok.value}' ya declarada previamente en la l\xEDnea ${firstLine} dentro de '${section}'.`,
          hint: `Renombra '${idTok.value}' o elimina la declaraci\xF3n duplicada.`,
          rule: "duplicate-declaration"
        });
      } else {
        globalDeclMap.set(varLower, idTok.line);
      }
      let isArray = false;
      let hasInitializer = false;
      let inferredType = explicitKind ?? "dynamic";
      let scan = idx + 1;
      while (allTokens[scan]?.value === "[") {
        isArray = true;
        scan++;
        let bDepth = 1;
        while (scan < allTokens.length && bDepth > 0) {
          const v = allTokens[scan].value;
          if (v === "[") bDepth++;
          else if (v === "]") bDepth--;
          else if (v === ";") break;
          else if (allTokens[scan].type === "KEYWORD" /* KEYWORD */ && SECTION_TRANSITION_KEYWORDS.has(allTokens[scan].value.toUpperCase())) {
            break;
          }
          scan++;
        }
      }
      let lastConsumedTok = allTokens[scan - 1] || idTok;
      if (allTokens[scan]?.value === "=") {
        hasInitializer = true;
        const eqTok = allTokens[scan];
        scan++;
        const rhsFirst = allTokens[scan];
        const rhsSecond = allTokens[scan + 1];
        const rhsMissing = !rhsFirst || rhsFirst.value === ";" || rhsFirst.value === "," || rhsFirst.type === "KEYWORD" /* KEYWORD */ && SECTION_TRANSITION_KEYWORDS.has(rhsFirst.value.toUpperCase());
        if (rhsMissing) {
          if (config.rules.checkGlobalDeclarations) {
            extraDiagnostics.push({
              line: eqTok.line,
              column: eqTok.column,
              length: Math.max(1, idTok.value.length + 2),
              severity: "error",
              category: "globals",
              message: `Inicializador incompleto para la variable global '${idTok.value}' en la l\xEDnea ${eqTok.line}: falta el valor despu\xE9s de '='.`,
              hint: `Asigna un valor v\xE1lido (ejemplo: ${idTok.value} = 0;).`,
              rule: "global-invalid-initializer"
            });
          }
        } else {
          if (explicitKind) {
            if (config.rules.checkTyping) {
              if (explicitKind === "number" && rhsFirst.type === "STRING" /* STRING */) {
                extraDiagnostics.push({
                  line: rhsFirst.line,
                  column: rhsFirst.column,
                  length: rhsFirst.value.length,
                  severity: "error",
                  category: "typing",
                  message: `Error de tipado en GLOBAL: '${idTok.value}' es '${rawTypeKeyword}' (num\xE9rico) y no puede inicializarse con "${rhsFirst.value}".`,
                  rule: "type-mismatch"
                });
              } else if (explicitKind === "string" && rhsFirst.type === "NUMBER" /* NUMBER */ && isSimpleLiteralEnd(rhsSecond)) {
                extraDiagnostics.push({
                  line: rhsFirst.line,
                  column: rhsFirst.column,
                  length: rhsFirst.value.length,
                  severity: "error",
                  category: "typing",
                  message: `Error de tipado en GLOBAL: '${idTok.value}' es '${rawTypeKeyword}' (texto) y no puede inicializarse con ${rhsFirst.value}.`,
                  rule: "type-mismatch"
                });
              }
            }
          } else {
            if (rhsFirst.type === "STRING" /* STRING */ && isSimpleLiteralEnd(rhsSecond)) {
              inferredType = "string";
            } else if ((rhsFirst.type === "NUMBER" /* NUMBER */ || (rhsFirst.value === "-" || rhsFirst.value === "+") && rhsSecond?.type === "NUMBER" /* NUMBER */) && isSimpleLiteralEnd(rhsFirst.type === "NUMBER" /* NUMBER */ ? rhsSecond : allTokens[scan + 2])) {
              inferredType = "number";
            }
          }
          let pDepth = 0;
          let bDepth = 0;
          let exprPrevTok = eqTok;
          while (scan < allTokens.length) {
            const cur = allTokens[scan];
            if (cur.value === "(") pDepth++;
            else if (cur.value === ")") pDepth = Math.max(0, pDepth - 1);
            else if (cur.value === "[") bDepth++;
            else if (cur.value === "]") bDepth = Math.max(0, bDepth - 1);
            else if (pDepth === 0 && bDepth === 0) {
              if (cur.value === ";" || cur.value === ",") break;
              if (cur.type === "KEYWORD" /* KEYWORD */ && SECTION_TRANSITION_KEYWORDS.has(cur.value.toUpperCase())) {
                break;
              }
              const prevWasOperand = exprPrevTok.type === "NUMBER" /* NUMBER */ || exprPrevTok.type === "STRING" /* STRING */ || exprPrevTok.type === "IDENTIFIER" /* IDENTIFIER */ || exprPrevTok.value === ")" || exprPrevTok.value === "]";
              const curStartsNextStatement = cur.line > exprPrevTok.line && prevWasOperand && (cur.type === "IDENTIFIER" /* IDENTIFIER */ || cur.type === "KEYWORD" /* KEYWORD */ && (NUMERIC_TYPE_KEYWORDS.has(cur.value.toUpperCase()) || STRING_TYPE_KEYWORDS.has(cur.value.toUpperCase())));
              if (curStartsNextStatement) {
                break;
              }
            }
            exprPrevTok = cur;
            lastConsumedTok = cur;
            scan++;
          }
        }
      } else if (section === "CONST" && config.rules.checkGlobalDeclarations) {
        extraDiagnostics.push({
          line: idTok.line,
          column: idTok.column,
          length: idTok.value.length,
          severity: "warning",
          category: "globals",
          message: `La constante '${idTok.value}' en 'CONST' (l\xEDnea ${idTok.line}) no tiene valor asignado con '='.`,
          hint: `Inicializa las constantes al declararlas (ejemplo: ${idTok.value} = 100;).`,
          rule: "global-invalid-initializer"
        });
      }
      if (explicitKind) {
        globalVarTypes.set(varLower, explicitKind);
        typedVariables.push({
          name: idTok.value,
          declaredType: explicitKind,
          rawTypeKeyword,
          scope: "GLOBAL",
          line: idTok.line
        });
      } else if (inferredType === "number" || inferredType === "string") {
        globalVarTypes.set(varLower, inferredType);
      }
      globalVariables.push({
        name: idTok.value,
        section,
        inferredType,
        rawTypeKeyword,
        isArray,
        hasInitializer,
        line: idTok.line,
        column: idTok.column
      });
      const afterDecl = allTokens[scan];
      if (!afterDecl) {
        if (config.rules.checkGlobalDeclarations) {
          extraDiagnostics.push({
            line: lastConsumedTok.line,
            column: lastConsumedTok.column,
            length: Math.max(1, lastConsumedTok.value.length),
            severity: "error",
            category: "globals",
            message: `Falta punto y coma ';' al final de la declaraci\xF3n global '${idTok.value}' en la l\xEDnea ${lastConsumedTok.line}.`,
            hint: `Agrega ';' al final de la l\xEDnea ${lastConsumedTok.line}.`,
            rule: "global-missing-semicolon"
          });
        }
        return scan - 1;
      }
      if (afterDecl.value === ";") {
        return scan;
      }
      if (afterDecl.value === ",") {
        idx = scan + 1;
        continue;
      }
      if (!hasInitializer && afterDecl.line === idTok.line && (afterDecl.type === "NUMBER" /* NUMBER */ || afterDecl.type === "STRING" /* STRING */ || afterDecl.type === "IDENTIFIER" /* IDENTIFIER */)) {
        if (config.rules.checkGlobalDeclarations) {
          extraDiagnostics.push({
            line: idTok.line,
            column: idTok.column,
            length: idTok.value.length,
            severity: "error",
            category: "globals",
            message: `Sintaxis inv\xE1lida en declaraci\xF3n GLOBAL '${idTok.value} ${afterDecl.value}' (l\xEDnea ${idTok.line}): falta '=' antes del valor.`,
            hint: `Escribe '${idTok.value} = ${afterDecl.type === "STRING" /* STRING */ ? `"${afterDecl.value}"` : afterDecl.value};'.`,
            rule: "global-syntax-error"
          });
        }
        while (scan < allTokens.length) {
          if (allTokens[scan].value === ";") return scan;
          if (allTokens[scan].type === "KEYWORD" /* KEYWORD */ && SECTION_TRANSITION_KEYWORDS.has(allTokens[scan].value.toUpperCase())) {
            return scan - 1;
          }
          scan++;
        }
        return scan - 1;
      }
      if (config.rules.checkGlobalDeclarations) {
        extraDiagnostics.push({
          line: lastConsumedTok.line,
          column: lastConsumedTok.column,
          length: Math.max(1, lastConsumedTok.value.length),
          severity: "error",
          category: "globals",
          message: `Falta punto y coma ';' al final de la declaraci\xF3n global '${idTok.value}' en la l\xEDnea ${lastConsumedTok.line}.`,
          hint: `Agrega ';' despu\xE9s de '${lastConsumedTok.value}' en la l\xEDnea ${lastConsumedTok.line}.`,
          rule: "global-missing-semicolon"
        });
      }
      return scan - 1;
    }
    return idx - 1;
  };
  for (let i = 0; i < allTokens.length; i++) {
    const tok = allTokens[i];
    if (tok.type === "PUNCTUATION" /* PUNCTUATION */ && (tok.value === "{" || tok.value === "}")) {
      if (tok.value === "{") {
        const prev = allTokens[i - 1];
        const next = allTokens[i + 1];
        const next2 = allTokens[i + 2];
        const looksLikeObjectLiteral = prev && ["=", "[", ",", "(", ":"].includes(prev.value) || next && (next.type === "IDENTIFIER" /* IDENTIFIER */ || next.type === "STRING" /* STRING */) && next2?.value === ":" || next?.value === "}";
        if (looksLikeObjectLiteral) {
          braceLiteralDepth++;
        } else if (config.rules.checkProcessClosure) {
          extraDiagnostics.push({
            line: tok.line,
            column: tok.column,
            length: 1,
            severity: "error",
            category: "process_closure",
            message: `Llave '${tok.value}' no v\xE1lida en DIV Games Studio (l\xEDnea ${tok.line}): usa 'BEGIN ... END' en lugar de '{ ... }'.`,
            hint: "Reemplaza '{ ... }' por 'BEGIN ... END'.",
            rule: "c-style-braces"
          });
        }
      } else {
        if (braceLiteralDepth > 0) {
          braceLiteralDepth--;
        } else if (config.rules.checkProcessClosure) {
          extraDiagnostics.push({
            line: tok.line,
            column: tok.column,
            length: 1,
            severity: "error",
            category: "process_closure",
            message: `Llave '${tok.value}' no v\xE1lida en DIV Games Studio (l\xEDnea ${tok.line}): usa 'BEGIN ... END' en lugar de '{ ... }'.`,
            hint: "Reemplaza '{ ... }' por 'BEGIN ... END'.",
            rule: "c-style-braces"
          });
        }
      }
      continue;
    }
    if (tok.type === "KEYWORD" /* KEYWORD */) {
      const up = tok.value.toUpperCase();
      if (up === "PROGRAM") {
        inDeclarationSection = null;
        continue;
      }
      if (up === "STRUCT" || up === "STORE") {
        if (up === "STRUCT") inStructDepth++;
        pushScopeBlock({ keyword: up, line: tok.line, column: tok.column, length: tok.value.length });
        continue;
      }
      if (up === "GLOBAL" || up === "CONST") {
        if (config.rules.checkGlobalDeclarations && (activeProcess && !activeProcess.closed || blockStack.length > 0)) {
          extraDiagnostics.push({
            line: tok.line,
            column: tok.column,
            length: tok.value.length,
            severity: "error",
            category: "globals",
            message: `Secci\xF3n '${up}' declarada fuera de lugar en la l\xEDnea ${tok.line}: debe ir antes de 'BEGIN' y fuera de cualquier 'PROCESS'.`,
            hint: `Usa 'LOCAL' o 'PRIVATE' dentro de un proceso, o mueve '${up}' al encabezado del programa.`,
            rule: "global-misplaced"
          });
        } else {
          inDeclarationSection = up;
          currentScope = "GLOBAL";
        }
        continue;
      }
      if (up === "LOCAL" || up === "PRIVATE") {
        inDeclarationSection = up;
        continue;
      }
      if (up === "PROCESS" || up === "FUNCTION") {
        closeActiveProcessIfAtTop(tok.line);
        const nameTok = allTokens[i + 1];
        const procName = nameTok && nameTok.type === "IDENTIFIER" /* IDENTIFIER */ ? nameTok.value : "(sin_nombre)";
        const headerLength = nameTok && nameTok.type === "IDENTIFIER" /* IDENTIFIER */ && nameTok.line === tok.line ? nameTok.column + nameTok.value.length - tok.column : tok.value.length;
        currentScope = `PROC:${procName}:${tok.line}`;
        inDeclarationSection = null;
        activeProcess = {
          name: procName,
          line: tok.line,
          column: tok.column,
          headerLength,
          beginLine: null,
          endLine: null,
          closed: false
        };
        let k = i + 2;
        if (allTokens[k]?.value === "(") {
          k++;
          while (k < allTokens.length && allTokens[k].value !== ")") {
            const pt = allTokens[k];
            if (pt.type === "KEYWORD" /* KEYWORD */) {
              const ptUp = pt.value.toUpperCase();
              const nextPt = allTokens[k + 1];
              if ((NUMERIC_TYPE_KEYWORDS.has(ptUp) || STRING_TYPE_KEYWORDS.has(ptUp)) && nextPt?.type === "IDENTIFIER" /* IDENTIFIER */) {
                const kind = NUMERIC_TYPE_KEYWORDS.has(ptUp) ? "number" : "string";
                getScopeMap(currentScope).set(nextPt.value.toLowerCase(), kind);
                typedVariables.push({
                  name: nextPt.value,
                  declaredType: kind,
                  rawTypeKeyword: pt.value,
                  scope: currentScope,
                  line: nextPt.line
                });
                k += 2;
                continue;
              }
            }
            k++;
          }
        }
        continue;
      }
      if (up === "BEGIN") {
        inDeclarationSection = null;
        if (activeProcess && activeProcess.beginLine === null) {
          activeProcess.beginLine = tok.line;
        }
        pushScopeBlock({ keyword: "BEGIN", line: tok.line, column: tok.column, length: 5 });
        continue;
      }
      if (up === "LOOP") {
        pushScopeBlock({
          keyword: "LOOP",
          line: tok.line,
          column: tok.column,
          length: 4,
          hasFrame: false,
          hasExit: false
        });
        continue;
      }
      if (up === "FRAME") {
        for (let s = blockStack.length - 1; s >= 0; s--) {
          if (blockStack[s].keyword === "LOOP" || blockStack[s].isInfiniteWhile) {
            blockStack[s].hasFrame = true;
            if (blockStack[s].keyword === "LOOP") break;
          }
        }
        continue;
      }
      if (up === "BREAK" || up === "RETURN") {
        for (let s = blockStack.length - 1; s >= 0; s--) {
          if (blockStack[s].keyword === "LOOP" || blockStack[s].keyword === "WHILE") {
            blockStack[s].hasExit = true;
            break;
          }
        }
        continue;
      }
      if (up === "SWITCH" || up === "ONEXIT") {
        pushScopeBlock({ keyword: up, line: tok.line, column: tok.column, length: tok.value.length });
        continue;
      }
      if (up === "REPEAT") {
        blockStack.push({ keyword: "REPEAT", line: tok.line, column: tok.column, length: 6 });
        continue;
      }
      if (up === "UNTIL") {
        for (let s = blockStack.length - 1; s >= 0; s--) {
          if (blockStack[s].keyword === "REPEAT") {
            blockStack.splice(s, 1);
            break;
          }
        }
        continue;
      }
      if (up === "ELSE" || up === "ELSIF" || up === "ELSEIF") {
        if (config.rules.checkProcessClosure && !blockStack.some((b) => b.keyword === "IF")) {
          extraDiagnostics.push({
            line: tok.line,
            column: tok.column,
            length: tok.value.length,
            severity: "error",
            category: "process_closure",
            message: `'${up}' inesperado en la l\xEDnea ${tok.line}: no hay un bloque 'IF' abierto correspondiente.`,
            hint: "Verifica que el bloque 'IF' anterior no haya sido cerrado antes del 'ELSE'.",
            rule: "unexpected-else"
          });
        }
        continue;
      }
      if (up === "FROM") {
        const nextTok = allTokens[i + 1];
        const isVar = inDeclarationSection !== null || nextTok && nextTok.type === "PUNCTUATION" /* PUNCTUATION */ && ["=", ".", ")", ",", ";", ":"].includes(nextTok.value);
        if (!isVar) {
          pushScopeBlock({
            keyword: "FROM",
            line: tok.line,
            column: tok.column,
            length: tok.value.length,
            hasFrame: false,
            hasExit: false
          });
        }
        continue;
      }
      if (up === "IF" || up === "WHILE" || up === "FOR") {
        const ctrl = isControlInstructionRequiringEnd(
          allTokens,
          i,
          inDeclarationSection !== null
        );
        if (ctrl.requiresEnd) {
          pushScopeBlock({
            keyword: up,
            line: tok.line,
            column: tok.column,
            length: tok.value.length,
            hasFrame: false,
            hasExit: false,
            isInfiniteWhile: ctrl.isInfiniteWhile
          });
        }
        continue;
      }
      if (up === "END") {
        if (inDeclarationSection && blockStack.length === 0) {
          if (config.rules.checkProcessClosure || config.rules.checkGlobalDeclarations) {
            extraDiagnostics.push({
              line: tok.line,
              column: tok.column,
              length: 3,
              severity: "error",
              category: "globals",
              message: `La secci\xF3n '${inDeclarationSection}' no debe cerrarse con 'END' en DIV Games Studio (l\xEDnea ${tok.line}).`,
              hint: `Elimina el 'END' sobrante tras '${inDeclarationSection}'; esa secci\xF3n termina autom\xE1ticamente al empezar 'BEGIN' o un 'PROCESS'.`,
              rule: "declaration-with-end"
            });
          }
          inDeclarationSection = null;
          continue;
        }
        recordScopeEnd(tok);
        const popped = blockStack.pop();
        if (popped?.keyword === "STRUCT") {
          inStructDepth = Math.max(0, inStructDepth - 1);
        }
        if ((popped?.keyword === "LOOP" || popped?.keyword === "WHILE" && popped.isInfiniteWhile) && config.rules.checkLoopFrame && !popped.hasFrame) {
          const scopeLabel = activeProcess ? ` en '${activeProcess.name}'` : "";
          const kwLabel = popped.keyword === "LOOP" ? "LOOP" : "WHILE";
          extraDiagnostics.push({
            line: popped.line,
            column: popped.column,
            length: popped.length,
            severity: getLoopWithoutFrameSeverity(popped.hasExit),
            category: "process_closure",
            message: !popped.hasExit ? `Bucle '${kwLabel}' infinito (l\xEDnea ${popped.line})${scopeLabel} sin 'FRAME;' interno: congelar\xE1 el motor DIV.` : `Bucle '${kwLabel}' (l\xEDnea ${popped.line})${scopeLabel} sin 'FRAME;' interno (depende de salida condicional).`,
            hint: "Agrega 'FRAME;' dentro del bucle antes de 'END' para evitar que el juego se congele.",
            rule: "loop-without-frame"
          });
        }
        if (activeProcess && !activeProcess.closed && popped?.keyword === "BEGIN" && blockStack.length === 0) {
          activeProcess.closed = true;
          activeProcess.endLine = tok.line;
          processesAnalyzed.push({
            name: activeProcess.name,
            line: activeProcess.line,
            beginLine: activeProcess.beginLine,
            endLine: tok.line,
            properlyClosed: true,
            unclosedDepth: 0
          });
        }
        continue;
      }
      if ((inDeclarationSection === "GLOBAL" || inDeclarationSection === "CONST") && inStructDepth === 0) {
        i = parseGlobalDeclarationStatement(i, inDeclarationSection);
        continue;
      }
      if ((NUMERIC_TYPE_KEYWORDS.has(up) || STRING_TYPE_KEYWORDS.has(up)) && allTokens[i - 1]?.value !== ":") {
        const declaredKind = NUMERIC_TYPE_KEYWORDS.has(up) ? "number" : "string";
        const nextTok = allTokens[i + 1];
        if (config.rules.checkTyping && (!nextTok || nextTok.type === "PUNCTUATION" /* PUNCTUATION */ || nextTok.type === "OPERATOR" /* OPERATOR */)) {
          extraDiagnostics.push({
            line: tok.line,
            column: tok.column,
            length: tok.value.length,
            severity: "error",
            category: "typing",
            message: `Declaraci\xF3n de tipo '${tok.value}' incompleta en la l\xEDnea ${tok.line}: falta el nombre de la variable.`,
            rule: "incomplete-declaration"
          });
          continue;
        }
        let scan = i + 1;
        while (scan < allTokens.length) {
          const idTok = allTokens[scan];
          if (!idTok || idTok.type !== "IDENTIFIER" /* IDENTIFIER */) break;
          const varLower = idTok.value.toLowerCase();
          if (inStructDepth === 0) {
            const targetMap = currentScope === "GLOBAL" ? globalVarTypes : getScopeMap(currentScope);
            const declMap = getDeclLinesMap(currentScope);
            if (config.rules.checkDuplicateDeclarations && declMap.has(varLower)) {
              const firstLine = declMap.get(varLower);
              extraDiagnostics.push({
                line: idTok.line,
                column: idTok.column,
                length: idTok.value.length,
                severity: config.preset === "estricto" ? "error" : "warning",
                category: "typing",
                message: `Variable '${idTok.value}' ya declarada previamente en la l\xEDnea ${firstLine} dentro de ${currentScope === "GLOBAL" ? "GLOBAL" : "este proceso"}.`,
                rule: "duplicate-declaration"
              });
            } else {
              declMap.set(varLower, idTok.line);
            }
            targetMap.set(varLower, declaredKind);
            typedVariables.push({
              name: idTok.value,
              declaredType: declaredKind,
              rawTypeKeyword: tok.value,
              scope: currentScope,
              line: idTok.line
            });
          }
          scan++;
          if (allTokens[scan]?.value === "[") {
            while (scan < allTokens.length && allTokens[scan].value !== "]" && allTokens[scan].value !== ";") {
              scan++;
            }
            if (allTokens[scan]?.value === "]") scan++;
          }
          if (allTokens[scan]?.value === "=") {
            const rhsFirst = allTokens[scan + 1];
            const rhsSecond = allTokens[scan + 2];
            if (config.rules.checkTyping && rhsFirst) {
              if (declaredKind === "number" && rhsFirst.type === "STRING" /* STRING */) {
                extraDiagnostics.push({
                  line: rhsFirst.line,
                  column: rhsFirst.column,
                  length: rhsFirst.value.length,
                  severity: "error",
                  category: "typing",
                  message: `Error de tipado: '${idTok.value}' es '${tok.value}' (num\xE9rico) y no puede inicializarse con el texto "${rhsFirst.value}".`,
                  rule: "type-mismatch"
                });
              } else if (declaredKind === "string" && rhsFirst.type === "NUMBER" /* NUMBER */ && isSimpleLiteralEnd(rhsSecond)) {
                extraDiagnostics.push({
                  line: rhsFirst.line,
                  column: rhsFirst.column,
                  length: rhsFirst.value.length,
                  severity: "error",
                  category: "typing",
                  message: `Error de tipado: '${idTok.value}' es '${tok.value}' (texto) y no puede inicializarse con el n\xFAmero ${rhsFirst.value}.`,
                  rule: "type-mismatch"
                });
              }
            }
            let pD = 0;
            while (scan < allTokens.length) {
              const v = allTokens[scan].value;
              if (v === "(") pD++;
              else if (v === ")") pD = Math.max(0, pD - 1);
              else if (pD === 0 && (v === "," || v === ";")) break;
              scan++;
            }
          }
          if (allTokens[scan]?.value === ",") {
            scan++;
            continue;
          }
          break;
        }
        continue;
      }
    }
    if ((inDeclarationSection === "GLOBAL" || inDeclarationSection === "CONST") && inStructDepth === 0) {
      i = parseGlobalDeclarationStatement(i, inDeclarationSection);
      continue;
    }
    if (config.rules.checkTyping && tok.type === "IDENTIFIER" /* IDENTIFIER */ && allTokens[i + 1]?.type === "OPERATOR" /* OPERATOR */ && allTokens[i + 1].value === "=" && isStatementBoundaryToken(allTokens[i - 1])) {
      const varName = tok.value;
      const expectedType = resolveVarType(varName);
      const rhsFirst = allTokens[i + 2];
      const rhsSecond = allTokens[i + 3];
      if (expectedType && rhsFirst) {
        const isBuiltin = NUMERIC_BUILTIN_VARS.has(varName.toLowerCase()) && !scopeVarTypes.get(currentScope)?.has(varName.toLowerCase()) && !globalVarTypes.has(varName.toLowerCase());
        if (expectedType === "number" && rhsFirst.type === "STRING" /* STRING */) {
          extraDiagnostics.push({
            line: rhsFirst.line,
            column: rhsFirst.column,
            length: rhsFirst.value.length,
            severity: "error",
            category: "typing",
            message: isBuiltin ? `Error de tipado: la propiedad num\xE9rica de DIV '${varName}' no admite cadenas de texto ("${rhsFirst.value}").` : `Error de tipado: la variable num\xE9rica '${varName}' no puede recibir la cadena "${rhsFirst.value}".`,
            rule: isBuiltin ? "builtin-type-mismatch" : "type-mismatch"
          });
        } else if (expectedType === "string" && rhsFirst.type === "NUMBER" /* NUMBER */ && isSimpleLiteralEnd(rhsSecond)) {
          extraDiagnostics.push({
            line: rhsFirst.line,
            column: rhsFirst.column,
            length: rhsFirst.value.length,
            severity: "error",
            category: "typing",
            message: `Error de tipado: la variable de texto '${varName}' no puede recibir el valor num\xE9rico ${rhsFirst.value}.`,
            rule: "type-mismatch"
          });
        }
      }
    }
    if (config.rules.checkBuiltinsArgs && tok.type === "IDENTIFIER" /* IDENTIFIER */ && allTokens[i + 1]?.value === "(") {
      const fnName = tok.value.toLowerCase();
      if (DIV_BUILTINS.has(fnName)) {
        const args = splitTopLevelArgs2(allTokens, i + 1);
        const firstArg = args[0];
        if (fnName === "set_mode" && firstArg && firstArg.length === 1 && firstArg[0].type === "STRING" /* STRING */) {
          extraDiagnostics.push({
            line: firstArg[0].line,
            column: firstArg[0].column,
            length: firstArg[0].value.length,
            severity: config.preset === "estricto" ? "error" : "warning",
            category: "typing",
            message: `Tipado de argumento en 'set_mode': usa una constante de resoluci\xF3n como 'm640x480' o 'm320x200' en lugar del texto "${firstArg[0].value}".`,
            rule: "builtin-arg-type"
          });
        } else if (fnName === "set_fps" && firstArg && firstArg.length === 1 && firstArg[0].type === "STRING" /* STRING */) {
          extraDiagnostics.push({
            line: firstArg[0].line,
            column: firstArg[0].column,
            length: firstArg[0].value.length,
            severity: "error",
            category: "typing",
            message: `Tipado de argumento en 'set_fps': se esperaba un n\xFAmero entero (ej. 60), no "${firstArg[0].value}".`,
            rule: "builtin-arg-type"
          });
        } else if ((fnName === "load_fpg" || fnName === "load_snd" || fnName === "load_song" || fnName === "load_wav") && firstArg && firstArg.length === 1 && firstArg[0].type === "NUMBER" /* NUMBER */) {
          extraDiagnostics.push({
            line: firstArg[0].line,
            column: firstArg[0].column,
            length: firstArg[0].value.length,
            severity: "error",
            category: "typing",
            message: `Tipado de argumento en '${fnName}': se esperaba una ruta de archivo entre comillas (string), no ${firstArg[0].value}.`,
            rule: "builtin-arg-type"
          });
        } else if (fnName === "advance" && firstArg && firstArg.length === 1 && firstArg[0].type === "STRING" /* STRING */) {
          extraDiagnostics.push({
            line: firstArg[0].line,
            column: firstArg[0].column,
            length: firstArg[0].value.length,
            severity: "error",
            category: "typing",
            message: `Tipado de argumento en 'advance': la velocidad debe ser num\xE9rica, no "${firstArg[0].value}".`,
            rule: "builtin-arg-type"
          });
        } else if (fnName === "rand" && args.length >= 2) {
          for (const arg of [args[0], args[1]]) {
            if (arg && arg.length === 1 && arg[0].type === "STRING" /* STRING */) {
              extraDiagnostics.push({
                line: arg[0].line,
                column: arg[0].column,
                length: arg[0].value.length,
                severity: "error",
                category: "typing",
                message: `Tipado de argumento en 'rand': los l\xEDmites deben ser num\xE9ricos, no "${arg[0].value}".`,
                rule: "builtin-arg-type"
              });
            }
          }
        }
      }
    }
  }
  closeActiveProcessIfAtTop();
  if (blockStack.length > 0) {
    if (config.rules.checkLoopFrame) {
      for (const entry of blockStack) {
        if ((entry.keyword === "LOOP" || entry.keyword === "WHILE" && entry.isInfiniteWhile) && !entry.hasFrame) {
          const kwLabel = entry.keyword === "LOOP" ? "LOOP" : "WHILE";
          extraDiagnostics.push({
            line: entry.line,
            column: entry.column,
            length: entry.length,
            severity: getLoopWithoutFrameSeverity(entry.hasExit),
            category: "process_closure",
            message: !entry.hasExit ? `Bucle '${kwLabel}' infinito (l\xEDnea ${entry.line}) sin 'FRAME;' interno: congelar\xE1 la ejecuci\xF3n.` : `Bucle '${kwLabel}' (l\xEDnea ${entry.line}) sin 'FRAME;' interno.`,
            hint: "Agrega 'FRAME;' dentro del bucle antes de 'END'.",
            rule: "loop-without-frame"
          });
        }
      }
    }
    if (config.rules.checkProcessClosure && mainEvents.length > 0) {
      const mainUnclosed = findUnclosedBlockInstructions(mainEvents);
      if (mainUnclosed.length > 0) {
        for (const ev of mainEvents) {
          if (ev.kind === "open" && ev.block.keyword === "BEGIN") {
            const isBeginStillUnclosed = mainUnclosed.some(
              (u) => u.line === ev.block.line && u.keyword === "BEGIN"
            );
            if (!isBeginStillUnclosed) {
              suppressedBaseUnclosedLines.add(ev.block.line);
            }
          }
        }
        for (const item of mainUnclosed) {
          suppressedBaseUnclosedLines.add(item.line);
          extraDiagnostics.push({
            line: item.line,
            column: item.column,
            length: item.length,
            severity: "error",
            category: "process_closure",
            message: `Falta '${item.keyword === "REPEAT" ? "UNTIL" : "END"}' despu\xE9s de la instrucci\xF3n '${item.keyword}' iniciada en la l\xEDnea ${item.line}.`,
            hint: `Cierra la instrucci\xF3n '${item.keyword}' de la l\xEDnea ${item.line} con '${item.keyword === "REPEAT" ? "UNTIL (condici\xF3n);" : "END"}'.`,
            rule: "unclosed-block"
          });
        }
      }
    }
  }
  if (config.rules.checkStyleWarnings && !/\bset_mode\s*\(/i.test(src) && /\bBEGIN\b/i.test(src)) {
    extraDiagnostics.push({
      line: 1,
      column: 1,
      length: 7,
      severity: "info",
      category: "syntax",
      message: "Modo estricto: se recomienda invocar 'set_mode(m640x480);' al inicio de BEGIN.",
      hint: "Incluye set_mode(m640x480); dentro del bloque BEGIN principal.",
      rule: "style-missing-set-mode"
    });
  }
  const filteredBase = baseDiagnostics.filter((d) => {
    if (d.rule === "unclosed-block" && (unclosedProcessBeginLines.has(d.line) || suppressedBaseUnclosedLines.has(d.line))) {
      return false;
    }
    return true;
  });
  const mergedMap = /* @__PURE__ */ new Map();
  for (const diag of [...filteredBase, ...extraDiagnostics]) {
    const enriched = enrichDiagnostic(diag, srcLines);
    const key = enriched.rule === "unclosed-paren" || enriched.rule === "unmatched-paren" ? `${enriched.line}:${enriched.column}:${enriched.rule}` : `${enriched.line}:${enriched.rule || enriched.message}`;
    mergedMap.set(key, enriched);
  }
  const diagnostics = Array.from(mergedMap.values()).sort(
    (a, b) => a.line - b.line || a.column - b.column
  );
  const errorCount = diagnostics.filter((d) => d.severity === "error").length;
  const warningCount = diagnostics.filter((d) => d.severity === "warning").length;
  const infoCount = diagnostics.filter((d) => d.severity === "info").length;
  const typingIssuesCount = diagnostics.filter((d) => d.category === "typing").length;
  const closureIssuesCount = diagnostics.filter((d) => d.category === "process_closure").length;
  const parenthesesIssuesCount = diagnostics.filter((d) => d.category === "parentheses").length;
  const globalIssuesCount = diagnostics.filter((d) => d.category === "globals").length;
  const score = Math.max(0, 100 - errorCount * 18 - warningCount * 6 - infoCount * 2);
  const aiConsoleMessages = formatDiagnosticsForAiConsole({ diagnostics });
  const structureRuleSummary = {
    totalRulesEvaluated: DIV_STRUCTURE_RULE_CATALOG.length,
    missingEndCount: diagnostics.filter(
      (d) => ["unclosed-block", "unclosed-process", "process-missing-begin"].includes(d.rule || "")
    ).length,
    infiniteLoopCount: diagnostics.filter((d) => d.rule === "loop-without-frame").length,
    unclosedProcessesCount: diagnostics.filter(
      (d) => ["unclosed-process", "process-missing-begin"].includes(d.rule || "")
    ).length,
    triggeredRuleIds: Array.from(
      new Set(
        diagnostics.filter((d) => d.category === "process_closure" && d.rule).map((d) => d.rule)
      )
    )
  };
  return {
    config,
    diagnostics,
    errorCount,
    warningCount,
    infoCount,
    typingIssuesCount,
    closureIssuesCount,
    parenthesesIssuesCount,
    globalIssuesCount,
    processesAnalyzed,
    typedVariables,
    globalVariables,
    aiConsoleMessages,
    structureRuleSummary,
    score,
    isValid: errorCount === 0
  };
}

// src/engine/ai/divCodeRepair.ts
function repairDivCode(sourceCode) {
  const initialDiagnostics = lintDivSyntax(sourceCode).diagnostics;
  let code = (sourceCode || "").replace(/\r\n/g, "\n");
  const repairsMade = [];
  if (/^\s*```/m.test(code)) {
    const stripped = code.replace(/^\s*```[a-zA-Z0-9_-]*\s*\n?/gm, "").replace(/\n?\s*```\s*$/gm, "").trim();
    if (stripped !== code.trim()) {
      code = stripped;
      repairsMade.push("Limpi\xE9 marcas de bloque markdown (```) que imped\xEDan compilar.");
    }
  }
  if (!code.trim()) {
    const scaffold = `PROGRAM mi_programa;

GLOBAL
  int score = 0;

BEGIN
  set_mode(m640x480);
  set_fps(60);
  screen_color(rgb(14, 22, 36));

  write(0, 320, 220, 1, "LISTO PARA CREAR EN WXDIV");

  LOOP
    FRAME;
  END
END`;
    return {
      fixedCode: scaffold,
      changed: true,
      repairsMade: ["Cre\xE9 una estructura base v\xE1lida de PROGRAM para que puedas empezar sin errores."],
      initialDiagnostics,
      remainingDiagnostics: lintDivSyntax(scaffold).diagnostics
    };
  }
  if (!/\bPROGRAM\s+[A-Za-z_][A-Za-z0-9_]*\s*;/i.test(code)) {
    if (/^\s*PROGRAM\b[^\n;]*$/im.test(code)) {
      code = code.replace(/^(\s*PROGRAM\s+[A-Za-z_][A-Za-z0-9_]*)\s*$/im, "$1;");
      repairsMade.push("Agregu\xE9 el punto y coma ';' faltante en la cabecera PROGRAM.");
    } else if (!/\bPROGRAM\b/i.test(code)) {
      code = `PROGRAM mi_programa;

${code}`;
      repairsMade.push("A\xF1ad\xED la cabecera 'PROGRAM mi_programa;' al inicio del archivo.");
    }
  }
  const beforeFrame = code;
  code = code.replace(/\b(FRAME)\b(?![ \t]*[;(])/gi, "$1;");
  if (code !== beforeFrame) {
    repairsMade.push("Agregu\xE9 ';' despu\xE9s de instrucciones FRAME.");
  }
  const lines = code.split("\n");
  let fixedStrings = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    let inSingle = false;
    let inDouble = false;
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      const prev = c > 0 ? line[c - 1] : "";
      if (ch === "/" && line[c + 1] === "/" && !inSingle && !inDouble) {
        break;
      }
      if (ch === '"' && !inSingle && prev !== "\\") {
        inDouble = !inDouble;
      } else if (ch === "'" && !inDouble && prev !== "\\") {
        inSingle = !inSingle;
      }
    }
    if (inDouble) {
      lines[i] = line + (line.trim().endsWith(";") ? '"' : '";');
      fixedStrings++;
    } else if (inSingle) {
      lines[i] = line + (line.trim().endsWith(";") ? "'" : "';");
      fixedStrings++;
    }
  }
  if (fixedStrings > 0) {
    code = lines.join("\n");
    repairsMade.push(`Cerr\xE9 ${fixedStrings} cadena(s) de texto que quedaron abiertas.`);
  }
  const beforeTypeFix = code;
  code = code.replace(
    /\b(int|byte|word|float|double)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*"(-?\d+(?:\.\d+)?)"(\s*;)/gi,
    "$1 $2 = $3$4"
  ).replace(
    /\b(string)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(-?\d+(?:\.\d+)?)(\s*;)/gi,
    '$1 $2 = "$3"$4'
  );
  if (code !== beforeTypeFix) {
    repairsMade.push("Correg\xED literales incompatibles en declaraciones tipadas (int/string).");
  }
  for (let pass = 0; pass < 10; pass++) {
    const diags = lintDivSyntax(code).diagnostics;
    const baseAndClosureErrors = diags.filter((d) => d.severity === "error");
    if (baseAndClosureErrors.length === 0) break;
    let patchedInPass = false;
    const currentLines = code.split("\n");
    const declEnd = baseAndClosureErrors.find(
      (d) => d.rule === "declaration-with-end" || d.rule === "extra-end"
    );
    if (declEnd && currentLines[declEnd.line - 1] !== void 0) {
      currentLines[declEnd.line - 1] = currentLines[declEnd.line - 1].replace(/\bEND\b\s*;?/i, "").trimEnd();
      code = currentLines.join("\n");
      repairsMade.push(
        `Elimin\xE9 un 'END' sobrante en la l\xEDnea ${declEnd.line} (GLOBAL/PRIVATE no llevan END).`
      );
      patchedInPass = true;
      continue;
    }
    const repeatUntil = baseAndClosureErrors.find((d) => d.rule === "repeat-needs-until");
    if (repeatUntil && currentLines[repeatUntil.line - 1] !== void 0) {
      currentLines[repeatUntil.line - 1] = currentLines[repeatUntil.line - 1].replace(
        /\bEND\b/i,
        "UNTIL (false);"
      );
      code = currentLines.join("\n");
      repairsMade.push(
        `Cambi\xE9 'END' por 'UNTIL (false);' para cerrar REPEAT en la l\xEDnea ${repeatUntil.line}.`
      );
      patchedInPass = true;
      continue;
    }
    const unclosedParen = baseAndClosureErrors.find((d) => d.rule === "unclosed-paren");
    if (unclosedParen && currentLines[unclosedParen.line - 1] !== void 0) {
      const target = currentLines[unclosedParen.line - 1];
      if (target.trim().endsWith(";")) {
        currentLines[unclosedParen.line - 1] = target.replace(/;\s*$/, ");");
      } else {
        currentLines[unclosedParen.line - 1] = `${target})`;
      }
      code = currentLines.join("\n");
      repairsMade.push(`Cerr\xE9 el par\xE9ntesis ')' pendiente en la l\xEDnea ${unclosedParen.line}.`);
      patchedInPass = true;
      continue;
    }
    const unmatchedParen = baseAndClosureErrors.find((d) => d.rule === "unmatched-paren");
    if (unmatchedParen && currentLines[unmatchedParen.line - 1] !== void 0) {
      currentLines[unmatchedParen.line - 1] = currentLines[unmatchedParen.line - 1].replace(/\)/, "");
      code = currentLines.join("\n");
      repairsMade.push(`Elimin\xE9 un par\xE9ntesis ')' extra en la l\xEDnea ${unmatchedParen.line}.`);
      patchedInPass = true;
      continue;
    }
    const missingBegin = baseAndClosureErrors.find((d) => d.rule === "process-missing-begin");
    if (missingBegin && currentLines[missingBegin.line - 1] !== void 0) {
      let insertLine = missingBegin.line;
      while (insertLine < currentLines.length && /^\s*(?:PRIVATE|LOCAL|INT|FLOAT|STRING|BYTE|WORD|DOUBLE|CHAR)\b/i.test(
        currentLines[insertLine]
      )) {
        insertLine++;
      }
      currentLines.splice(insertLine, 0, "BEGIN", "    FRAME;", "END");
      code = currentLines.join("\n");
      repairsMade.push(
        `A\xF1ad\xED 'BEGIN ... FRAME; END' al proceso declarado en la l\xEDnea ${missingBegin.line}.`
      );
      patchedInPass = true;
      continue;
    }
    const unclosedBlock = [...baseAndClosureErrors].reverse().find((d) => d.rule === "unclosed-block") || baseAndClosureErrors.find((d) => d.rule === "unclosed-process");
    if (unclosedBlock) {
      let insertAt = currentLines.length;
      for (let ln = unclosedBlock.line; ln < currentLines.length; ln++) {
        if (/^\s*(PROCESS|FUNCTION)\b/i.test(currentLines[ln])) {
          insertAt = ln;
          break;
        }
      }
      currentLines.splice(insertAt, 0, "END");
      code = currentLines.join("\n");
      repairsMade.push(
        `Agregu\xE9 'END' para cerrar el bloque/proceso abierto en la l\xEDnea ${unclosedBlock.line}.`
      );
      patchedInPass = true;
      continue;
    }
    if (!patchedInPass) break;
  }
  for (let pass = 0; pass < 8; pass++) {
    const loopDiag = lintDivSyntax(code).diagnostics.find((d) => d.rule === "loop-without-frame");
    if (!loopDiag) break;
    const loopLines = code.split("\n");
    const startIdx = Math.max(0, loopDiag.line - 1);
    const openIndent = (loopLines[startIdx] || "").match(/^(\s*)/)?.[1] ?? "";
    let depth = 0;
    let insertIdx = -1;
    for (let ln = startIdx; ln < loopLines.length; ln++) {
      const cleaned = loopLines[ln].replace(/\/\/.*$/, "").replace(/"(?:\\.|[^"\\])*"/g, '""');
      const kws = cleaned.toUpperCase().match(/\b[A-Z_][A-Z0-9_]*\b/g) || [];
      for (const kw of kws) {
        if (["BEGIN", "LOOP", "IF", "WHILE", "FOR", "SWITCH", "STRUCT", "ONEXIT"].includes(kw)) {
          depth++;
        } else if (kw === "END") {
          depth--;
          if (depth <= 0) {
            insertIdx = ln;
            break;
          }
        }
      }
      if (insertIdx !== -1) break;
    }
    if (insertIdx !== -1) {
      loopLines.splice(insertIdx, 0, `${openIndent}  FRAME;`);
      code = loopLines.join("\n");
      repairsMade.push(`A\xF1ad\xED 'FRAME;' dentro del bucle en la l\xEDnea ${loopDiag.line} para evitar que el juego se congele.`);
    } else {
      loopLines.splice(startIdx + 1, 0, `${openIndent}  FRAME;`);
      code = loopLines.join("\n");
      repairsMade.push(`A\xF1ad\xED 'FRAME;' tras la l\xEDnea ${loopDiag.line} para evitar bucles infinitos sin cuadro.`);
    }
  }
  const audioFixed = repairDivAudioCalls(code);
  if (audioFixed.repairs.length > 0) {
    code = audioFixed.code;
    repairsMade.push(...audioFixed.repairs);
  }
  const remainingDiagnostics = lintDivSyntax(code).diagnostics;
  if (remainingDiagnostics.length === 0) {
    const parserFallback = validateDivSyntax(code);
    if (parserFallback.length > 0) {
      remainingDiagnostics.push(...parserFallback);
    }
  }
  return {
    fixedCode: code,
    changed: code !== sourceCode,
    repairsMade,
    initialDiagnostics,
    remainingDiagnostics
  };
}

// src/engine/sound_engine.ts
var SOUND_ENGINE_CAPABILITIES = {
  waveforms: ["sine", "square", "sawtooth", "triangle"],
  freqMinHz: 20,
  freqMaxHz: 4e3,
  durationMinSec: 0.015,
  durationMaxSec: 4,
  volumeMin: 0,
  volumeMax: 100,
  playbackRateMin: 0.25,
  playbackRateMax: 4,
  bpmMin: 40,
  bpmMax: 240,
  loopStyles: ["arcade", "adventure", "boss", "dungeon", "synthwave"]
};
var VALID_OSC_TYPES = SOUND_ENGINE_CAPABILITIES.waveforms;
function clamp(val, min, max, fallback) {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
function normalizeWaveform(waveform) {
  if (typeof waveform === "number") {
    const idx = Math.abs(Math.floor(waveform)) % VALID_OSC_TYPES.length;
    return VALID_OSC_TYPES[idx];
  }
  const s = String(waveform || "square").trim().toLowerCase();
  if (s === "sine" || s === "sin" || s === "seno") return "sine";
  if (s === "triangle" || s === "tri" || s === "triangular") return "triangle";
  if (s === "sawtooth" || s === "saw" || s === "sierra") return "sawtooth";
  return "square";
}
function isAudioUrlOrFile(input) {
  if (typeof input !== "string") return false;
  const s = input.trim();
  if (!s) return false;
  return /^(https?:\/\/|blob:|data:audio\/|\/|\.\.?\/)/i.test(s) || /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|webm)(\?.*)?$/i.test(s);
}
var WebAudioWrapper = class {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.activeOscillators = /* @__PURE__ */ new Set();
    this.loopSource = null;
    this.loopGain = null;
    this.loopElement = null;
    this.bufferCache = /* @__PURE__ */ new Map();
    this.activeLoopToken = 0;
    this.activeLoopUrl = null;
    this.unlockListenersBound = false;
    this.pendingUrlReplay = null;
    this.isMuted = false;
    this.masterVolume = 0.85;
    this.lastError = null;
  }
  getAudioContextConstructor() {
    if (typeof window === "undefined") return null;
    return window.AudioContext || window.webkitAudioContext || null;
  }
  bindGestureUnlockListeners() {
    if (this.unlockListenersBound || typeof window === "undefined") return;
    this.unlockListenersBound = true;
    const unlockHandler = () => {
      void this.ensureUnlocked().then((ok) => {
        if (ok && this.pendingUrlReplay) {
          const pending = this.pendingUrlReplay;
          this.pendingUrlReplay = null;
          this.playMusicLoopUrl(pending.url, pending.volume, pending.rate);
        }
      });
    };
    const opts = { passive: true, capture: true };
    window.addEventListener("pointerdown", unlockHandler, opts);
    window.addEventListener("keydown", unlockHandler, opts);
    window.addEventListener("touchstart", unlockHandler, opts);
  }
  ensureContext() {
    try {
      const AudioCtx = this.getAudioContextConstructor();
      if (!AudioCtx) {
        this.lastError = "Web Audio API no disponible en este entorno.";
        return null;
      }
      if (!this.ctx || this.ctx.state === "closed") {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(
          this.isMuted ? 0 : this.masterVolume,
          this.ctx.currentTime
        );
        this.masterGain.connect(this.ctx.destination);
        this.lastError = null;
      }
      this.bindGestureUnlockListeners();
      if (this.ctx.state === "suspended") {
        this.ctx.resume().then(() => {
          this.lastError = null;
        }).catch((err) => {
          this.lastError = err instanceof Error ? err.message : "AudioContext suspendido por pol\xEDtica del navegador.";
        });
      }
      return this.ctx;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : "Error inicializando AudioContext.";
      this.ctx = null;
      this.masterGain = null;
      return null;
    }
  }
  async ensureUnlocked() {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (ctx.state === "running") return true;
    try {
      await ctx.resume();
      this.lastError = null;
      return ctx.state === "running";
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : "No se pudo reanudar AudioContext.";
      return false;
    }
  }
  getStatus() {
    return {
      supported: this.getAudioContextConstructor() !== null,
      state: this.ctx ? this.ctx.state : "unavailable",
      muted: this.isMuted,
      masterVolume: Math.round(this.masterVolume * 100),
      activeLoopUrl: this.activeLoopUrl,
      isLoopPlaying: Boolean(this.loopSource || this.loopElement && !this.loopElement.paused),
      lastError: this.lastError
    };
  }
  setMasterVolume(volPercent = 85) {
    const clamped = clamp(volPercent, 0, 100, 85);
    this.masterVolume = clamped / 100;
    try {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setValueAtTime(
          this.isMuted ? 0 : this.masterVolume,
          this.ctx.currentTime
        );
      }
      if (this.loopElement) {
        this.loopElement.volume = this.isMuted ? 0 : this.masterVolume;
      }
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : "Error ajustando volumen.";
    }
    return Math.round(clamped);
  }
  setMuted(muted) {
    this.isMuted = Boolean(muted);
    try {
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setValueAtTime(
          this.isMuted ? 0 : this.masterVolume,
          this.ctx.currentTime
        );
      }
      if (this.loopElement) {
        this.loopElement.volume = this.isMuted ? 0 : this.masterVolume;
      }
    } catch {
    }
    return this.isMuted ? 1 : 0;
  }
  /**
   * Starts a looping background music track from an audio URL (mp3/wav/ogg/data-uri).
   * Gracefully handles autoplay blocks, CORS errors, and decode failures.
   */
  playMusicLoopUrl(url, volumePercent = 70, playbackRate = 1) {
    const cleanUrl = String(url || "").trim();
    if (!cleanUrl) {
      this.lastError = "URL de audio vac\xEDa.";
      return 0;
    }
    const volNorm = clamp(volumePercent, 0, 100, 70) / 100;
    const rate = clamp(playbackRate, 0.25, 4, 1);
    this.stopMusicLoopUrl();
    const token = ++this.activeLoopToken;
    this.activeLoopUrl = cleanUrl;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return 0;
    }
    if (ctx.state === "suspended") {
      this.pendingUrlReplay = { url: cleanUrl, volume: volNorm * 100, rate };
    }
    const startDecodedBuffer = (audioBuf) => {
      if (token !== this.activeLoopToken) return;
      try {
        const activeCtx = this.ensureContext();
        if (!activeCtx || !this.masterGain) return;
        const source = activeCtx.createBufferSource();
        source.buffer = audioBuf;
        source.loop = true;
        source.playbackRate.setValueAtTime(rate, activeCtx.currentTime);
        const gain = activeCtx.createGain();
        gain.gain.setValueAtTime(volNorm, activeCtx.currentTime);
        source.connect(gain);
        gain.connect(this.masterGain);
        source.start(activeCtx.currentTime);
        this.loopSource = source;
        this.loopGain = gain;
        this.lastError = null;
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : "Error reproduciendo bucle WebAudio.";
      }
    };
    const cached = this.bufferCache.get(cleanUrl);
    if (cached) {
      startDecodedBuffer(cached);
      return 1;
    }
    if (typeof fetch !== "function") {
      return this.fallbackHtmlAudioLoop(cleanUrl, volNorm, rate, token);
    }
    void fetch(cleanUrl).then((res) => {
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} al cargar audio: ${cleanUrl}`);
      }
      return res.arrayBuffer();
    }).then((arrayBuf) => {
      const activeCtx = this.ensureContext();
      if (!activeCtx) throw new Error("AudioContext no disponible.");
      return activeCtx.decodeAudioData(arrayBuf.slice(0));
    }).then((decoded) => {
      if (token !== this.activeLoopToken) return;
      this.bufferCache.set(cleanUrl, decoded);
      startDecodedBuffer(decoded);
    }).catch((err) => {
      if (token !== this.activeLoopToken) return;
      this.lastError = err instanceof Error ? err.message : "No se pudo decodificar el audio.";
      this.fallbackHtmlAudioLoop(cleanUrl, volNorm, rate, token);
    });
    return 1;
  }
  fallbackHtmlAudioLoop(url, volNorm, rate, token) {
    if (typeof Audio === "undefined" || token !== this.activeLoopToken) return 0;
    try {
      const el = new Audio(url);
      el.loop = true;
      el.volume = this.isMuted ? 0 : Math.max(0, Math.min(1, volNorm * this.masterVolume));
      el.playbackRate = rate;
      this.loopElement = el;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          this.lastError = err instanceof Error ? err.message : "Autoplay de audio bloqueado por el navegador.";
        });
      }
      return 1;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : "Error en fallback HTMLAudioElement.";
      return 0;
    }
  }
  stopMusicLoopUrl() {
    this.activeLoopToken++;
    this.activeLoopUrl = null;
    this.pendingUrlReplay = null;
    if (this.loopSource) {
      try {
        this.loopSource.stop();
      } catch {
      }
      try {
        this.loopSource.disconnect();
      } catch {
      }
      this.loopSource = null;
    }
    if (this.loopGain) {
      try {
        this.loopGain.disconnect();
      } catch {
      }
      this.loopGain = null;
    }
    if (this.loopElement) {
      try {
        this.loopElement.pause();
        this.loopElement.currentTime = 0;
      } catch {
      }
      this.loopElement = null;
    }
    return 0;
  }
  /**
   * Synthesizes a procedural SFX oscillator tone safely.
   * Accepts `duration` either in seconds (<= 10, e.g. 0.25) or milliseconds (> 10, e.g. 250).
   */
  sfxSynth(freq = 440, duration = 0.2, waveform = "square", volumePercent = 65) {
    if (this.isMuted) return 0;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return 0;
    try {
      const safeFreq = clamp(freq, 20, 4e3, 440);
      const rawDur = clamp(duration, 0.015, 5e3, 0.2);
      const durSec = clamp(rawDur > 10 ? rawDur / 1e3 : rawDur, 0.015, 4, 0.2);
      const safeVol = clamp(volumePercent, 0, 100, 65) / 100 * 0.35;
      const oscType = normalizeWaveform(waveform);
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = oscType;
      osc.frequency.setValueAtTime(safeFreq, now);
      const attack = Math.min(0.012, durSec * 0.2);
      gain.gain.setValueAtTime(1e-4, now);
      gain.gain.linearRampToValueAtTime(Math.max(1e-3, safeVol), now + attack);
      gain.gain.exponentialRampToValueAtTime(1e-4, now + durSec);
      osc.connect(gain);
      gain.connect(this.masterGain);
      this.activeOscillators.add(osc);
      osc.onended = () => {
        this.activeOscillators.delete(osc);
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {
        }
      };
      osc.start(now);
      osc.stop(now + durSec + 0.01);
      return 1;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : "Error sintetizando efecto SFX.";
      return 0;
    }
  }
  stopAll() {
    this.stopMusicLoopUrl();
    this.activeOscillators.forEach((osc) => {
      try {
        osc.stop();
        osc.disconnect();
      } catch {
      }
    });
    this.activeOscillators.clear();
  }
};
var webAudioSoundEngine = new WebAudioWrapper();

// src/engine/audioSequenceGenerator.ts
var activeEditorBridge = null;
function getDivEditorBridge() {
  return activeEditorBridge;
}
function clampFreqHz(freq) {
  return Math.round(
    Math.max(
      SOUND_ENGINE_CAPABILITIES.freqMinHz,
      Math.min(SOUND_ENGINE_CAPABILITIES.freqMaxHz, freq)
    )
  );
}
function clampDurationSec(sec) {
  const clamped = Math.max(
    SOUND_ENGINE_CAPABILITIES.durationMinSec,
    Math.min(SOUND_ENGINE_CAPABILITIES.durationMaxSec, sec)
  );
  return Number(clamped.toFixed(3));
}
function clampWaveform(wf) {
  const low = wf.trim().toLowerCase();
  if (SOUND_ENGINE_CAPABILITIES.waveforms.includes(low)) {
    return low;
  }
  return "square";
}
function clampVol(vol) {
  return sanitizeVolume(vol, 70);
}
function clampRate(rate) {
  const clamped = Math.max(
    SOUND_ENGINE_CAPABILITIES.playbackRateMin,
    Math.min(SOUND_ENGINE_CAPABILITIES.playbackRateMax, rate)
  );
  return Number(clamped.toFixed(2));
}
function safeSynthCall(freq, durationSec, waveform, volume) {
  return `sfx_synth(${clampFreqHz(freq)}, ${clampDurationSec(durationSec)}, ${JSON.stringify(
    clampWaveform(waveform)
  )}, ${clampVol(volume)});`;
}
function safeLoopCall(styleOrUrl, bpmOrVol, volOrRate, isUrl) {
  if (isUrl) {
    return `play_music_loop(${JSON.stringify(styleOrUrl)}, ${clampVol(bpmOrVol)}, ${clampRate(
      volOrRate
    )});`;
  }
  return `play_music_loop(${JSON.stringify(styleOrUrl)}, ${sanitizeBpm(
    bpmOrVol,
    120
  )}, ${clampVol(volOrRate)});`;
}
function normalizeAudioSequenceType(rawType) {
  const normalized = String(rawType || "music").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (!normalized) return "music";
  if (isAudioUrlOrFile(normalized) || normalized === "url" || normalized === "url_loop" || normalized === "stream" || normalized === "mp3" || normalized === "ogg" || normalized === "wav") {
    return "url_loop";
  }
  if (normalized.includes("boss") || normalized.includes("jefe") || normalized.includes("batalla")) {
    return "boss";
  }
  if (normalized.includes("advent") || normalized.includes("avent") || normalized.includes("rpg")) {
    return "adventure";
  }
  if (normalized.includes("dung") || normalized.includes("mazm") || normalized.includes("horror") || normalized.includes("terror")) {
    return "dungeon";
  }
  if (normalized.includes("synthwave") || normalized.includes("cyber") || normalized.includes("neon")) {
    return "synthwave";
  }
  if (normalized.includes("ambient") || normalized.includes("atm") || normalized.includes("chill")) {
    return "ambient";
  }
  if (normalized.includes("laser") || normalized.includes("disparo") || normalized.includes("shoot")) {
    return "laser";
  }
  if (normalized.includes("explos") || normalized.includes("boom") || normalized.includes("bomba")) {
    return "explosion";
  }
  if (normalized.includes("coin") || normalized.includes("moneda") || normalized.includes("gem") || normalized.includes("premio")) {
    return "coin";
  }
  if (normalized.includes("jump") || normalized.includes("salto")) {
    return "jump";
  }
  if (normalized.includes("hit") || normalized.includes("golpe") || normalized.includes("dano") || normalized.includes("impact")) {
    return "hit";
  }
  if (normalized.includes("power") || normalized.includes("mejora") || normalized.includes("levelup")) {
    return "powerup";
  }
  if (normalized.includes("blip") || normalized.includes("ui") || normalized.includes("menu") || normalized.includes("click")) {
    return "blip";
  }
  if (normalized.includes("seq") || normalized.includes("secuen") || normalized.includes("arpeg") || normalized.includes("melod")) {
    return "sequencer";
  }
  if (normalized.includes("hybrid") || normalized.includes("hibrid") || normalized.includes("full") || normalized.includes("completo")) {
    return "hybrid";
  }
  if (normalized.includes("sfx") || normalized.includes("fx") || normalized.includes("efect") || normalized.includes("synth") || normalized.includes("sonido")) {
    return "sfx";
  }
  if (normalized.includes("arcade") || normalized.includes("retro") || normalized.includes("chiptune")) {
    return "arcade";
  }
  return "music";
}
function normalizeAudioSequenceComplexity(rawComplexity) {
  if (typeof rawComplexity === "number" && Number.isFinite(rawComplexity)) {
    if (rawComplexity <= 1) return "simple";
    if (rawComplexity >= 3) return "high";
    return "medium";
  }
  const norm = String(rawComplexity || "medium").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (norm === "1" || norm === "simple" || norm === "basic" || norm === "basico" || norm === "basica" || norm === "low" || norm === "bajo" || norm === "baja" || norm === "facil" || norm === "minimo") {
    return "simple";
  }
  if (norm === "3" || norm === "high" || norm === "alto" || norm === "alta" || norm === "complex" || norm === "complejo" || norm === "compleja" || norm === "advanced" || norm === "avanzado" || norm === "avanzada" || norm === "pro" || norm === "full") {
    return "high";
  }
  return "medium";
}
function getMusicStyleParams(seqType, explicitStyle) {
  const style = explicitStyle || (seqType === "boss" ? "boss" : seqType === "adventure" || seqType === "ambient" ? "adventure" : seqType === "dungeon" ? "dungeon" : seqType === "synthwave" ? "synthwave" : "arcade");
  switch (style) {
    case "boss":
      return {
        style,
        bpm: 152,
        vol: 72,
        leadFreqs: [330, 392, 440, 523],
        bassFreqs: [110, 147],
        wave: "sawtooth"
      };
    case "adventure":
      return {
        style,
        bpm: 104,
        vol: 65,
        leadFreqs: [440, 523, 587, 659],
        bassFreqs: [165, 196],
        wave: "triangle"
      };
    case "dungeon":
      return {
        style,
        bpm: 88,
        vol: 62,
        leadFreqs: [220, 233, 294, 262],
        bassFreqs: [82, 98],
        wave: "sine"
      };
    case "synthwave":
      return {
        style,
        bpm: 124,
        vol: 70,
        leadFreqs: [440, 659, 523, 784],
        bassFreqs: [110, 131],
        wave: "sawtooth"
      };
    default:
      return {
        style: "arcade",
        bpm: 128,
        vol: 68,
        leadFreqs: [440, 523, 659, 587],
        bassFreqs: [147, 196],
        wave: "square"
      };
  }
}
function getSfxPresetSteps(seqType) {
  switch (seqType) {
    case "laser":
      return {
        label: "L\xE1ser Sintetizado",
        primaryCalls: [
          safeSynthCall(1320, 0.06, "sawtooth", 70),
          safeSynthCall(740, 0.09, "square", 62)
        ],
        accentCalls: [
          safeSynthCall(1680, 0.04, "sine", 55),
          safeSynthCall(420, 0.11, "triangle", 58)
        ]
      };
    case "explosion":
      return {
        label: "Explosi\xF3n Retro",
        primaryCalls: [
          safeSynthCall(145, 0.14, "sawtooth", 85),
          safeSynthCall(72, 0.32, "triangle", 90)
        ],
        accentCalls: [
          safeSynthCall(98, 0.24, "square", 75),
          safeSynthCall(48, 0.42, "sine", 82)
        ]
      };
    case "coin":
      return {
        label: "Moneda / Coleccionable",
        primaryCalls: [
          safeSynthCall(988, 0.07, "square", 72),
          safeSynthCall(1319, 0.18, "square", 76)
        ],
        accentCalls: [
          safeSynthCall(1568, 0.14, "triangle", 64),
          safeSynthCall(1976, 0.22, "sine", 55)
        ]
      };
    case "jump":
      return {
        label: "Salto Arcade",
        primaryCalls: [
          safeSynthCall(280, 0.06, "square", 68),
          safeSynthCall(520, 0.14, "triangle", 72)
        ],
        accentCalls: [
          safeSynthCall(760, 0.1, "sine", 58),
          safeSynthCall(390, 0.08, "square", 60)
        ]
      };
    case "hit":
      return {
        label: "Impacto / Da\xF1o",
        primaryCalls: [
          safeSynthCall(190, 0.09, "sawtooth", 78),
          safeSynthCall(110, 0.16, "square", 74)
        ],
        accentCalls: [
          safeSynthCall(82, 0.2, "triangle", 70),
          safeSynthCall(240, 0.06, "sawtooth", 65)
        ]
      };
    case "powerup":
      return {
        label: "Power-Up Ascendente",
        primaryCalls: [
          safeSynthCall(440, 0.08, "triangle", 68),
          safeSynthCall(554, 0.08, "square", 70),
          safeSynthCall(659, 0.12, "square", 74),
          safeSynthCall(880, 0.22, "sine", 78)
        ],
        accentCalls: [
          safeSynthCall(1109, 0.18, "triangle", 64),
          safeSynthCall(1319, 0.24, "sine", 60)
        ]
      };
    case "blip":
      return {
        label: "Blip de Interfaz",
        primaryCalls: [
          safeSynthCall(784, 0.045, "sine", 58),
          safeSynthCall(1047, 0.06, "triangle", 52)
        ],
        accentCalls: [
          safeSynthCall(587, 0.04, "sine", 50),
          safeSynthCall(1175, 0.05, "sine", 48)
        ]
      };
    default:
      return {
        label: "Pack SFX Sintetizados",
        primaryCalls: [
          safeSynthCall(880, 0.08, "square", 70),
          safeSynthCall(440, 0.16, "triangle", 72),
          safeSynthCall(140, 0.28, "sawtooth", 78)
        ],
        accentCalls: [
          safeSynthCall(1319, 0.14, "sine", 66),
          safeSynthCall(659, 0.18, "square", 65)
        ]
      };
  }
}
function buildBlueprint(seqType, complexity, options) {
  const isUrlLoop = seqType === "url_loop" || isAudioUrlOrFile(options?.url);
  const trackUrl = isUrlLoop && isAudioUrlOrFile(options?.url) ? String(options?.url).trim() : "assets/audio/bgm_arcade.mp3";
  const isMusicOnly = seqType === "music" || seqType === "arcade" || seqType === "adventure" || seqType === "boss" || seqType === "dungeon" || seqType === "synthwave" || seqType === "url_loop" || seqType === "ambient";
  const isSequencerOrHybrid = seqType === "sequencer" || seqType === "hybrid";
  const musicCfg = getMusicStyleParams(seqType, options?.style);
  const sfxCfg = getSfxPresetSteps(seqType);
  if (complexity === "simple") {
    if (isUrlLoop) {
      return {
        title: "Bucle Musical por URL (Simple)",
        summary: "Inicia reproducci\xF3n en bucle desde URL/archivo usando `play_music_loop(url, volumen)` y permite detenerla con `[M]`.",
        programName: "secuencia_audio_url",
        globalsBlock: `musica_activa = 1;`,
        initBlock: safeLoopCall(trackUrl, 70, 1, true),
        loopBlock: `IF (key(_m) AND is_music_loop_playing() == 1)
  stop_music_loop();
  musica_activa = 0;
END`,
        processesBlock: "",
        standaloneHudTitle: "BUCLE MUSICAL URL (SOUND_ENGINE)",
        standaloneHudHelp: "[M] DETENER MUSICA"
      };
    }
    if (isMusicOnly) {
      return {
        title: `Bucle Musical ${musicCfg.style.toUpperCase()} (Simple)`,
        summary: "Bucle musical chiptune validado con `play_music_loop()` y control r\xE1pido de pausa.",
        programName: `secuencia_bgm_${musicCfg.style}`,
        globalsBlock: `musica_activa = 1;
bgm_bpm = ${musicCfg.bpm};`,
        initBlock: safeLoopCall(musicCfg.style, musicCfg.bpm, musicCfg.vol, false),
        loopBlock: `IF (key(_m) AND is_music_loop_playing() == 1)
  stop_music_loop();
  musica_activa = 0;
END`,
        processesBlock: "",
        standaloneHudTitle: `BUCLE MUSICAL ${musicCfg.style.toUpperCase()}`,
        standaloneHudHelp: "[M] DETENER MUSICA"
      };
    }
    if (isSequencerOrHybrid) {
      return {
        title: "Secuencia H\xEDbrida Simple (BGM + sfx_synth)",
        summary: "Combina `play_music_loop()` con un acento mel\xF3dico validado mediante `sfx_synth()`.",
        programName: "secuencia_audio_hibrida",
        globalsBlock: `musica_activa = 1;
sfx_cooldown = 0;`,
        initBlock: `${safeLoopCall(musicCfg.style, musicCfg.bpm, musicCfg.vol, false)}
${safeSynthCall(
          musicCfg.leadFreqs[0],
          0.18,
          musicCfg.wave,
          65
        )}`,
        loopBlock: `IF (sfx_cooldown > 0) sfx_cooldown--; END
IF (key(_space) AND sfx_cooldown <= 0)
  ${safeSynthCall(
          musicCfg.leadFreqs[2],
          0.16,
          musicCfg.wave,
          68
        )}
  sfx_cooldown = 12;
END`,
        processesBlock: "",
        standaloneHudTitle: "SECUENCIA HIBRIDA SIMPLE",
        standaloneHudHelp: "[ESPACIO] DISPARAR SYNTH  [M] SILENCIAR"
      };
    }
    const primaryLine = sfxCfg.primaryCalls.join("\n  ");
    return {
      title: `${sfxCfg.label} (Simple)`,
      summary: "Disparo r\xE1pido y seguro de efectos WebAudio usando `sfx_synth(freq, duration, waveform, volume)`.",
      programName: `secuencia_sfx_${seqType}`,
      globalsBlock: `sfx_cooldown = 0;`,
      initBlock: sfxCfg.primaryCalls[0],
      loopBlock: `IF (sfx_cooldown > 0) sfx_cooldown--; END
IF (key(_space) AND sfx_cooldown <= 0)
  ${primaryLine}
  sfx_cooldown = 14;
END`,
      processesBlock: "",
      standaloneHudTitle: `SINTETIZADOR ${sfxCfg.label.toUpperCase()}`,
      standaloneHudHelp: "[ESPACIO] REPRODUCIR SFX_SYNTH"
    };
  }
  if (complexity === "medium") {
    if (isMusicOnly || isSequencerOrHybrid) {
      const loopStartLine = isUrlLoop ? safeLoopCall(trackUrl, 72, 1, true) : safeLoopCall(musicCfg.style, musicCfg.bpm, musicCfg.vol, false);
      return {
        title: `Controlador BGM + Synth (${isUrlLoop ? "URL" : musicCfg.style}, Medio)`,
        summary: "Proceso dedicado `controlador_bgm_loop()` que gestiona `play_music_loop()`, pausa/reanudaci\xF3n con `[M]` y acentos arm\xF3nicos `sfx_synth()` sin saturar el audio.",
        programName: `audio_ctrl_${isUrlLoop ? "url" : musicCfg.style}`,
        globalsBlock: `musica_activa = 1;
bgm_paso = 0;`,
        initBlock: loopStartLine,
        loopBlock: "",
        processesBlock: `PROCESS controlador_bgm_loop()
PRIVATE
  bloqueo_tecla = 0;
  tick_paso = 0;
BEGIN
  LOOP
    IF (bloqueo_tecla > 0)
      bloqueo_tecla--;
    END
    IF (key(_m) AND bloqueo_tecla <= 0)
      bloqueo_tecla = 16;
      IF (musica_activa == 1)
        musica_activa = 0;
        stop_music_loop();
      ELSE
        musica_activa = 1;
        ${loopStartLine}
      END
    END
    IF (key(_1) AND bloqueo_tecla <= 0)
      bloqueo_tecla = 10;
      ${safeSynthCall(musicCfg.leadFreqs[0], 0.14, musicCfg.wave, 66)}
    END
    IF (key(_2) AND bloqueo_tecla <= 0)
      bloqueo_tecla = 10;
      ${safeSynthCall(musicCfg.leadFreqs[2], 0.16, "triangle", 68)}
    END
    IF (musica_activa == 1)
      tick_paso++;
      IF (tick_paso >= 18)
        tick_paso = 0;
        bgm_paso = (bgm_paso + 1) % 4;
        IF (bgm_paso == 0)
          ${safeSynthCall(musicCfg.bassFreqs[0], 0.14, "triangle", 42)}
        ELSE
          IF (bgm_paso == 2)
            ${safeSynthCall(musicCfg.bassFreqs[1], 0.12, "sine", 40)}
          END
        END
      END
    END
    FRAME;
  END
END`,
        standaloneHudTitle: `CONTROLADOR DE AUDIO ${musicCfg.style.toUpperCase()}`,
        standaloneHudHelp: "[M] PLAY/STOP BUCLE  [1/2] DISPARAR ACENTOS SYNTH"
      };
    }
    return {
      title: `Controlador ${sfxCfg.label} (Medio)`,
      summary: "Proceso `controlador_sfx_synth()` con anti-rebote y m\xFAltiples capas de frecuencia/forma de onda compatibles con `sound_engine.ts`.",
      programName: `ctrl_sfx_${seqType}`,
      globalsBlock: `sfx_contador = 0;
sfx_activo = 1;`,
      initBlock: sfxCfg.primaryCalls[0],
      loopBlock: "",
      processesBlock: `PROCESS controlador_sfx_synth()
PRIVATE
  cooldown = 0;
BEGIN
  LOOP
    IF (cooldown > 0)
      cooldown--;
    END
    IF (key(_space) AND cooldown <= 0)
      cooldown = 12;
      sfx_contador++;
      ${sfxCfg.primaryCalls.join("\n      ")}
    END
    IF (key(_1) AND cooldown <= 0)
      cooldown = 10;
      sfx_contador++;
      ${sfxCfg.accentCalls[0]}
    END
    IF (key(_2) AND cooldown <= 0)
      cooldown = 10;
      sfx_contador++;
      ${sfxCfg.accentCalls[1] || sfxCfg.primaryCalls[0]}
    END
    FRAME;
  END
END`,
      standaloneHudTitle: `SINTETIZADOR INTERACTIVO: ${sfxCfg.label.toUpperCase()}`,
      standaloneHudHelp: "[ESPACIO] EFECTO PRINCIPAL  [1/2] VARIACIONES WAVEFORM"
    };
  }
  const startMusicCmd = isUrlLoop ? safeLoopCall(trackUrl, 72, 1, true) : safeLoopCall(musicCfg.style, musicCfg.bpm, musicCfg.vol, false);
  return {
    title: `Secuenciador Polif\xF3nico & Motor Audio (${isUrlLoop ? "URL" : seqType.toUpperCase()}, Avanzado)`,
    summary: "Arquitectura completa con `play_music_loop()`, bus de estado global y proceso secuenciador de 8 pasos con 4 formas de onda (`square`, `triangle`, `sawtooth`, `sine`) + disparos `sfx_synth()`.",
    programName: `motor_audio_avanzado_${isUrlLoop ? "url" : seqType}`,
    globalsBlock: `musica_activa = 1;
secuencia_paso = 0;
secuencia_velocidad = 10;
ultimo_tono_hz = ${musicCfg.leadFreqs[0]};
fx_disparados = 0;`,
    initBlock: startMusicCmd,
    loopBlock: "",
    processesBlock: `PROCESS secuenciador_sfx_synth()
PRIVATE
  tick = 0;
  key_lock = 0;
  modo_synth = 1;
BEGIN
  LOOP
    IF (key_lock > 0)
      key_lock--;
    END

    IF (key(_m) AND key_lock <= 0)
      key_lock = 16;
      IF (is_music_loop_playing() == 1 OR musica_activa == 1)
        musica_activa = 0;
        stop_music_loop();
      ELSE
        musica_activa = 1;
        ${startMusicCmd}
      END
    END

    IF (key(_up) AND key_lock <= 0)
      key_lock = 8;
      IF (secuencia_velocidad > 4)
        secuencia_velocidad--;
      END
    END
    IF (key(_down) AND key_lock <= 0)
      key_lock = 8;
      IF (secuencia_velocidad < 24)
        secuencia_velocidad++;
      END
    END

    IF (key(_space) AND key_lock <= 0)
      key_lock = 10;
      fx_disparados++;
      ${sfxCfg.primaryCalls.join("\n      ")}
    END
    IF (key(_1) AND key_lock <= 0)
      key_lock = 10;
      modo_synth = 1;
      fx_disparados++;
      ${safeSynthCall(988, 0.08, "square", 72)}
      ${safeSynthCall(1319, 0.16, "triangle", 74)}
    END
    IF (key(_2) AND key_lock <= 0)
      key_lock = 10;
      modo_synth = 2;
      fx_disparados++;
      ${safeSynthCall(1320, 0.06, "sawtooth", 72)}
      ${safeSynthCall(660, 0.1, "square", 66)}
    END
    IF (key(_3) AND key_lock <= 0)
      key_lock = 12;
      modo_synth = 3;
      fx_disparados++;
      ${safeSynthCall(140, 0.14, "sawtooth", 82)}
      ${safeSynthCall(70, 0.28, "triangle", 85)}
    END

    IF (musica_activa == 1)
      tick++;
      IF (tick >= secuencia_velocidad)
        tick = 0;
        secuencia_paso = (secuencia_paso + 1) % 8;

        IF (secuencia_paso == 0)
          ultimo_tono_hz = ${musicCfg.leadFreqs[0]};
          ${safeSynthCall(musicCfg.leadFreqs[0], 0.14, musicCfg.wave, 52)}
          ${safeSynthCall(musicCfg.bassFreqs[0], 0.18, "triangle", 46)}
        END
        IF (secuencia_paso == 2)
          ultimo_tono_hz = ${musicCfg.leadFreqs[1]};
          ${safeSynthCall(musicCfg.leadFreqs[1], 0.12, "square", 48)}
        END
        IF (secuencia_paso == 4)
          ultimo_tono_hz = ${musicCfg.leadFreqs[2]};
          ${safeSynthCall(musicCfg.leadFreqs[2], 0.15, "sawtooth", 50)}
          ${safeSynthCall(musicCfg.bassFreqs[1], 0.18, "sine", 44)}
        END
        IF (secuencia_paso == 6)
          ultimo_tono_hz = ${musicCfg.leadFreqs[3]};
          ${safeSynthCall(musicCfg.leadFreqs[3], 0.16, "triangle", 48)}
        END
      END
    END

    FRAME;
  END
END`,
    standaloneHudTitle: `MOTOR AUDIO AVANZADO (${isUrlLoop ? "URL LOOP" : musicCfg.style.toUpperCase()})`,
    standaloneHudHelp: "[M] PLAY/STOP BUCLE  [ARRIBA/ABAJO] TEMPO  [ESPACIO/1/2/3] SFX_SYNTH"
  };
}
function buildStandaloneProgramFromBlueprint(bp) {
  const procMatch = bp.processesBlock.match(/\bPROCESS\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/i);
  const spawnLine = procMatch ? `  ${procMatch[1]}();` : "";
  const lines = [
    `PROGRAM ${bp.programName};`,
    "",
    "GLOBAL",
    ...bp.globalsBlock.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => `  ${l}`),
    "",
    "BEGIN",
    "  set_mode(m640x480);",
    "  set_fps(60);",
    "  screen_color(rgb(14, 20, 38));",
    `  write(0, 24, 24, 0, ${JSON.stringify(bp.standaloneHudTitle)});`,
    `  write(0, 24, 52, 0, ${JSON.stringify(bp.standaloneHudHelp)});`
  ];
  if (bp.initBlock.trim()) {
    for (const l of bp.initBlock.split("\n")) {
      if (l.trim()) lines.push(`  ${l.trim()}`);
    }
  }
  if (spawnLine) {
    lines.push(spawnLine);
  }
  lines.push("  LOOP");
  if (bp.loopBlock.trim()) {
    for (const l of bp.loopBlock.split("\n")) {
      if (l.trim()) lines.push(`    ${l.trim()}`);
    }
  }
  lines.push("    FRAME;");
  lines.push("  END");
  lines.push("END");
  if (bp.processesBlock.trim()) {
    lines.push("");
    lines.push(bp.processesBlock.trim());
  }
  return lines.join("\n");
}
function buildSnippetFromBlueprint(bp) {
  const parts = [];
  if (bp.initBlock.trim()) parts.push(bp.initBlock.trim());
  if (bp.loopBlock.trim()) parts.push(bp.loopBlock.trim());
  if (bp.processesBlock.trim()) parts.push(bp.processesBlock.trim());
  return parts.join("\n\n").trim();
}
function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
function mergeAudioBlueprintIntoProgram(existingCode, bp) {
  const existing = (existingCode || "").trim();
  if (!existing || !/\bPROGRAM\s+[a-zA-Z0-9_]+/i.test(existing)) {
    return buildStandaloneProgramFromBlueprint(bp);
  }
  let updated = existing;
  const globalLines = bp.globalsBlock.split("\n").map((l) => l.trim()).filter(Boolean);
  const missingGlobals = [];
  for (const gLine of globalLines) {
    const varMatch = gLine.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=/);
    if (varMatch) {
      const varName = varMatch[1];
      if (!new RegExp(`\\b${escapeRegExp(varName)}\\b`, "i").test(updated)) {
        missingGlobals.push(`  ${gLine}`);
      }
    }
  }
  if (missingGlobals.length > 0) {
    if (/\bGLOBAL\b/i.test(updated)) {
      updated = updated.replace(/\bGLOBAL\b/i, `GLOBAL
${missingGlobals.join("\n")}`);
    } else {
      updated = updated.replace(
        /(\bBEGIN\b)/i,
        `GLOBAL
${missingGlobals.join("\n")}

$1`
      );
    }
  }
  const procMatch = bp.processesBlock.match(/\bPROCESS\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/i);
  const procName = procMatch ? procMatch[1] : null;
  const initLinesToInsert = [];
  if (bp.initBlock.trim()) {
    for (const line of bp.initBlock.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      if (/^play_music_loop\s*\(/i.test(trimmed) && /\bplay_music_loop\s*\(/i.test(updated)) {
        continue;
      }
      initLinesToInsert.push(`  ${trimmed}`);
    }
  }
  if (procName && !new RegExp(`\\b${escapeRegExp(procName)}\\s*\\(`, "i").test(updated)) {
    initLinesToInsert.push(`  ${procName}();`);
  }
  if (initLinesToInsert.length > 0) {
    if (/\bLOOP\b/i.test(updated)) {
      updated = updated.replace(
        /(\bLOOP\b)/i,
        `${initLinesToInsert.join("\n")}

  $1`
      );
    } else if (/\bBEGIN\b/i.test(updated)) {
      updated = updated.replace(
        /(\bBEGIN\b)/i,
        `$1
${initLinesToInsert.join("\n")}`
      );
    }
  }
  if (bp.loopBlock.trim()) {
    const loopLines = bp.loopBlock.split("\n").map((l) => `    ${l.trimEnd()}`).join("\n");
    const firstFrameIdx = updated.search(/\bFRAME\s*;/i);
    if (firstFrameIdx >= 0) {
      updated = updated.slice(0, firstFrameIdx) + loopLines + "\n    " + updated.slice(firstFrameIdx);
    }
  }
  if (bp.processesBlock.trim() && procName) {
    if (!new RegExp(`\\bPROCESS\\s+${escapeRegExp(procName)}\\b`, "i").test(updated)) {
      updated = `${updated}

${bp.processesBlock.trim()}`;
    }
  }
  return updated;
}
function collectUsedAudioFunctions(code) {
  const candidates = [
    "play_music_loop",
    "stop_music_loop",
    "is_music_loop_playing",
    "sfx_synth"
  ];
  return candidates.filter((fn) => new RegExp(`\\b${fn}\\s*\\(`, "i").test(code));
}
function validateAndCleanDivAudioCode(code) {
  let fixed = repairDivAudioCalls(code).code;
  const syntaxDiags = validateDivSyntax(fixed);
  if (syntaxDiags.length > 0) {
    const repaired = repairDivCode(fixed);
    if (repaired.remainingDiagnostics.length <= syntaxDiags.length) {
      fixed = repaired.fixedCode;
    }
  }
  const finalSyntax = validateDivSyntax(fixed);
  const finalAudio = validateDivAudioCalls(fixed);
  return {
    code: fixed,
    diagnostics: [...finalSyntax, ...finalAudio]
  };
}
function generate_audio_sequence(type = "music", complexity = "medium", options) {
  const normType = normalizeAudioSequenceType(type);
  const normComplexity = normalizeAudioSequenceComplexity(complexity);
  const bp = buildBlueprint(normType, normComplexity, options);
  const rawSnippet = buildSnippetFromBlueprint(bp);
  const rawProgram = buildStandaloneProgramFromBlueprint(bp);
  const cleanedSnippet = repairDivAudioCalls(rawSnippet).code;
  const validatedProgram = validateAndCleanDivAudioCode(rawProgram);
  const bridge = getDivEditorBridge();
  const effectiveCurrentCode = options?.currentCode !== void 0 ? options.currentCode : bridge?.getCurrentCode() || "";
  const isBlankOrMinimalEditor = !effectiveCurrentCode.trim() || !/\bPROGRAM\s+/i.test(effectiveCurrentCode) || /\bPROGRAM\s+(?:MiPrograma|mi_programa)\b/i.test(effectiveCurrentCode) && effectiveCurrentCode.trim().length < 220 && !/\bPROCESS\s+/i.test(effectiveCurrentCode);
  const rawMerged = isBlankOrMinimalEditor ? validatedProgram.code : mergeAudioBlueprintIntoProgram(effectiveCurrentCode, bp);
  const validatedMerged = validateAndCleanDivAudioCode(rawMerged);
  const shouldInject = options?.inject !== false;
  let injected = false;
  let injectionMode = "none";
  if (shouldInject) {
    const applyFullFn = options?.onApplyFullCode || bridge?.applyFullCode;
    const insertFn = options?.onInsertCode || bridge?.insertCode;
    if (applyFullFn && validatedMerged.diagnostics.length === 0) {
      applyFullFn(validatedMerged.code);
      injected = true;
      injectionMode = isBlankOrMinimalEditor ? "full_program" : "merged";
    } else if (insertFn) {
      insertFn(cleanedSnippet);
      injected = true;
      injectionMode = "snippet_inserted";
    }
  }
  const finalDiagSource = injectionMode === "merged" ? validatedMerged : validatedProgram;
  const result = {
    ok: finalDiagSource.diagnostics.length === 0,
    type: normType,
    complexity: normComplexity,
    title: bp.title,
    summary: bp.summary,
    snippet: cleanedSnippet,
    programCode: validatedProgram.code,
    mergedCode: validatedMerged.code,
    injected,
    injectionMode,
    functionsUsed: collectUsedAudioFunctions(validatedProgram.code),
    soundEngineConstraints: {
      freqRangeHz: [
        SOUND_ENGINE_CAPABILITIES.freqMinHz,
        SOUND_ENGINE_CAPABILITIES.freqMaxHz
      ],
      durationRangeSec: [
        SOUND_ENGINE_CAPABILITIES.durationMinSec,
        SOUND_ENGINE_CAPABILITIES.durationMaxSec
      ],
      waveforms: SOUND_ENGINE_CAPABILITIES.waveforms,
      volumeRange: [
        SOUND_ENGINE_CAPABILITIES.volumeMin,
        SOUND_ENGINE_CAPABILITIES.volumeMax
      ],
      playbackRateRange: [
        SOUND_ENGINE_CAPABILITIES.playbackRateMin,
        SOUND_ENGINE_CAPABILITIES.playbackRateMax
      ]
    },
    diagnostics: finalDiagSource.diagnostics
  };
  if (injected && typeof window !== "undefined" && typeof CustomEvent !== "undefined") {
    try {
      window.dispatchEvent(
        new CustomEvent("wxdiv_audio_sequence_generated", { detail: result })
      );
    } catch {
    }
  }
  return result;
}

// src/engine/graphics.ts
var DEFAULT_PALETTE = [
  "#00000000",
  // 0: Transparent
  "#000000",
  // 1: Black
  "#ffffff",
  // 2: White
  "#e11d48",
  // 3: Red
  "#f97316",
  // 4: Orange
  "#eab308",
  // 5: Yellow
  "#22c55e",
  // 6: Green
  "#06b6d4",
  // 7: Cyan
  "#3b82f6",
  // 8: Blue
  "#8b5cf6",
  // 9: Purple
  "#ec4899",
  // 10: Pink
  "#78716c",
  // 11: Gray
  "#38bdf8",
  // 12: Sky Blue
  "#a855f7",
  // 13: Neon Violet
  "#10b981",
  // 14: Emerald
  "#64748b"
  // 15: Slate
];
function createGraphicCanvas(graphic) {
  const canvas = document.createElement("canvas");
  canvas.width = graphic.width;
  canvas.height = graphic.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  ctx.clearRect(0, 0, graphic.width, graphic.height);
  const palette = graphic.palette || DEFAULT_PALETTE;
  for (let y = 0; y < graphic.height; y++) {
    for (let x = 0; x < graphic.width; x++) {
      const colorIndex = graphic.pixels[y]?.[x] ?? 0;
      if (colorIndex !== 0) {
        const color = palette[colorIndex] || "#ffffff";
        ctx.fillStyle = color;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return canvas;
}
function createPixelMatrix(w, h, pattern) {
  const grid = [];
  for (let y = 0; y < h; y++) {
    const row = [];
    for (let x = 0; x < w; x++) {
      row.push(pattern(x, y));
    }
    grid.push(row);
  }
  return grid;
}
function getDefaultFPG() {
  const fpg = [
    // 1: Spaceship Player (Cyan/Blue starfighter)
    {
      id: 1,
      name: "nave_player",
      width: 20,
      height: 20,
      cx: 10,
      cy: 10,
      cpoints: [{ x: 10, y: 10, id: 0 }, { x: 10, y: 2, id: 1 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(20, 20, (x, y) => {
        if (x === 10 && y >= 2 && y <= 5) return 7;
        if (Math.abs(x - 10) <= 1 && y >= 6 && y <= 10) return 12;
        if (Math.abs(x - 10) <= 2 && y >= 11 && y <= 16) return 8;
        if (Math.abs(x - 10) <= y - 8 && y >= 9 && y <= 16) return 8;
        if (Math.abs(x - 10) === y - 8 && y >= 9 && y <= 17) return 2;
        if ((x === 8 || x === 12) && y === 17) return 4;
        if ((x === 8 || x === 12) && y === 18) return 5;
        return 0;
      })
    },
    // 2: Laser Shot
    {
      id: 2,
      name: "disparo_laser",
      width: 8,
      height: 14,
      cx: 4,
      cy: 7,
      cpoints: [{ x: 4, y: 7, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(8, 14, (x, y) => {
        if (x >= 3 && x <= 4 && y >= 1 && y <= 12) return 5;
        if (x >= 2 && x <= 5 && y >= 2 && y <= 11) return 3;
        return 0;
      })
    },
    // 3: Alien Enemy 1 (Invader Classic)
    {
      id: 3,
      name: "alien_rojo",
      width: 18,
      height: 14,
      cx: 9,
      cy: 7,
      cpoints: [{ x: 9, y: 7, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(18, 14, (x, y) => {
        if ((x === 5 || x === 12) && y === 1) return 3;
        if ((x === 6 || x === 11) && y === 2) return 3;
        if (x >= 4 && x <= 13 && y >= 3 && y <= 7) {
          if ((x === 6 || x === 11) && (y === 4 || y === 5)) return 2;
          return 3;
        }
        if (x >= 3 && x <= 14 && y >= 8 && y <= 10) {
          if ((x === 8 || x === 9) && y === 9) return 0;
          return 3;
        }
        if ((x === 4 || x === 7 || x === 10 || x === 13) && y === 11) return 4;
        if ((x === 3 || x === 14) && y === 12) return 4;
        return 0;
      })
    },
    // 4: Alien Enemy 2 (Purple Saucer)
    {
      id: 4,
      name: "alien_purpura",
      width: 20,
      height: 14,
      cx: 10,
      cy: 7,
      cpoints: [{ x: 10, y: 7, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(20, 14, (x, y) => {
        if (x >= 8 && x <= 11 && y >= 2 && y <= 4) return 7;
        if (x >= 4 && x <= 15 && y >= 5 && y <= 8) return 9;
        if (x >= 2 && x <= 17 && y >= 7 && y <= 9) return 13;
        if ((x === 4 || x === 7 || x === 10 || x === 13 || x === 16) && y === 8) return 5;
        if ((x === 7 || x === 12) && y >= 10 && y <= 12) return 10;
        return 0;
      })
    },
    // 5: Explosion Frame A
    {
      id: 5,
      name: "explosion_1",
      width: 16,
      height: 16,
      cx: 8,
      cy: 8,
      cpoints: [{ x: 8, y: 8, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(16, 16, (x, y) => {
        const d = Math.hypot(x - 8, y - 8);
        if (d <= 3) return 2;
        if (d <= 5) return 5;
        if (d <= 7) return 4;
        return 0;
      })
    },
    // 6: Explosion Frame B
    {
      id: 6,
      name: "explosion_2",
      width: 22,
      height: 22,
      cx: 11,
      cy: 11,
      cpoints: [{ x: 11, y: 11, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(22, 22, (x, y) => {
        const d = Math.hypot(x - 11, y - 11);
        if (d <= 4) return 5;
        if (d <= 8 && ((x + y) % 2 === 0 || d <= 6)) return 3;
        if (d <= 10 && x * y % 5 === 0) return 4;
        return 0;
      })
    },
    // 7: Asteroid / Rock
    {
      id: 7,
      name: "asteroide",
      width: 22,
      height: 22,
      cx: 11,
      cy: 11,
      cpoints: [{ x: 11, y: 11, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(22, 22, (x, y) => {
        const d = Math.hypot(x - 11, y - 11);
        const noise = Math.sin(x * 1.5) * Math.cos(y * 1.5) * 2;
        if (d + noise <= 8) {
          if (x === 8 && y === 9 || x === 14 && y === 13 || x === 10 && y === 15) return 1;
          if (x < 9 && y < 9) return 15;
          return 11;
        }
        return 0;
      })
    },
    // 8: Coin / Collectible Gold
    {
      id: 8,
      name: "moneda_oro",
      width: 14,
      height: 14,
      cx: 7,
      cy: 7,
      cpoints: [{ x: 7, y: 7, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(14, 14, (x, y) => {
        const d = Math.hypot(x - 7, y - 7);
        if (d <= 5) {
          if (d <= 2) return 2;
          if (x >= 6 && x <= 8 && y >= 5 && y <= 9) return 4;
          return 5;
        }
        if (d <= 6) return 4;
        return 0;
      })
    },
    // 9: Platform / Brick Tile
    {
      id: 9,
      name: "bloque_plataforma",
      width: 24,
      height: 16,
      cx: 12,
      cy: 8,
      cpoints: [{ x: 12, y: 8, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(24, 16, (x, y) => {
        if (y === 0 || y === 1) return 6;
        if (y === 15 || x === 0 || x === 23) return 1;
        if (y === 8 && x % 8 === 0) return 1;
        return (x + y) % 3 === 0 ? 11 : 15;
      })
    },
    // 10: Knight / Hero Sprite
    {
      id: 10,
      name: "caballero_heroe",
      width: 18,
      height: 22,
      cx: 9,
      cy: 11,
      cpoints: [{ x: 9, y: 11, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(18, 22, (x, y) => {
        if (x >= 8 && x <= 10 && y >= 1 && y <= 3) return 3;
        if (x >= 7 && x <= 11 && y >= 4 && y <= 7) {
          if (y === 6 && (x === 8 || x === 10)) return 7;
          return 15;
        }
        if (x >= 6 && x <= 12 && y >= 8 && y <= 15) return 8;
        if (x === 14 && y >= 7 && y <= 16) return 2;
        if (x === 14 && y === 17) return 5;
        if ((x === 7 || x === 11) && y >= 16 && y <= 20) return 15;
        if (x >= 6 && x <= 7 && y === 21 || x >= 11 && x <= 12 && y === 21) return 4;
        return 0;
      })
    },
    // 11: Cyber Ball
    {
      id: 11,
      name: "pelota_cyber",
      width: 12,
      height: 12,
      cx: 6,
      cy: 6,
      cpoints: [{ x: 6, y: 6, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(12, 12, (x, y) => {
        const d = Math.hypot(x - 6, y - 6);
        if (d <= 3) return 2;
        if (d <= 5) return 7;
        return 0;
      })
    },
    // 12: Paddle Cyber
    {
      id: 12,
      name: "raqueta_cyber",
      width: 12,
      height: 48,
      cx: 6,
      cy: 24,
      cpoints: [{ x: 6, y: 24, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(12, 48, (x, y) => {
        if (x >= 2 && x <= 9 && y >= 2 && y <= 45) {
          if (x >= 4 && x <= 7) return 7;
          return 8;
        }
        return 0;
      })
    },
    // ==========================================
    // 3D MODE 7 & MODE 8 GRAPHICS
    // ==========================================
    // 20: Mode 7 Kart Jugador (Rear perspective kart)
    {
      id: 20,
      name: "kart_jugador",
      width: 24,
      height: 20,
      cx: 12,
      cy: 16,
      cpoints: [{ x: 12, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(24, 20, (x, y) => {
        if (x >= 10 && x <= 13 && y >= 2 && y <= 5) return 5;
        if (x >= 10 && x <= 13 && y === 4) return 1;
        if (x >= 4 && x <= 19 && y >= 6 && y <= 7) return 3;
        if ((x === 6 || x === 17) && y >= 8 && y <= 9) return 11;
        if (x >= 6 && x <= 17 && y >= 8 && y <= 15) return 3;
        if (x >= 8 && x <= 15 && y >= 9 && y <= 12) return 2;
        if ((x === 8 || x === 15) && y >= 14 && y <= 16) return 11;
        if ((x === 8 || x === 15) && y === 17) return 4;
        if ((x >= 2 && x <= 5 || x >= 18 && x <= 21) && y >= 10 && y <= 18) {
          return y === 10 || y === 18 || x === 2 || x === 21 ? 1 : 15;
        }
        return 0;
      })
    },
    // 21: Mode 7 Kart Rival
    {
      id: 21,
      name: "kart_rival",
      width: 24,
      height: 20,
      cx: 12,
      cy: 16,
      cpoints: [{ x: 12, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(24, 20, (x, y) => {
        if (x >= 10 && x <= 13 && y >= 2 && y <= 5) return 7;
        if (x >= 10 && x <= 13 && y === 4) return 1;
        if (x >= 4 && x <= 19 && y >= 6 && y <= 7) return 9;
        if ((x === 6 || x === 17) && y >= 8 && y <= 9) return 11;
        if (x >= 6 && x <= 17 && y >= 8 && y <= 15) return 9;
        if (x >= 8 && x <= 15 && y >= 9 && y <= 12) return 13;
        if ((x === 8 || x === 15) && y >= 14 && y <= 16) return 11;
        if ((x >= 2 && x <= 5 || x >= 18 && x <= 21) && y >= 10 && y <= 18) {
          return y === 10 || y === 18 || x === 2 || x === 21 ? 1 : 15;
        }
        return 0;
      })
    },
    // 22: Mode 7 3D Tree Billboard
    {
      id: 22,
      name: "arbol_3d",
      width: 24,
      height: 32,
      cx: 12,
      cy: 30,
      cpoints: [{ x: 12, y: 30, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(24, 32, (x, y) => {
        if (x >= 10 && x <= 13 && y >= 22 && y <= 31) return 11;
        const dTop = Math.hypot(x - 12, y - 8);
        if (dTop <= 6) return 10;
        const dMid = Math.hypot(x - 12, y - 14);
        if (dMid <= 9) return 6;
        const dBot = Math.hypot(x - 12, y - 20);
        if (dBot <= 11) return 14;
        return 0;
      })
    },
    // 23: Mode 7 Oil Slick Obstacle
    {
      id: 23,
      name: "mancha_aceite",
      width: 22,
      height: 14,
      cx: 11,
      cy: 7,
      cpoints: [{ x: 11, y: 7, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(22, 14, (x, y) => {
        const dx = (x - 11) / 10;
        const dy = (y - 7) / 6;
        if (dx * dx + dy * dy <= 1) {
          if (dx * dx + dy * dy <= 0.4) return 13;
          return 1;
        }
        return 0;
      })
    },
    // 24: 3D Coin
    {
      id: 24,
      name: "moneda_3d",
      width: 14,
      height: 14,
      cx: 7,
      cy: 7,
      cpoints: [{ x: 7, y: 7, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(14, 14, (x, y) => {
        const d = Math.hypot(x - 7, y - 7);
        if (d <= 6) {
          if (d <= 3) return 2;
          if (x >= 6 && x <= 8) return 5;
          return 4;
        }
        return 0;
      })
    },
    // 25: Mode 8 Wall Texture - Red Brick
    {
      id: 25,
      name: "pared_ladrillo",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(32, 32, (x, y) => {
        const row = Math.floor(y / 8);
        const inRow = y % 8;
        if (inRow === 0) return 11;
        const offset = row % 2 === 0 ? 0 : 8;
        if ((x + offset) % 16 === 0) return 11;
        return (x + y * 3) % 7 === 0 ? 4 : 3;
      })
    },
    // 26: Mode 8 Wall Texture - Mossy Dungeon Stone
    {
      id: 26,
      name: "pared_musgo",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(32, 32, (x, y) => {
        const blockX = x % 16;
        const blockY = y % 16;
        if (blockX === 0 || blockY === 0) return 1;
        if (y > 22 && (x * 7 + y) % 3 === 0) return 6;
        return (x + y) % 5 === 0 ? 15 : 11;
      })
    },
    // 27: Mode 8 3D Dungeon Monster (Demon/Slime)
    {
      id: 27,
      name: "monstruo_3d",
      width: 24,
      height: 28,
      cx: 12,
      cy: 26,
      cpoints: [{ x: 12, y: 26, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(24, 28, (x, y) => {
        if ((x === 6 || x === 17) && y >= 2 && y <= 6) return 4;
        const d = Math.hypot((x - 12) * 0.9, y - 14);
        if (d <= 9) {
          if ((x === 9 || x === 14) && y >= 10 && y <= 12) return 3;
          if (x >= 8 && x <= 15 && y === 17 && x % 2 === 0) return 2;
          return d < 5 ? 14 : 6;
        }
        if ((x <= 4 || x >= 19) && y >= 18 && y <= 22) return 4;
        return 0;
      })
    },
    // 28: Mode 8 3D Wall Torch
    {
      id: 28,
      name: "antorcha_3d",
      width: 14,
      height: 24,
      cx: 7,
      cy: 22,
      cpoints: [{ x: 7, y: 22, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(14, 24, (x, y) => {
        if (x >= 6 && x <= 7 && y >= 12 && y <= 23) return 1;
        if (x >= 5 && x <= 8 && y >= 9 && y <= 11) return 11;
        const dFlame = Math.hypot(x - 7, y - 5);
        if (dFlame <= 4) {
          if (dFlame <= 1.5) return 2;
          if (dFlame <= 2.8) return 5;
          return 4;
        }
        return 0;
      })
    },
    // 29: Mode 8 3D Barrel
    {
      id: 29,
      name: "barril_3d",
      width: 18,
      height: 24,
      cx: 9,
      cy: 22,
      cpoints: [{ x: 9, y: 22, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(18, 24, (x, y) => {
        if (x >= 3 && x <= 14 && y >= 4 && y <= 22) {
          if (y === 6 || y === 12 || y === 18) return 15;
          if (x === 6 || x === 11) return 1;
          return 4;
        }
        return 0;
      })
    },
    // 30: Mode 8 First-Person Weapon HUD
    {
      id: 30,
      name: "arma_hud",
      width: 48,
      height: 48,
      cx: 24,
      cy: 48,
      cpoints: [{ x: 24, y: 48, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(48, 48, (x, y) => {
        if (x >= 18 && x <= 30 && y >= 18 && y <= 47) {
          if (x >= 22 && x <= 26 && y >= 18 && y <= 24) return 7;
          if (x >= 20 && x <= 28 && y >= 25 && y <= 34) return 15;
          if (x >= 18 && x <= 30 && y >= 35 && y <= 47) return 1;
        }
        return 0;
      })
    },
    // 31: Mode 8 Sliding Metal Tech Door (Doom style)
    {
      id: 31,
      name: "puerta_metal",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (x === 0 || x === 31 || y === 0 || y === 31) return 1;
        if (x <= 2 || x >= 29) return 15;
        if (y >= 1 && y <= 5) {
          return (x + y) % 6 < 3 ? 5 : 1;
        }
        if (y >= 26 && y <= 30) {
          return (x - y + 32) % 6 < 3 ? 5 : 1;
        }
        if (x === 15 || x === 16) return 1;
        if (x >= 13 && x <= 18 && y >= 13 && y <= 18) {
          if (x >= 14 && x <= 17 && y >= 14 && y <= 17) return 7;
          return 1;
        }
        if (y === 10 || y === 21) return 1;
        return (x * 3 + y) % 7 === 0 ? 11 : 15;
      })
    },
    // 32: Mode 8 Tech Wall with Wall Switch / Device (Doom switch)
    {
      id: 32,
      name: "pared_switch",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (x === 0 || x === 31 || y === 0 || y === 31) return 1;
        if (x >= 9 && x <= 22 && y >= 8 && y <= 23) {
          if (x === 9 || x === 22 || y === 8 || y === 23) return 1;
          if (x >= 13 && x <= 18 && y >= 11 && y <= 17) {
            return 6;
          }
          if (y === 20 && (x === 12 || x === 15 || x === 19)) return 3;
          return 15;
        }
        if ((x === 4 || x === 27) && (y === 4 || y === 27)) return 2;
        return (x + y) % 4 === 0 ? 15 : 11;
      })
    },
    // 33: Mode 8 Cyber Tech Wall (Doom UAC style)
    {
      id: 33,
      name: "pared_ciber",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (x === 0 || x === 31 || y === 0 || y === 31) return 1;
        if (y >= 14 && y <= 17) {
          if (y === 15 || y === 16) return 7;
          return 8;
        }
        if (x >= 6 && x <= 8 || x >= 23 && x <= 25) {
          return 11;
        }
        return (x * 5 + y * 7) % 11 === 0 ? 15 : 1;
      })
    },
    // 34: 3D Keycard / Llave de Acceso
    {
      id: 34,
      name: "llave_3d",
      width: 16,
      height: 20,
      cx: 8,
      cy: 18,
      cpoints: [{ x: 8, y: 18, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(16, 20, (x, y) => {
        if (x >= 4 && x <= 11 && y >= 3 && y <= 17) {
          if (x === 4 || x === 11 || y === 3 || y === 17) return 2;
          if (x >= 6 && x <= 9 && y >= 6 && y <= 9) return 5;
          if (y >= 12 && y <= 14) return 7;
          return 8;
        }
        return 0;
      })
    },
    // 35: 3D Medikit / Botiquín de Salud
    {
      id: 35,
      name: "botiquin_3d",
      width: 20,
      height: 20,
      cx: 10,
      cy: 18,
      cpoints: [{ x: 10, y: 18, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(20, 20, (x, y) => {
        if (x >= 3 && x <= 16 && y >= 5 && y <= 18) {
          if (x === 3 || x === 16 || y === 5 || y === 18) return 15;
          if (x >= 8 && x <= 11 && y >= 8 && y <= 15 || x >= 6 && x <= 13 && y >= 10 && y <= 13) {
            return 3;
          }
          return 2;
        }
        if (x >= 7 && x <= 12 && y >= 2 && y <= 4) return 1;
        return 0;
      })
    },
    // 36: 3D Ammo Box / Caja de Munición
    {
      id: 36,
      name: "municion_3d",
      width: 18,
      height: 18,
      cx: 9,
      cy: 16,
      cpoints: [{ x: 9, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(18, 18, (x, y) => {
        if (x >= 2 && x <= 15 && y >= 4 && y <= 16) {
          if (x === 2 || x === 15 || y === 4 || y === 16) return 1;
          if (y >= 7 && y <= 12 && (x === 5 || x === 8 || x === 11)) return 5;
          return 6;
        }
        return 0;
      })
    },
    // 37: 3D Floor Sensor / Placa de Presión
    {
      id: 37,
      name: "sensor_piso",
      width: 24,
      height: 16,
      cx: 12,
      cy: 14,
      cpoints: [{ x: 12, y: 14, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(24, 16, (x, y) => {
        if (x >= 2 && x <= 21 && y >= 6 && y <= 14) {
          if (x === 2 || x === 21 || y === 6 || y === 14) return 11;
          if (x >= 5 && x <= 18 && y >= 8 && y <= 12) return 7;
          return 15;
        }
        return 0;
      })
    },
    // 38: Mode 8 Iron Dungeon Portcullis Door
    {
      id: 38,
      name: "puerta_hierro",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: DEFAULT_PALETTE,
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (x === 0 || x === 31 || y === 0 || y === 31) return 1;
        if (x % 5 === 0) return 11;
        if (y === 8 || y === 16 || y === 24) return 15;
        return 1;
      })
    },
    // 39: Mode 8 Dark Obsidian Wall (Volcanic basalt with glowing magma fissures)
    {
      id: 39,
      name: "pared_obsidiana",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#050508",
        "#12131a",
        "#222430",
        "#3a1515",
        "#681212",
        "#9e1b1b",
        "#dc2626",
        "#f97316",
        "#facc15",
        "#181a24",
        "#0a0a0f",
        "#450a0a",
        "#7f1d1d",
        "#2d3142",
        "#11131c"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        const bx = x % 16;
        const by = y % 16;
        if (bx === 0 || by === 0) return 1;
        const vein1 = Math.abs(y - Math.floor(Math.sin(x * 0.4) * 3 + x * 0.8)) <= 1;
        const vein2 = Math.abs(31 - y - Math.floor(Math.cos(x * 0.3) * 2 + (x * 0.5 + 4))) <= 1;
        if (vein1 || vein2) {
          const core = (x + y) % 3 === 0;
          return core ? 9 : 7;
        }
        const facet = (x * 3 + y * 7) % 11;
        if (facet < 2) return 3;
        if (facet < 5) return 2;
        return 11;
      })
    },
    // 40: Mode 8 Catacomb Wall of Skulls (Gothic crypt with human bones)
    {
      id: 40,
      name: "pared_calaveras",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#080706",
        "#f8fafc",
        "#e2e8f0",
        "#cbd5e1",
        "#94a3b8",
        "#64748b",
        "#475569",
        "#334155",
        "#1e293b",
        "#7f1d1d",
        "#991b1b",
        "#1c1917",
        "#292524",
        "#44403c",
        "#0f0e0d"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        const sx = x % 16;
        const sy = y % 16;
        const cx = 8;
        const cy = 7;
        const d = Math.hypot(sx - cx, (sy - cy) * 1.15);
        if (d <= 5.8) {
          if ((sx === 6 || sx === 10) && sy >= 6 && sy <= 7) return 1;
          if (sx === 8 && sy === 9) return 1;
          if (sy >= 11 && sy <= 13 && sx >= 6 && sx <= 10) {
            if (sy === 12 && (sx === 6 || sx === 8 || sx === 10)) return 1;
            return 3;
          }
          if (d <= 3.5 && sy < cy) return 2;
          return 4;
        }
        return (sx + sy) % 5 === 0 ? 10 : 12;
      })
    },
    // 41: Mode 8 Corroded Gothic Iron Wall (Black iron with rust stains & rivets)
    {
      id: 41,
      name: "pared_hierro_oxido",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#09090b",
        "#18181b",
        "#27272a",
        "#3f3f46",
        "#52525b",
        "#71717a",
        "#a1a1aa",
        "#451a03",
        "#78350f",
        "#9a3412",
        "#c2410c",
        "#ea580c",
        "#7f1d1d",
        "#0f0f11",
        "#141417"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (x === 0 || x === 31 || y === 0 || y === 31) return 1;
        if (x === 15 || x === 16 || y === 15 || y === 16) return 1;
        const isRivet = (x === 4 || x === 12 || x === 20 || x === 28) && (y === 4 || y === 12 || y === 20 || y === 28);
        if (isRivet) return 7;
        if ((x === 6 || x === 7 || x === 22 || x === 23) && y > 10) {
          return (x + y) % 3 === 0 ? 11 : 9;
        }
        return (x * 7 + y * 13) % 17 < 5 ? 4 : 2;
      })
    },
    // 42: Mode 8 Runic Blood Basalt (Dark monolithic stone with glowing occult runes)
    {
      id: 42,
      name: "pared_basalto_runas",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#030305",
        "#0b0b10",
        "#14141d",
        "#1f1f2e",
        "#2e2e42",
        "#3b0764",
        "#581c87",
        "#7e22ce",
        "#a855f7",
        "#c084fc",
        "#e9d5ff",
        "#450a0a",
        "#7f1d1d",
        "#991b1b",
        "#101017"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (x === 0 || x === 31 || y === 0 || y === 31) return 1;
        const inRuneCircle = Math.abs(Math.hypot(x - 16, y - 16) - 9) <= 0.8;
        const inCrossX = Math.abs(x - 16) <= 1 && y >= 8 && y <= 24;
        const inCrossY = Math.abs(y - 16) <= 1 && x >= 8 && x <= 24;
        const inDiag1 = Math.abs(x - 16 - (y - 16)) <= 1 && Math.hypot(x - 16, y - 16) < 8;
        if (inRuneCircle || inCrossX || inCrossY || inDiag1) {
          const isCore = x === 16 || y === 16;
          return isCore ? 11 : 9;
        }
        if (y > 22 && (x * 5 + y) % 4 === 0) return 14;
        return (x * 3 + y * 5) % 11 < 3 ? 4 : 2;
      })
    },
    // 43: Mode 8 Gothic Cathedral Stained Glass (Backlit demonic winged entity)
    {
      id: 43,
      name: "pared_vitral_gotico",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#09090b",
        "#1e1b4b",
        "#312e81",
        "#4338ca",
        "#6366f1",
        "#450a0a",
        "#7f1d1d",
        "#991b1b",
        "#dc2626",
        "#ef4444",
        "#fbbf24",
        "#064e3b",
        "#047857",
        "#10b981",
        "#1e293b"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        const archTop = Math.abs(x - 16) * 1.4;
        if (y < archTop || x === 0 || x === 31 || y === 31) return 1;
        if (x === 8 || x === 16 || x === 24 || y === 12 || y === 22) return 1;
        if (y >= 10 && y <= 24 && Math.abs(x - 16) <= 10) {
          if (Math.abs(x - 16) <= 2 && y >= 12 && y <= 20) return 1;
          return (x + y) % 2 === 0 ? 9 : 8;
        }
        return (x * 2 + y) % 3 === 0 ? 4 : 3;
      })
    },
    // 44: Mode 8 Dark Flagstone Floor (Heavy black granite slabs)
    {
      id: 44,
      name: "piso_losas_negras",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#050608",
        "#0f1117",
        "#181b24",
        "#232733",
        "#303545",
        "#3e4457",
        "#50586f",
        "#1c1917",
        "#292524",
        "#44403c",
        "#57534e",
        "#450a0a",
        "#7f1d1d",
        "#0c0d12",
        "#13151d"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        const row = Math.floor(y / 16);
        if (y % 16 === 0) return 1;
        const offset = row === 0 ? 0 : 16;
        if ((x + offset) % 32 === 0) return 1;
        if (Math.abs(y - (x * 0.4 + 6)) <= 0.6 && x > 8 && x < 24) return 1;
        return (x * 5 + y * 7) % 9 < 3 ? 4 : 2;
      })
    },
    // 45: Mode 8 Dungeon Timber Vault Ceiling (Aged oak beams & cobwebs)
    {
      id: 45,
      name: "techo_vigas_sombras",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#030303",
        "#0c0a09",
        "#1c1917",
        "#292524",
        "#44403c",
        "#57534e",
        "#78716c",
        "#1e293b",
        "#334155",
        "#475569",
        "#64748b",
        "#0f172a",
        "#020617",
        "#172554",
        "#080b11"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (y === 0 || y === 1 || y === 16 || y === 17) return 1;
        if (y >= 2 && y <= 6) return (x + y) % 4 === 0 ? 5 : 4;
        if ((x === 4 || x === 28) && y >= 7 && y <= 15) return 8;
        return 2;
      })
    },
    // 46: Mode 8 Spiked Demon Portcullis Gate
    {
      id: 46,
      name: "reja_demonios",
      width: 32,
      height: 32,
      cx: 16,
      cy: 16,
      cpoints: [{ x: 16, y: 16, id: 0 }],
      palette: [
        "#00000000",
        "#050507",
        "#18181b",
        "#27272a",
        "#3f3f46",
        "#52525b",
        "#71717a",
        "#a1a1aa",
        "#e4e4e7",
        "#7f1d1d",
        "#991b1b",
        "#dc2626",
        "#450a0a",
        "#141418",
        "#0f0f12",
        "#1e1e24"
      ],
      pixels: createPixelMatrix(32, 32, (x, y) => {
        if (x === 0 || x === 31 || y === 0 || y === 31) return 1;
        if (x % 6 === 0) {
          if (y <= 4 && x % 6 === 0) return 7;
          return 5;
        }
        if (y === 10 || y === 22) {
          if (x % 3 === 0) return 8;
          return 4;
        }
        return 1;
      })
    }
  ];
  fpg.forEach((g) => {
    if (typeof document !== "undefined") {
      g.canvas = createGraphicCanvas(g);
      try {
        g.dataUrl = g.canvas.toDataURL();
      } catch (e) {
      }
    }
  });
  return fpg;
}
var DEFAULT_SPRITES = getDefaultFPG();

// src/engine/assetLibrary.ts
var TEXTURES_LS_KEY = "wxdiv_custom_textures_v1";
var changeListeners = /* @__PURE__ */ new Set();
var textureInvalidationListeners = /* @__PURE__ */ new Set();
var textureCanvasCache = /* @__PURE__ */ new Map();
var cachedTextures = null;
function notifyAssetChanged() {
  for (const cb of changeListeners) {
    try {
      cb();
    } catch (err) {
      console.error("[AssetLibrary] Error en listener:", err);
    }
  }
}
function notifyTextureInvalidated(texName) {
  for (const cb of textureInvalidationListeners) {
    try {
      cb(texName);
    } catch (err) {
      console.error("[AssetLibrary] Error invalidando textura:", err);
    }
  }
}
function sanitizeTextureKey(raw) {
  const clean = String(raw || "TEX_CUSTOM").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9_]+/g, "_").replace(/^_+|_+$/g, "");
  if (!clean) return `TEX_${Date.now().toString(36).toUpperCase()}`;
  return /^[0-9]/.test(clean) ? `TEX_${clean}` : clean;
}
function hydrateTextureCanvas(asset) {
  if (typeof document === "undefined" || !asset.dataUrl) return;
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(32, asset.width || img.naturalWidth || 256);
    canvas.height = Math.max(32, asset.height || img.naturalHeight || 256);
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      textureCanvasCache.set(asset.name.toUpperCase(), canvas);
      notifyTextureInvalidated(asset.name.toUpperCase());
      notifyAssetChanged();
    }
  };
  img.src = asset.dataUrl;
}
function loadTexturesFromStorage() {
  if (cachedTextures) return cachedTextures;
  if (typeof window === "undefined" || !window.localStorage) {
    cachedTextures = [];
    return cachedTextures;
  }
  try {
    const raw = localStorage.getItem(TEXTURES_LS_KEY);
    if (!raw) {
      cachedTextures = [];
      return cachedTextures;
    }
    const parsed = JSON.parse(raw);
    cachedTextures = Array.isArray(parsed) ? parsed.filter((t) => t && typeof t.name === "string" && typeof t.dataUrl === "string") : [];
    cachedTextures.forEach(hydrateTextureCanvas);
  } catch {
    cachedTextures = [];
  }
  return cachedTextures;
}
function persistTexturesToStorage(textures) {
  cachedTextures = textures;
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    localStorage.setItem(TEXTURES_LS_KEY, JSON.stringify(textures));
  } catch (err) {
    console.warn("[AssetLibrary] No se pudieron guardar texturas en localStorage:", err);
  }
}
function saveCustomTexture(assetInput) {
  const canonicalName = sanitizeTextureKey(assetInput.name);
  const list = [...loadTexturesFromStorage()];
  const asset = {
    id: canonicalName,
    name: canonicalName,
    displayName: (assetInput.displayName || canonicalName).trim(),
    kind: assetInput.kind || "both",
    category: "custom",
    width: assetInput.width || 256,
    height: assetInput.height || 256,
    dataUrl: assetInput.dataUrl,
    dominantColor: assetInput.dominantColor || "#64748b",
    roughness: assetInput.roughness ?? 0.45,
    metalness: assetInput.metalness ?? 0.08,
    useStudBump: assetInput.useStudBump ?? false,
    createdAt: Date.now()
  };
  if (assetInput.canvas) {
    textureCanvasCache.set(canonicalName, assetInput.canvas);
  } else {
    hydrateTextureCanvas(asset);
  }
  const idx = list.findIndex((t) => t.name.toUpperCase() === canonicalName);
  if (idx >= 0) {
    list[idx] = asset;
  } else {
    list.unshift(asset);
  }
  persistTexturesToStorage(list);
  notifyTextureInvalidated(canonicalName);
  notifyAssetChanged();
  return asset;
}

// src/engine/hierarchicalAssetStore.ts
var TREE_STORAGE_KEY = "wxdiv_hierarchical_asset_tree_v1";
var MAX_PERSISTED_TEXT_LEN = 8e4;
var MAX_PERSISTED_DATAURL_LEN = 12e4;
var DEFAULT_FOLDER_IDS = {
  CODE: "folder_sys_code",
  DOCS: "folder_sys_docs",
  FPG: "folder_sys_fpg",
  MODELS: "folder_sys_models",
  TEXTURES: "folder_sys_textures",
  AUDIO: "folder_sys_audio",
  VIDEO: "folder_sys_video",
  FONTS: "folder_sys_fonts",
  MAPS: "folder_sys_maps",
  HTML: "folder_sys_html"
};
var ephemeralMediaUrlMap = /* @__PURE__ */ new Map();
function createInitialHierarchicalTree() {
  const now = Date.now();
  return {
    version: 1,
    nodes: [
      {
        id: DEFAULT_FOLDER_IDS.CODE,
        kind: "folder",
        name: "C\xF3digo y Escenas",
        parentId: null,
        expanded: true,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.HTML,
        kind: "folder",
        name: "M\xF3dulos Web (.html)",
        parentId: null,
        expanded: true,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.DOCS,
        kind: "folder",
        name: "Documentos (.md/.txt)",
        parentId: null,
        expanded: true,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.FPG,
        kind: "folder",
        name: "Paquetes FPG y Sprites",
        parentId: null,
        expanded: false,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.MODELS,
        kind: "folder",
        name: "Modelos 3D (.md2/.md3)",
        parentId: null,
        expanded: false,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.TEXTURES,
        kind: "folder",
        name: "Im\xE1genes y Texturas",
        parentId: null,
        expanded: false,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.AUDIO,
        kind: "folder",
        name: "Sonidos y Audio",
        parentId: null,
        expanded: false,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.FONTS,
        kind: "folder",
        name: "Fuentes (.fnt/.ttf)",
        parentId: null,
        expanded: false,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.MAPS,
        kind: "folder",
        name: "Mapas (.map)",
        parentId: null,
        expanded: false,
        system: true,
        createdAt: now,
        updatedAt: now
      },
      {
        id: DEFAULT_FOLDER_IDS.VIDEO,
        kind: "folder",
        name: "Clips de Video (.webm)",
        parentId: null,
        expanded: false,
        system: true,
        createdAt: now,
        updatedAt: now
      }
    ]
  };
}
function loadHierarchicalAssetTree() {
  if (typeof window === "undefined" || !window.localStorage) {
    return createInitialHierarchicalTree();
  }
  try {
    const raw = localStorage.getItem(TREE_STORAGE_KEY);
    if (!raw) {
      return createInitialHierarchicalTree();
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.nodes)) {
      return createInitialHierarchicalTree();
    }
    const validNodes = parsed.nodes.filter(
      (n) => Boolean(n && typeof n.id === "string" && typeof n.name === "string" && (n.kind === "folder" || n.kind === "file"))
    );
    if (validNodes.length === 0) {
      return createInitialHierarchicalTree();
    }
    const base = createInitialHierarchicalTree();
    const existingIds = new Set(validNodes.map((n) => n.id));
    for (const sysNode of base.nodes) {
      if (!existingIds.has(sysNode.id)) {
        validNodes.push(sysNode);
      }
    }
    return { version: 1, nodes: validNodes };
  } catch {
    return createInitialHierarchicalTree();
  }
}
function saveHierarchicalAssetTree(state) {
  if (typeof window === "undefined" || !window.localStorage) return;
  try {
    const trimmedNodes = state.nodes.map((node) => {
      if (node.kind !== "file") return node;
      const copy = { ...node };
      if (copy.textContent && copy.textContent.length > MAX_PERSISTED_TEXT_LEN) {
        copy.textContent = copy.textContent.slice(0, MAX_PERSISTED_TEXT_LEN);
      }
      if (copy.previewDataUrl && copy.previewDataUrl.length > MAX_PERSISTED_DATAURL_LEN) {
        delete copy.previewDataUrl;
      }
      if (copy.mediaDataUrl && copy.mediaDataUrl.length > MAX_PERSISTED_DATAURL_LEN) {
        delete copy.mediaDataUrl;
      }
      return copy;
    });
    localStorage.setItem(
      TREE_STORAGE_KEY,
      JSON.stringify({ version: 1, nodes: trimmedNodes })
    );
  } catch {
  }
}
function saveGeneratedMediaAssetToAssetTree(params) {
  const state = loadHierarchicalAssetTree();
  const slug = params.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 42) || "asset_hermes";
  const fileName = `${slug}.${params.ext}`;
  const now = Date.now();
  const targetFolderId = params.ext === "map" ? DEFAULT_FOLDER_IDS.MAPS : params.ext === "wav" ? DEFAULT_FOLDER_IDS.AUDIO : params.ext === "webm" ? DEFAULT_FOLDER_IDS.VIDEO : DEFAULT_FOLDER_IDS.TEXTURES;
  const assetKind = params.ext === "map" ? "map" : params.ext === "wav" ? "audio" : params.ext === "webm" ? "video" : "texture";
  const existingIdx = state.nodes.findIndex(
    (n) => n.kind === "file" && n.parentId === targetFolderId && n.name.toLowerCase() === fileName.toLowerCase()
  );
  const fileNode = {
    id: existingIdx >= 0 ? state.nodes[existingIdx].id : `media_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "file",
    name: fileName,
    parentId: targetFolderId,
    assetKind,
    externalRef: params.externalRef,
    sizeBytes: params.sizeBytes,
    previewDataUrl: params.previewDataUrl,
    mediaDataUrl: params.mediaDataUrl,
    divSnippet: params.divSnippet || (params.ext === "map" ? `load_map("${fileName}");` : params.ext === "wav" ? `${slug}_snd = load_wav("${fileName}", 0);` : params.ext === "webm" ? `// Clip de video WebM: ${fileName}` : `// Recurso ${fileName}`),
    createdAt: existingIdx >= 0 ? state.nodes[existingIdx].createdAt : now,
    updatedAt: now
  };
  if (params.mediaDataUrl) {
    ephemeralMediaUrlMap.set(fileNode.id, params.mediaDataUrl);
  } else if (params.previewDataUrl) {
    ephemeralMediaUrlMap.set(fileNode.id, params.previewDataUrl);
  }
  const nextNodes = state.nodes.map(
    (n) => n.id === targetFolderId && n.kind === "folder" && !n.expanded ? { ...n, expanded: true } : n
  );
  if (existingIdx >= 0) {
    nextNodes[existingIdx] = fileNode;
  } else {
    nextNodes.push(fileNode);
  }
  saveHierarchicalAssetTree({ ...state, nodes: nextNodes });
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("wxdiv_asset_tree_changed"));
  }
  return fileNode;
}

// src/engine/visualAssetGenerator.ts
var activeVisualBridge = null;
var THEME_PALETTES = {
  space: {
    bgDark: "#060b19",
    bgMid: "#111c3a",
    primary: "#38bdf8",
    primaryDark: "#0284c7",
    secondary: "#6366f1",
    secondaryDark: "#3730a3",
    accent: "#22d3ee",
    glow: "#bae6fd",
    metal: "#cbd5e1",
    metalDark: "#475569",
    outline: "#020617",
    white: "#f8fafc",
    danger: "#f43f5e",
    dangerDark: "#be123c",
    gold: "#facc15",
    goldDark: "#ca8a04"
  },
  cyber: {
    bgDark: "#090418",
    bgMid: "#1b0b38",
    primary: "#00f5d4",
    primaryDark: "#009688",
    secondary: "#f72585",
    secondaryDark: "#9d174d",
    accent: "#a855f7",
    glow: "#72efdd",
    metal: "#94a3b8",
    metalDark: "#334155",
    outline: "#05020d",
    white: "#f5f3ff",
    danger: "#ff2a85",
    dangerDark: "#9f1239",
    gold: "#fde047",
    goldDark: "#d97706"
  },
  dungeon: {
    bgDark: "#120c10",
    bgMid: "#291d26",
    primary: "#d97706",
    primaryDark: "#78350f",
    secondary: "#64748b",
    secondaryDark: "#334155",
    accent: "#f59e0b",
    glow: "#fde68a",
    metal: "#cbd5e1",
    metalDark: "#475569",
    outline: "#090608",
    white: "#fef3c7",
    danger: "#dc2626",
    dangerDark: "#7f1d1d",
    gold: "#fbbf24",
    goldDark: "#b45309"
  },
  forest: {
    bgDark: "#061910",
    bgMid: "#0f3322",
    primary: "#22c55e",
    primaryDark: "#15803d",
    secondary: "#84cc16",
    secondaryDark: "#4d7c0f",
    accent: "#34d399",
    glow: "#bbf7d0",
    metal: "#a8a29e",
    metalDark: "#57534e",
    outline: "#04100a",
    white: "#f0fdf4",
    danger: "#ef4444",
    dangerDark: "#991b1b",
    gold: "#fbbf24",
    goldDark: "#b45309"
  },
  lava: {
    bgDark: "#180604",
    bgMid: "#3b1008",
    primary: "#f97316",
    primaryDark: "#9a3412",
    secondary: "#ef4444",
    secondaryDark: "#7f1d1d",
    accent: "#fde047",
    glow: "#fed7aa",
    metal: "#57534e",
    metalDark: "#292524",
    outline: "#0c0201",
    white: "#fff7ed",
    danger: "#dc2626",
    dangerDark: "#7f1d1d",
    gold: "#facc15",
    goldDark: "#ca8a04"
  },
  ocean: {
    bgDark: "#031524",
    bgMid: "#083358",
    primary: "#06b6d4",
    primaryDark: "#0e7490",
    secondary: "#3b82f6",
    secondaryDark: "#1d4ed8",
    accent: "#5eead4",
    glow: "#cffafe",
    metal: "#cbd5e1",
    metalDark: "#475569",
    outline: "#020b14",
    white: "#ecfeff",
    danger: "#fb7185",
    dangerDark: "#be123c",
    gold: "#fcd34d",
    goldDark: "#d97706"
  },
  business: {
    bgDark: "#0f172a",
    bgMid: "#1e293b",
    primary: "#2563eb",
    primaryDark: "#1e40af",
    secondary: "#10b981",
    secondaryDark: "#047857",
    accent: "#38bdf8",
    glow: "#dbeafe",
    metal: "#e2e8f0",
    metalDark: "#64748b",
    outline: "#0f172a",
    white: "#ffffff",
    danger: "#e11d48",
    dangerDark: "#9f1239",
    gold: "#f59e0b",
    goldDark: "#b45309"
  },
  retro: {
    bgDark: "#101018",
    bgMid: "#1e1e36",
    primary: "#38bdf8",
    primaryDark: "#0369a1",
    secondary: "#a855f7",
    secondaryDark: "#6b21a8",
    accent: "#4ade80",
    glow: "#f8fafc",
    metal: "#cbd5e1",
    metalDark: "#475569",
    outline: "#050509",
    white: "#ffffff",
    danger: "#f43f5e",
    dangerDark: "#be123c",
    gold: "#facc15",
    goldDark: "#ca8a04"
  }
};
function sanitizeSlug(raw, fallback = "recurso_div") {
  const clean = String(raw || fallback).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  return clean.slice(0, 36) || fallback;
}
function sanitizeIdentifier(raw, fallback = "programa_visual") {
  let clean = sanitizeSlug(raw, fallback);
  if (/^[0-9]/.test(clean)) clean = `p_${clean}`;
  return clean.slice(0, 32) || fallback;
}
function escapeDivString(raw) {
  return String(raw || "").replace(/\\/g, "\\\\").replace(/"/g, "'").replace(/\r?\n/g, " ").trim();
}
function escapeXml(raw) {
  return String(raw || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}
function normalizeHexColor(raw) {
  if (!raw) return void 0;
  const trimmed = String(raw).trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed.split("");
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return void 0;
}
function detectVisualAssetDomain(prompt, existingCode, explicitDomain) {
  if (explicitDomain) return explicitDomain;
  const p = String(prompt || "").toLowerCase();
  const c = String(existingCode || "").toLowerCase();
  if (/\b(modo\s*8|mode\s*8|m8_|start_mode8|doom|raycast|3d|laberinto\s*3d|sector\s*3d|texturas?\s*(de)?\s*(pared|suelo|cielo|techo|muro)|fpg\s*3d)\b/i.test(
    p
  ) || /\bstart_mode8\b/i.test(c) && !/\b(2d|web|landing|app|formulario)\b/i.test(p)) {
    return "3d";
  }
  if (/\b(web|pagina\s+web|sitio\s+web|landing|ecommerce|tienda\s+online|portafolio|portfolio|web_hero|web_page|blog)\b/i.test(
    p
  )) {
    return "web";
  }
  if (/\b(app|aplicacion|dashboard|panel\s+de\s+control|inventario|formulario|crud|agenda|crm|factura|catalogo\s+de\s+productos|escritorio|draw_picturebox|draw_image)\b/i.test(
    p
  )) {
    return "app";
  }
  return "2d";
}
function detectVisualAssetTheme(prompt) {
  const p = String(prompt || "").toLowerCase();
  if (/\b(espacio|espacial|nave|galaxia|cosmos|asteroide|planeta|alien|ovni|star)\b/i.test(p)) {
    return "space";
  }
  if (/\b(cyber|cyberpunk|neon|synthwave|futurista|holograma|hacker|robot|mecha|sci[- ]?fi)\b/i.test(p)) {
    return "cyber";
  }
  if (/\b(mazmorra|dungeon|castillo|medieval|caballero|dragon|doom|piedra|cripta|fantasia|rpg)\b/i.test(p)) {
    return "dungeon";
  }
  if (/\b(bosque|selva|naturaleza|planta|arbol|pradera|jungla|ecologia|granero)\b/i.test(p)) {
    return "forest";
  }
  if (/\b(lava|volcan|fuego|infierno|magma|brasa)\b/i.test(p)) {
    return "lava";
  }
  if (/\b(mar|oceano|agua|submarino|isla|playa|pirata|hielo|artico)\b/i.test(p)) {
    return "ocean";
  }
  if (/\b(negocio|empresa|tienda|saas|startup|factura|inventario|crm|finanzas|clinica|cafe|restaurante)\b/i.test(p)) {
    return "business";
  }
  return "retro";
}
function buildPaletteForItem(theme, item) {
  const base = THEME_PALETTES[theme] || THEME_PALETTES.retro;
  const primary = normalizeHexColor(item?.primaryColor) || base.primary;
  const secondary = normalizeHexColor(item?.secondaryColor) || base.secondary;
  const accent = normalizeHexColor(item?.accentColor) || base.accent;
  return [
    "#00000000",
    // 0: transparent
    base.outline,
    // 1: dark outline
    base.bgDark,
    // 2: deep bg
    base.bgMid,
    // 3: mid bg
    primary,
    // 4: primary
    base.primaryDark,
    // 5: primary dark
    secondary,
    // 6: secondary
    base.secondaryDark,
    // 7: secondary dark
    accent,
    // 8: accent
    base.glow,
    // 9: highlight/glow
    base.metal,
    // 10: light metal / neutral
    base.metalDark,
    // 11: dark metal
    base.white,
    // 12: crisp white
    base.danger,
    // 13: danger/red
    base.dangerDark,
    // 14: danger dark
    base.gold,
    // 15: gold
    base.goldDark
    // 16: gold dark
  ];
}
function createEmptyGrid(w, h, fill = 0) {
  return Array.from({ length: h }, () => Array(w).fill(fill));
}
function setPx(grid, x, y, colorIdx) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  if (iy >= 0 && iy < grid.length && ix >= 0 && ix < grid[0].length) {
    grid[iy][ix] = colorIdx;
  }
}
function fillRect(grid, x, y, w, h, colorIdx) {
  for (let yy = Math.floor(y); yy < Math.floor(y + h); yy++) {
    for (let xx = Math.floor(x); xx < Math.floor(x + w); xx++) {
      setPx(grid, xx, yy, colorIdx);
    }
  }
}
function fillCircle(grid, cx, cy, r, colorIdx) {
  const r2 = r * r;
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r2) {
        setPx(grid, x, y, colorIdx);
      }
    }
  }
}
function addSpriteOutline(grid, outlineIdx = 1) {
  const h = grid.length;
  const w = grid[0]?.length || 0;
  const toOutline = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (grid[y][x] !== 0) continue;
      const hasNeighbor = x > 0 && grid[y][x - 1] !== 0 || x < w - 1 && grid[y][x + 1] !== 0 || y > 0 && grid[y - 1][x] !== 0 || y < h - 1 && grid[y + 1][x] !== 0;
      if (hasNeighbor) toOutline.push([x, y]);
    }
  }
  for (const [x, y] of toOutline) {
    grid[y][x] = outlineIdx;
  }
}
function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function renderMotifPixels(role, theme, width, height, motifHint = "") {
  const grid = createEmptyGrid(width, height, 0);
  const cx = width / 2;
  const cy = height / 2;
  const hint = `${motifHint}`.toLowerCase();
  if (role === "player") {
    if (theme === "space" || /\b(nave|ship|cohete|caza|rocket)\b/i.test(hint)) {
      for (let y = Math.floor(height * 0.1); y < Math.floor(height * 0.85); y++) {
        const t = (y - height * 0.1) / (height * 0.75);
        const halfW = t < 0.45 ? 1 + t * width * 0.34 : Math.max(2, width * (0.42 - (t - 0.72) * 0.3));
        for (let x = Math.floor(cx - halfW); x <= Math.ceil(cx + halfW); x++) {
          const distCenter = Math.abs(x - cx) / Math.max(1, halfW);
          setPx(grid, x, y, distCenter > 0.65 ? 5 : distCenter > 0.25 ? 4 : 10);
        }
      }
      fillCircle(grid, cx, height * 0.44, Math.max(2.5, width * 0.12), 8);
      fillCircle(grid, cx - 1, height * 0.41, Math.max(1.2, width * 0.05), 12);
      fillRect(grid, cx - width * 0.18, height * 0.82, Math.max(2, width * 0.1), height * 0.12, 15);
      fillRect(grid, cx + width * 0.08, height * 0.82, Math.max(2, width * 0.1), height * 0.12, 15);
      addSpriteOutline(grid, 1);
      return grid;
    }
    const headR = Math.max(3.5, width * 0.18);
    fillCircle(grid, cx, height * 0.28, headR, 10);
    fillRect(grid, cx - headR * 0.65, height * 0.25, headR * 1.3, Math.max(2, height * 0.08), 8);
    fillRect(grid, cx - width * 0.22, height * 0.44, width * 0.44, height * 0.28, 4);
    fillRect(grid, cx - width * 0.14, height * 0.48, width * 0.28, height * 0.12, 9);
    fillRect(grid, cx - width * 0.32, height * 0.44, width * 0.1, height * 0.2, 6);
    fillRect(grid, cx + width * 0.22, height * 0.44, width * 0.1, height * 0.2, 6);
    fillRect(grid, cx - width * 0.2, height * 0.72, width * 0.14, height * 0.18, 5);
    fillRect(grid, cx + width * 0.06, height * 0.72, width * 0.14, height * 0.18, 5);
    addSpriteOutline(grid, 1);
    return grid;
  }
  if (role === "enemy") {
    if (theme === "space" || theme === "cyber") {
      for (let y = Math.floor(height * 0.22); y < Math.floor(height * 0.78); y++) {
        const t = (y - height * 0.22) / (height * 0.56);
        const halfW = Math.sin(t * Math.PI) * width * 0.4;
        for (let x = Math.floor(cx - halfW); x <= Math.ceil(cx + halfW); x++) {
          setPx(grid, x, y, t < 0.45 ? 13 : 14);
        }
      }
      fillRect(grid, cx - width * 0.2, height * 0.44, width * 0.12, Math.max(2, height * 0.1), 15);
      fillRect(grid, cx + width * 0.08, height * 0.44, width * 0.12, Math.max(2, height * 0.1), 15);
      fillCircle(grid, cx, height * 0.34, Math.max(2, width * 0.1), 9);
      addSpriteOutline(grid, 1);
      return grid;
    }
    fillCircle(grid, cx, height * 0.55, width * 0.3, 13);
    fillCircle(grid, cx, height * 0.35, width * 0.22, 14);
    fillRect(grid, cx - width * 0.14, height * 0.32, Math.max(2, width * 0.09), Math.max(2, height * 0.09), 15);
    fillRect(grid, cx + width * 0.05, height * 0.32, Math.max(2, width * 0.09), Math.max(2, height * 0.09), 15);
    fillRect(grid, cx - width * 0.24, height * 0.16, Math.max(2, width * 0.08), height * 0.14, 10);
    fillRect(grid, cx + width * 0.16, height * 0.16, Math.max(2, width * 0.08), height * 0.14, 10);
    addSpriteOutline(grid, 1);
    return grid;
  }
  if (role === "boss") {
    fillRect(grid, width * 0.12, height * 0.22, width * 0.76, height * 0.46, 14);
    fillRect(grid, width * 0.22, height * 0.14, width * 0.56, height * 0.62, 13);
    fillRect(grid, width * 0.08, height * 0.55, width * 0.18, height * 0.28, 11);
    fillRect(grid, width * 0.74, height * 0.55, width * 0.18, height * 0.28, 11);
    fillCircle(grid, cx, cy, width * 0.15, 15);
    fillCircle(grid, cx, cy, width * 0.07, 12);
    addSpriteOutline(grid, 1);
    return grid;
  }
  if (role === "projectile") {
    fillRect(grid, cx - Math.max(2, width * 0.12), height * 0.12, Math.max(4, width * 0.24), height * 0.76, 8);
    fillRect(grid, cx - Math.max(1, width * 0.06), height * 0.18, Math.max(2, width * 0.12), height * 0.64, 12);
    fillCircle(grid, cx, height * 0.25, Math.max(2, width * 0.16), 9);
    return grid;
  }
  if (role === "coin" || role === "gem") {
    if (role === "gem") {
      for (let y = Math.floor(height * 0.14); y < Math.floor(height * 0.86); y++) {
        const t = (y - height * 0.14) / (height * 0.72);
        const halfW = (t < 0.4 ? t / 0.4 : (1 - t) / 0.6) * width * 0.34;
        for (let x = Math.floor(cx - halfW); x <= Math.ceil(cx + halfW); x++) {
          setPx(grid, x, y, x < cx ? 8 : 6);
        }
      }
      fillRect(grid, cx - 2, height * 0.28, 3, height * 0.22, 12);
    } else {
      fillCircle(grid, cx, cy, width * 0.32, 16);
      fillCircle(grid, cx, cy, width * 0.25, 15);
      fillRect(grid, cx - Math.max(1, width * 0.06), cy - height * 0.16, Math.max(2, width * 0.12), height * 0.32, 9);
    }
    addSpriteOutline(grid, 1);
    return grid;
  }
  if (role === "platform") {
    fillRect(grid, 1, 1, width - 2, height - 2, 11);
    fillRect(grid, 2, 2, width - 4, Math.max(3, Math.floor(height * 0.26)), 4);
    for (let x = 4; x < width - 4; x += 8) {
      fillRect(grid, x, Math.floor(height * 0.45), 4, Math.max(2, Math.floor(height * 0.25)), 10);
    }
    addSpriteOutline(grid, 1);
    return grid;
  }
  if (role === "tile_wall") {
    fillRect(grid, 0, 0, width, height, theme === "cyber" ? 3 : 5);
    const rowH = Math.max(8, Math.floor(height / 4));
    const colW = Math.max(12, Math.floor(width / 3));
    for (let y = 0; y < height; y++) {
      const rowIdx = Math.floor(y / rowH);
      const offset = rowIdx % 2 === 0 ? 0 : Math.floor(colW / 2);
      for (let x = 0; x < width; x++) {
        const bx = (x + offset) % colW;
        const by = y % rowH;
        if (by === 0 || bx === 0) {
          setPx(grid, x, y, 2);
        } else if (by === 1 || bx === 1) {
          setPx(grid, x, y, 9);
        } else if (theme === "cyber" && (by === Math.floor(rowH / 2) || bx === Math.floor(colW / 2))) {
          setPx(grid, x, y, by === Math.floor(rowH / 2) && bx > 3 && bx < colW - 3 ? 8 : 4);
        } else {
          const noise = (x * 37 + y * 17) % 11 === 0;
          setPx(grid, x, y, noise ? 11 : theme === "forest" ? 4 : 5);
        }
      }
    }
    if (theme === "dungeon" || theme === "lava") {
      fillRect(grid, 0, Math.floor(height * 0.46), width, 3, 8);
    }
    return grid;
  }
  if (role === "tile_floor") {
    fillRect(grid, 0, 0, width, height, 2);
    const tile = Math.max(8, Math.floor(width / 4));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const checker = (Math.floor(x / tile) + Math.floor(y / tile)) % 2 === 0;
        const border = x % tile === 0 || y % tile === 0;
        if (border) {
          setPx(grid, x, y, theme === "cyber" ? 8 : 1);
        } else {
          setPx(grid, x, y, checker ? 3 : 11);
        }
      }
    }
    return grid;
  }
  if (role === "tile_sky") {
    const seed = hashSeed(`${theme}_${motifHint}_sky`);
    for (let y = 0; y < height; y++) {
      const band = y < height * 0.45 ? 2 : 3;
      for (let x = 0; x < width; x++) {
        const starRoll = (x * 73856093 ^ y * 19349663 ^ seed) >>> 0;
        if (starRoll % 67 === 0) {
          setPx(grid, x, y, 12);
        } else if (starRoll % 97 === 0) {
          setPx(grid, x, y, 9);
        } else {
          setPx(grid, x, y, band);
        }
      }
    }
    return grid;
  }
  if (role === "backdrop") {
    const seed = hashSeed(`${theme}_${motifHint}_backdrop`);
    for (let y = 0; y < height; y++) {
      const t = y / Math.max(1, height - 1);
      const baseColor = t < 0.45 ? 2 : t < 0.78 ? 3 : 5;
      for (let x = 0; x < width; x++) {
        setPx(grid, x, y, baseColor);
        if (t < 0.72) {
          const star = (x * 92821 + y * 68917 + seed >>> 0) % 113;
          if (star === 0) setPx(grid, x, y, 12);
          else if (star === 1) setPx(grid, x, y, 8);
        }
      }
    }
    const horizonY = Math.floor(height * 0.68);
    for (let x = 0; x < width; x++) {
      const ridge = theme === "cyber" || theme === "business" ? Math.floor((Math.floor(x / 10) * 37 + seed) % 18 + 4) : Math.floor(Math.abs(Math.sin(x * 0.12) * 14 + Math.cos(x * 0.05) * 8));
      for (let y = Math.max(0, horizonY - ridge); y < height; y++) {
        setPx(grid, x, y, y > horizonY ? 2 : 7);
      }
      if (theme === "cyber" && x % 10 === 4) {
        setPx(grid, x, horizonY - Math.max(2, ridge - 3), 8);
      }
    }
    fillRect(grid, 0, horizonY, width, 2, 8);
    return grid;
  }
  fillRect(grid, 0, 0, width, height, 2);
  fillRect(grid, 2, 2, width - 4, height - 4, 3);
  fillCircle(grid, width * 0.72, height * 0.42, Math.min(width, height) * 0.24, 4);
  fillCircle(grid, width * 0.35, height * 0.56, Math.min(width, height) * 0.16, 6);
  fillRect(grid, width * 0.1, height * 0.24, width * 0.42, Math.max(3, height * 0.12), 12);
  fillRect(grid, width * 0.1, height * 0.44, width * 0.32, Math.max(2, height * 0.08), 8);
  return grid;
}
function pixelsToSvgDataUrl(graphic) {
  const w = Math.max(1, graphic.width);
  const h = Math.max(1, graphic.height);
  const rects = [];
  for (let y = 0; y < h; y++) {
    const row = graphic.pixels[y] || [];
    for (let x = 0; x < w; x++) {
      const idx = row[x] || 0;
      if (idx === 0) continue;
      const hex = graphic.palette[idx] || "#38bdf8";
      if (!hex || hex === "#00000000") continue;
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${hex}"/>`);
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${rects.join("")}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
function hydrateGraphicDataUrl(graphic) {
  if (typeof document !== "undefined") {
    try {
      const canvas = createGraphicCanvas(graphic);
      graphic.canvas = canvas;
      graphic.dataUrl = canvas.toDataURL("image/png");
      return graphic;
    } catch {
    }
  }
  if (!graphic.dataUrl) {
    graphic.dataUrl = pixelsToSvgDataUrl(graphic);
  }
  return graphic;
}
function generateThemeSvgDataUrl(opts) {
  const pal = THEME_PALETTES[opts.theme] || THEME_PALETTES.retro;
  const primary = normalizeHexColor(opts.primary) || pal.primary;
  const secondary = normalizeHexColor(opts.secondary) || pal.secondary;
  const accent = normalizeHexColor(opts.accent) || pal.accent;
  const w = opts.width || (opts.role === "app_icon" ? 128 : 640);
  const h = opts.height || (opts.role === "app_icon" ? 128 : 320);
  const title = escapeXml((opts.title || "WXDIV Visual").slice(0, 38));
  const subtitle = escapeXml((opts.subtitle || opts.theme.toUpperCase()).slice(0, 56));
  const seed = hashSeed(`${opts.theme}_${opts.title}_${opts.role}`);
  const gridLines = [];
  for (let gx = 40; gx < w; gx += 48) {
    gridLines.push(`<line x1="${gx}" y1="0" x2="${gx}" y2="${h}" stroke="${primary}" stroke-opacity="0.12" stroke-width="1"/>`);
  }
  for (let gy = 40; gy < h; gy += 48) {
    gridLines.push(`<line x1="0" y1="${gy}" x2="${w}" y2="${gy}" stroke="${primary}" stroke-opacity="0.12" stroke-width="1"/>`);
  }
  const stars = [];
  for (let i = 0; i < 18; i++) {
    const sx = (seed + i * 97) % (w - 40) + 20;
    const sy = (seed + i * 53) % Math.max(40, Math.floor(h * 0.72)) + 14;
    const sr = i % 3 + 1.2;
    stars.push(`<circle cx="${sx}" cy="${sy}" r="${sr}" fill="${i % 2 === 0 ? accent : "#ffffff"}" fill-opacity="0.65"/>`);
  }
  if (opts.role === "app_icon") {
    const svg2 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${primary}"/><stop offset="100%" stop-color="${secondary}"/></linearGradient></defs><rect width="${w}" height="${h}" rx="28" fill="${pal.bgDark}"/><rect x="8" y="8" width="${w - 16}" height="${h - 16}" rx="22" fill="url(#g)" fill-opacity="0.22" stroke="${primary}" stroke-width="2"/><circle cx="${w * 0.5}" cy="${h * 0.44}" r="${w * 0.22}" fill="url(#g)"/><rect x="${w * 0.28}" y="${h * 0.72}" width="${w * 0.44}" height="10" rx="5" fill="${accent}"/></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg2)}`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${pal.bgDark}"/><stop offset="60%" stop-color="${pal.bgMid}"/><stop offset="100%" stop-color="${secondary}" stop-opacity="0.45"/></linearGradient><linearGradient id="orb" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${primary}"/><stop offset="100%" stop-color="${accent}"/></linearGradient></defs><rect width="${w}" height="${h}" rx="18" fill="url(#bg)"/>${gridLines.join("")}${stars.join("")}<circle cx="${Math.round(w * 0.78)}" cy="${Math.round(h * 0.44)}" r="${Math.round(Math.min(w, h) * 0.28)}" fill="url(#orb)" fill-opacity="0.28"/><circle cx="${Math.round(w * 0.78)}" cy="${Math.round(h * 0.44)}" r="${Math.round(Math.min(w, h) * 0.17)}" fill="url(#orb)" fill-opacity="0.72"/><path d="M0 ${Math.round(h * 0.82)} Q ${Math.round(w * 0.28)} ${Math.round(h * 0.66)} ${Math.round(w * 0.55)} ${Math.round(h * 0.78)} T ${w} ${Math.round(h * 0.72)} L ${w} ${h} L 0 ${h} Z" fill="${primary}" fill-opacity="0.24"/><rect x="32" y="${Math.round(h * 0.26)}" width="110" height="24" rx="12" fill="${primary}" fill-opacity="0.22" stroke="${accent}" stroke-opacity="0.6"/><text x="48" y="${Math.round(h * 0.26 + 16)}" font-family="system-ui,sans-serif" font-size="11" font-weight="700" fill="${accent}">${escapeXml(opts.theme.toUpperCase())}</text><text x="32" y="${Math.round(h * 0.52)}" font-family="system-ui,sans-serif" font-size="28" font-weight="800" fill="#ffffff">${title}</text><text x="32" y="${Math.round(h * 0.65)}" font-family="system-ui,sans-serif" font-size="15" font-weight="500" fill="#cbd5e1">${subtitle}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
function generateProceduralDivGraphic(opts) {
  const width = Math.max(8, Math.min(320, Math.round(opts.width || 32)));
  const height = Math.max(8, Math.min(240, Math.round(opts.height || 32)));
  const palette = buildPaletteForItem(opts.theme, opts);
  const pixels = renderMotifPixels(opts.role, opts.theme, width, height, opts.motif || opts.name);
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const graphic = {
    id: opts.id,
    name: sanitizeSlug(opts.name, `spr_${opts.id}`),
    description: opts.caption || `${opts.role} (${opts.theme})`,
    width,
    height,
    cx,
    cy,
    cpoints: [
      { id: 0, x: cx, y: cy },
      { id: 1, x: cx, y: Math.max(0, Math.floor(height * 0.15)) }
    ],
    palette,
    pixels
  };
  if (opts.role === "app_banner" || opts.role === "app_icon" || opts.role === "web_hero" || opts.role === "web_card") {
    graphic.dataUrl = generateThemeSvgDataUrl({
      role: opts.role,
      theme: opts.theme,
      title: opts.caption || opts.name,
      subtitle: opts.motif || `Recurso visual ${opts.theme}`,
      primary: opts.primaryColor,
      secondary: opts.secondaryColor,
      accent: opts.accentColor,
      width: opts.role === "app_icon" ? 128 : 640,
      height: opts.role === "app_icon" ? 128 : 300
    });
  } else {
    hydrateGraphicDataUrl(graphic);
  }
  return graphic;
}
function deriveProjectTitle(prompt, domain) {
  const clean = String(prompt || "").replace(/```[\s\S]*?```/g, " ").replace(/\b(crea|genera|haz|construye|dibuja|disena|una?|el|la|los|las|para|con|sprites?|fpg|mapas?|imagenes?|texturas?|codigo|div)\b/gi, " ").replace(/\s+/g, " ").trim();
  const words = clean.split(" ").filter(Boolean).slice(0, 5);
  if (words.length >= 2) {
    return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").slice(0, 36);
  }
  if (domain === "3d") return "Escena 3D Modo 8";
  if (domain === "web") return "Plataforma Web Interactiva";
  if (domain === "app") return "Aplicacion Visual WXDIV";
  return "Aventura Arcade 2D";
}
function inferVisualAssetPlanFromPrompt(prompt, domainOverride, existingCode) {
  const domain = detectVisualAssetDomain(prompt, existingCode, domainOverride);
  const theme = detectVisualAssetTheme(prompt);
  const title = deriveProjectTitle(prompt, domain);
  const slug = sanitizeSlug(title, domain);
  const pal = THEME_PALETTES[theme];
  if (domain === "3d") {
    const texWall = `TEX_${theme.toUpperCase()}_WALL`;
    const texFloor = `TEX_${theme.toUpperCase()}_FLOOR`;
    const texSky = `TEX_${theme.toUpperCase()}_SKY`;
    return {
      domain,
      theme,
      title,
      fpgName: "dungeon.fpg",
      backgroundColor: pal.bgDark,
      assets: [
        {
          kind: "texture",
          role: "tile_wall",
          id: 501,
          name: texWall,
          width: 64,
          height: 64,
          motif: prompt,
          caption: `Muro 3D ${theme}`
        },
        {
          kind: "texture",
          role: "tile_floor",
          id: 502,
          name: texFloor,
          width: 64,
          height: 64,
          motif: prompt,
          caption: `Suelo 3D ${theme}`
        },
        {
          kind: "texture",
          role: "tile_sky",
          id: 503,
          name: texSky,
          width: 64,
          height: 64,
          motif: prompt,
          caption: `Cielo 3D ${theme}`
        },
        {
          kind: "sprite",
          role: "enemy",
          id: 103,
          name: `sentinel_${theme}`,
          width: 32,
          height: 32,
          motif: prompt,
          caption: "Entidad 3D"
        }
      ]
    };
  }
  if (domain === "web") {
    return {
      domain,
      theme,
      title,
      fpgName: `${slug}_web.fpg`,
      backgroundColor: pal.bgDark,
      assets: [
        {
          kind: "image",
          role: "web_hero",
          id: 201,
          name: `hero_${slug}`,
          width: 640,
          height: 300,
          caption: title,
          motif: `Experiencia web ${theme} generada localmente`
        },
        {
          kind: "image",
          role: "web_card",
          id: 202,
          name: `card_alpha_${slug}`,
          width: 480,
          height: 240,
          caption: "Modulo Interactivo",
          motif: "Arquitectura modular lista para produccion"
        },
        {
          kind: "image",
          role: "web_card",
          id: 203,
          name: `card_beta_${slug}`,
          width: 480,
          height: 240,
          caption: "Motor Multimedia",
          motif: "Graficos vectoriales y respuesta inmediata"
        }
      ]
    };
  }
  if (domain === "app") {
    return {
      domain,
      theme,
      title,
      fpgName: `${slug}_app.fpg`,
      backgroundColor: "#f1f5f9",
      assets: [
        {
          kind: "image",
          role: "app_banner",
          id: 301,
          name: `banner_${slug}`,
          width: 592,
          height: 112,
          caption: title,
          motif: "Panel operativo interactivo"
        },
        {
          kind: "image",
          role: "app_icon",
          id: 302,
          name: `icono_${slug}`,
          width: 128,
          height: 128,
          caption: "Icono App",
          motif: title
        }
      ]
    };
  }
  return {
    domain: "2d",
    theme,
    title,
    fpgName: `${slug}.fpg`,
    mapName: `fondo_${slug}.map`,
    backgroundColor: pal.bgDark,
    assets: [
      {
        kind: "sprite",
        role: "player",
        id: 101,
        name: `heroe_${theme}`,
        width: 32,
        height: 32,
        motif: prompt,
        caption: "Jugador principal"
      },
      {
        kind: "sprite",
        role: "projectile",
        id: 102,
        name: `disparo_${theme}`,
        width: 16,
        height: 24,
        motif: prompt,
        caption: "Proyectil"
      },
      {
        kind: "sprite",
        role: "enemy",
        id: 103,
        name: `enemigo_${theme}`,
        width: 32,
        height: 32,
        motif: prompt,
        caption: "Enemigo"
      },
      {
        kind: "sprite",
        role: "coin",
        id: 104,
        name: `recompensa_${theme}`,
        width: 24,
        height: 24,
        motif: prompt,
        caption: "Coleccionable"
      },
      {
        kind: "map",
        role: "backdrop",
        id: 110,
        name: `fondo_${slug}`,
        width: 160,
        height: 120,
        motif: prompt,
        caption: `Escenario .MAP ${theme}`
      }
    ]
  };
}
function buildDomainVisualDivCode(params) {
  const { plan } = params;
  const progName = sanitizeIdentifier(plan.title, `proyecto_${plan.domain}`);
  const safeTitle = escapeDivString(plan.title);
  if (plan.domain === "3d") {
    const wallTex = params.mode8WallTex || `TEX_${plan.theme.toUpperCase()}_WALL`;
    const floorTex = params.mode8FloorTex || `TEX_${plan.theme.toUpperCase()}_FLOOR`;
    const skyTex = params.mode8SkyTex || `TEX_${plan.theme.toUpperCase()}_SKY`;
    return `PROGRAM ${progName};

GLOBAL
  int fpg_3d = 1;
  int energia = 100;
  int cristales = 0;

BEGIN
  set_mode(m640x480);
  set_fps(60);
  fpg_3d = load_fpg("dungeon.fpg");
  start_mode8_hybrid(0, "${wallTex}", "${floorTex}", "${skyTex}");

  m8_set_doom_sector(0, 0, 140, "${floorTex}", "${skyTex}", 200);
  m8_add_doom_line(-480, -480, 480, -480, 0, "${wallTex}");
  m8_add_doom_line(480, -480, 480, 480, 0, "${wallTex}");
  m8_add_doom_line(480, 480, -480, 480, 0, "${wallTex}");
  m8_add_doom_line(-480, 480, -480, -480, 0, "${wallTex}");

  camara_3d(0, -180, 40);
  centinela_3d(160, 120, ${params.enemyGraphId});

  LOOP
    write(0, 18, 18, 0, "${safeTitle} [Modo 8]");
    write(0, 18, 36, 0, "Texturas: ${wallTex} / ${floorTex}");
    FRAME;
  END
END

PROCESS camara_3d(int px, int py, int pz)
BEGIN
  x = px;
  y = py;
  z = pz;
  ctype = c_m8;
  LOOP
    IF (key(_left)) angle += 3000; END
    IF (key(_right)) angle -= 3000; END
    IF (key(_up)) advance(8); END
    IF (key(_down)) advance(-6); END
    FRAME;
  END
END

PROCESS centinela_3d(int px, int py, int g)
BEGIN
  x = px;
  y = py;
  z = 24;
  file = 1;
  graph = g;
  ctype = c_m8;
  LOOP
    angle += 1500;
    FRAME;
  END
END`;
  }
  if (plan.domain === "web") {
    const heroUrl = escapeDivString(params.heroImageUrl || "");
    const card1Url = escapeDivString(params.cardImageUrls[0] || heroUrl);
    const card2Url = escapeDivString(params.cardImageUrls[1] || card1Url);
    const themeTag = plan.theme === "business" ? "saas" : plan.theme === "cyber" ? "cyber" : "space";
    return `PROGRAM ${progName};

BEGIN
  set_mode(m640x480);
  set_fps(60);
  set_html5_mode(1);

  web_page("${safeTitle}", "${themeTag}");
  web_navbar("${safeTitle}", "Inicio,Galeria,Funciones,Contacto");
  web_hero("${safeTitle}", "Experiencia web visual con recursos graficos generados localmente.", "Explorar", "${themeTag}", "${heroUrl}");
  web_image("${heroUrl}", "${safeTitle}", "Escena principal generada localmente por el motor visual");
  web_card("Modulo Grafico", "Ilustracion vectorial SVG adaptada al tema ${plan.theme}.", "${card1Url}", "Ver detalles");
  web_card("Motor Interactivo", "Despliegue HTML5 inmediato sin APIs externas.", "${card2Url}", "Abrir demo");
  web_feature("Graficos Locales", "SVG y sprites creados directamente en tu navegador.");
  web_feature("Exportacion Completa", "Listo para WebGL, HTML5 y editor DIV.");
  web_footer("${safeTitle} - WXDIV 3.0", "Generado localmente");

  LOOP
    FRAME;
  END
END`;
  }
  if (plan.domain === "app") {
    const bannerUrl = escapeDivString(params.appBannerUrl || "");
    const iconUrl = escapeDivString(params.appIconUrl || bannerUrl);
    return `PROGRAM ${progName};

GLOBAL
  string filtro_busqueda = "";
  string estado_app = "Recursos visuales cargados";
  int total_items = 2;

BEGIN
  set_mode(m640x480);
  set_fps(60);
  screen_color(rgb(241, 245, 249));
  set_html5_mode(1);

  LOOP
    draw_box(16, 16, 624, 68, "#1e293b");
    write(0, 88, 34, 0, "${safeTitle}");
    draw_picturebox(26, 22, 48, 48, "${iconUrl}");

    draw_image(24, 78, 592, 108, "${bannerUrl}", "${safeTitle}");

    draw_input(24, 198, 412, 36, filtro_busqueda, "Escribe un elemento o categoria...");
    draw_button(448, 198, 168, 36, "+ Agregar", agregar_click);

    draw_table(24, 246, 592, 162, "ID,Recurso,Estado", "1,Banner visual ${plan.theme},Activo|2,Icono SVG local,Listo");

    draw_button(24, 422, 160, 38, "Actualizar", actualizar_click);
    draw_button(196, 422, 160, 38, "Limpiar", limpiar_click);
    write(0, 376, 434, 0, estado_app);

    FRAME;
  END
END

PROCESS agregar_click()
BEGIN
  total_items++;
  estado_app = "Elemento guardado";
  sound(1, 80, 360);
END

PROCESS actualizar_click()
BEGIN
  estado_app = "Panel actualizado";
END

PROCESS limpiar_click()
BEGIN
  filtro_busqueda = "";
  estado_app = "Filtro reiniciado";
END`;
  }
  const mapLine = params.mapFileName ? `  mapa_fondo = load_map("${escapeDivString(params.mapFileName)}");
  put_screen(0, mapa_fondo);
` : "";
  const mapDecl = params.mapFileName ? "  int mapa_fondo = 0;\n" : "";
  return `PROGRAM ${progName};

GLOBAL
  int fpg_juego = 0;
${mapDecl}  int puntuacion = 0;
  int vidas = 3;

BEGIN
  set_mode(m640x480);
  set_fps(60);
  screen_color(rgb(10, 15, 34));
  fpg_juego = load_fpg("${escapeDivString(plan.fpgName)}");
${mapLine}
  jugador(320, 410);
  enemigo_patrulla(140, 110);
  enemigo_patrulla(480, 140);
  moneda_coleccionable(320, 220);

  LOOP
    write(0, 16, 16, 0, "${safeTitle}");
    write(0, 16, 34, 0, "Puntos:");
    write_int(0, 92, 34, 0, OFFSET puntuacion);
    write(0, 520, 16, 0, "Vidas:");
    write_int(0, 580, 16, 0, OFFSET vidas);
    FRAME;
  END
END

PROCESS jugador(int px, int py)
PRIVATE
  int cooldown = 0;
BEGIN
  x = px;
  y = py;
  file = fpg_juego;
  graph = ${params.playerGraphId};
  size = 115;

  LOOP
    IF (key(_left) && x > 32) x -= 6; END
    IF (key(_right) && x < 608) x += 6; END
    IF (key(_up) && y > 40) y -= 5; END
    IF (key(_down) && y < 445) y += 5; END

    IF (cooldown > 0) cooldown--; END
    IF (key(_space) && cooldown == 0)
      disparo_jugador(x, y - 22);
      cooldown = 12;
      sound(1, 70, 520);
    END

    FRAME;
  END
END

PROCESS disparo_jugador(int px, int py)
BEGIN
  x = px;
  y = py;
  file = fpg_juego;
  graph = ${params.projectileGraphId};
  size = 100;

  WHILE (y > -20)
    y -= 10;
    FRAME;
  END
END

PROCESS enemigo_patrulla(int px, int py)
PRIVATE
  int vx = 3;
BEGIN
  x = px;
  y = py;
  file = fpg_juego;
  graph = ${params.enemyGraphId};
  size = 110;

  LOOP
    x += vx;
    IF (x < 40 || x > 600)
      vx = -vx;
    END

    IF (collision(TYPE disparo_jugador))
      puntuacion += 100;
      sound(2, 90, 220);
      x = rand(60, 580);
      y = 70;
    END

    FRAME;
  END
END

PROCESS moneda_coleccionable(int px, int py)
BEGIN
  x = px;
  y = py;
  file = fpg_juego;
  graph = ${params.coinGraphId};
  size = 100;

  LOOP
    angle += 4000;
    IF (collision(TYPE jugador))
      puntuacion += 50;
      sound(3, 75, 680);
      x = rand(60, 580);
      y = rand(90, 360);
    END
    FRAME;
  END
END`;
}
function adaptExisting2DCodeWithVisualAssets(existingCode, opts) {
  let code = existingCode;
  if (!/\bPROGRAM\b/i.test(code)) return "";
  if (/load_fpg\s*\(\s*["'][^"']*["']\s*\)/i.test(code)) {
    code = code.replace(
      /load_fpg\s*\(\s*["'][^"']*["']\s*\)/i,
      `load_fpg("${escapeDivString(opts.fpgName)}")`
    );
  }
  if (opts.mapName && !/\bput_screen\b/i.test(code)) {
    code = code.replace(
      /(load_fpg\s*\([^)]*\)\s*;)/i,
      `$1
  load_map("${escapeDivString(opts.mapName)}");
  put_screen(0, 1);`
    );
  }
  const replaceProcessGraph = (src, regex, graphId) => {
    return src.replace(regex, (full, prefix, _oldId, suffix) => `${prefix}${graphId}${suffix}`);
  };
  code = replaceProcessGraph(
    code,
    /(PROCESS\s+jugador[\s\S]{0,300}?\bgraph\s*=\s*)(\d+)(\s*;)/i,
    opts.playerGraphId
  );
  code = replaceProcessGraph(
    code,
    /(PROCESS\s+disparo[^\s(]*[\s\S]{0,260}?\bgraph\s*=\s*)(\d+)(\s*;)/i,
    opts.projectileGraphId
  );
  code = replaceProcessGraph(
    code,
    /(PROCESS\s+enemigo[^\s(]*[\s\S]{0,260}?\bgraph\s*=\s*)(\d+)(\s*;)/i,
    opts.enemyGraphId
  );
  code = replaceProcessGraph(
    code,
    /(PROCESS\s+(?:moneda|item|coleccionable)[^\s(]*[\s\S]{0,260}?\bgraph\s*=\s*)(\d+)(\s*;)/i,
    opts.coinGraphId
  );
  return code;
}
function generate_visual_assets(prompt, domainOrOptions, explicitPlan) {
  const options = typeof domainOrOptions === "string" ? { domain: domainOrOptions } : domainOrOptions || {};
  const bridge = activeVisualBridge;
  const editorBridge = getDivEditorBridge();
  const currentCode = options.currentCode ?? editorBridge?.getCurrentCode() ?? "";
  const plan = explicitPlan || inferVisualAssetPlanFromPrompt(prompt, options.domain, currentCode);
  const existingFpgs = options.existingFpgPackages || bridge?.getFpgPackages() || [];
  const existingMaps = options.existingMapFiles || bridge?.getMapFiles() || [];
  const engineLabel = options.engineLabel || "Generador Visual Local";
  const sprites = [];
  const mode8Textures = [];
  const webImages = [];
  const generatedMedia = [];
  let mapFile;
  let playerGraphId = 101;
  let projectileGraphId = 102;
  let enemyGraphId = 103;
  let coinGraphId = 104;
  let mode8WallTex;
  let mode8FloorTex;
  let mode8SkyTex;
  let heroImageUrl;
  const cardImageUrls = [];
  let appBannerUrl;
  let appIconUrl;
  plan.assets.forEach((item, index) => {
    const graphicId = item.id || 101 + index;
    const graphic = generateProceduralDivGraphic({
      id: graphicId,
      name: item.name,
      role: item.role,
      theme: plan.theme,
      width: item.width,
      height: item.height,
      primaryColor: item.primaryColor,
      secondaryColor: item.secondaryColor,
      accentColor: item.accentColor,
      motif: item.motif,
      caption: item.caption || item.name
    });
    if (item.role === "player") playerGraphId = graphic.id;
    else if (item.role === "projectile") projectileGraphId = graphic.id;
    else if (item.role === "enemy" || item.role === "boss") enemyGraphId = graphic.id;
    else if (item.role === "coin" || item.role === "gem") coinGraphId = graphic.id;
    if (item.kind === "map" || item.role === "backdrop") {
      const mapFilename = plan.mapName || `${sanitizeSlug(item.name, "fondo")}.map`;
      const nextMapId = Math.max(
        1,
        ...existingMaps.map((m) => Number(m.id) || 0).concat([0])
      ) + (existingMaps.some((m) => m.filename.toLowerCase() === mapFilename.toLowerCase()) ? 0 : 1);
      const mapGraphic = { ...graphic, id: 1, filename: mapFilename };
      mapFile = {
        id: nextMapId,
        name: item.caption || item.name,
        filename: mapFilename,
        virtualPath: `/maps/${mapFilename}`,
        description: `Mapa ${plan.theme} generado localmente (${graphic.width}x${graphic.height})`,
        graphic: mapGraphic
      };
      generatedMedia.push({
        id: `vis_map_${Date.now().toString(36)}_${index}`,
        kind: "map",
        name: mapFilename,
        slug: sanitizeSlug(item.name, "mapa"),
        summary: `${mapFilename} (${graphic.width}x${graphic.height})`,
        diskPath: `/maps/${mapFilename}`,
        engineUsed: engineLabel,
        previewDataUrl: graphic.dataUrl,
        width: graphic.width,
        height: graphic.height,
        style: "backdrop"
      });
      if (typeof window !== "undefined") {
        try {
          saveGeneratedMediaAssetToAssetTree({
            name: mapFilename.replace(/\.map$/i, ""),
            ext: "map",
            previewDataUrl: graphic.dataUrl,
            mediaDataUrl: graphic.dataUrl,
            divSnippet: `load_map("${mapFilename}");
put_screen(0, 1);`
          });
        } catch {
        }
      }
      return;
    }
    if (item.kind === "texture" || item.role.startsWith("tile_")) {
      const canonicalTex = item.name.toUpperCase();
      const texGraphic = { ...graphic, name: canonicalTex };
      mode8Textures.push(texGraphic);
      if (item.role === "tile_wall") mode8WallTex = canonicalTex;
      else if (item.role === "tile_floor") mode8FloorTex = canonicalTex;
      else if (item.role === "tile_sky") mode8SkyTex = canonicalTex;
      if (typeof window !== "undefined" && graphic.dataUrl) {
        try {
          saveCustomTexture({
            name: canonicalTex,
            displayName: item.caption || canonicalTex,
            kind: item.role === "tile_wall" ? "wall" : "flat",
            width: graphic.width,
            height: graphic.height,
            dataUrl: graphic.dataUrl,
            canvas: graphic.canvas,
            dominantColor: item.primaryColor || THEME_PALETTES[plan.theme].primary
          });
          saveGeneratedMediaAssetToAssetTree({
            name: canonicalTex.toLowerCase(),
            ext: "png",
            previewDataUrl: graphic.dataUrl,
            mediaDataUrl: graphic.dataUrl,
            divSnippet: `// Textura 3D ${canonicalTex}`
          });
        } catch {
        }
      }
      generatedMedia.push({
        id: `vis_tex_${Date.now().toString(36)}_${index}`,
        kind: "map",
        name: `${canonicalTex}.png`,
        slug: sanitizeSlug(canonicalTex),
        summary: `Textura Modo 8 ${canonicalTex} (${graphic.width}x${graphic.height})`,
        diskPath: `/textures/${canonicalTex}.png`,
        engineUsed: engineLabel,
        previewDataUrl: graphic.dataUrl,
        width: graphic.width,
        height: graphic.height,
        style: "tilemap"
      });
      return;
    }
    if (item.kind === "image" || item.role.startsWith("web_") || item.role.startsWith("app_")) {
      const dataUrl = graphic.dataUrl || "";
      if (item.role === "web_hero") heroImageUrl = dataUrl;
      else if (item.role === "web_card") cardImageUrls.push(dataUrl);
      else if (item.role === "app_banner") appBannerUrl = dataUrl;
      else if (item.role === "app_icon") appIconUrl = dataUrl;
      webImages.push({
        role: item.role,
        name: item.name,
        caption: item.caption || item.name,
        dataUrl,
        width: graphic.width,
        height: graphic.height
      });
      if (typeof window !== "undefined" && dataUrl) {
        try {
          saveGeneratedMediaAssetToAssetTree({
            name: item.name,
            ext: "png",
            previewDataUrl: dataUrl,
            mediaDataUrl: dataUrl,
            divSnippet: `// Imagen ${item.name}`
          });
        } catch {
        }
      }
      generatedMedia.push({
        id: `vis_img_${Date.now().toString(36)}_${index}`,
        kind: "map",
        name: `${item.name}.svg`,
        slug: sanitizeSlug(item.name),
        summary: `Imagen ${item.role} (${plan.domain.toUpperCase()})`,
        diskPath: `/assets/${item.name}.svg`,
        engineUsed: engineLabel,
        previewDataUrl: dataUrl,
        width: graphic.width,
        height: graphic.height,
        style: "backdrop"
      });
      sprites.push(graphic);
      return;
    }
    sprites.push(graphic);
    generatedMedia.push({
      id: `vis_spr_${Date.now().toString(36)}_${index}`,
      kind: "map",
      name: `${item.name} (#${graphic.id})`,
      slug: sanitizeSlug(item.name),
      summary: `Sprite #${graphic.id} (${graphic.width}x${graphic.height})`,
      diskPath: `/${plan.fpgName}#${graphic.id}`,
      engineUsed: engineLabel,
      previewDataUrl: graphic.dataUrl,
      width: graphic.width,
      height: graphic.height,
      style: "sprite"
    });
  });
  let fpgPackage;
  const fpgGraphics = [...sprites, ...mode8Textures];
  if (fpgGraphics.length > 0) {
    const existingMatch = existingFpgs.find(
      (pkg) => pkg.filename.toLowerCase() === plan.fpgName.toLowerCase()
    );
    const nextFpgId = existingMatch ? existingMatch.id : plan.domain === "3d" ? 1 : Math.max(2, ...existingFpgs.map((p) => Number(p.id) || 0)) + 1;
    const mergedExisting = existingMatch ? [...existingMatch.graphics] : [];
    for (const g of fpgGraphics) {
      const idx = mergedExisting.findIndex((item) => item.id === g.id);
      if (idx >= 0) mergedExisting[idx] = g;
      else mergedExisting.push(g);
    }
    fpgPackage = {
      id: nextFpgId,
      name: plan.domain === "3d" ? "Dungeon & Textures 3D" : plan.title,
      filename: plan.fpgName,
      virtualPath: `/fpg/${plan.fpgName}`,
      description: `Paquete FPG generado para ${plan.domain.toUpperCase()} (${plan.theme})`,
      graphics: mergedExisting
    };
  }
  const rawDivCode = buildDomainVisualDivCode({
    plan,
    playerGraphId,
    projectileGraphId,
    enemyGraphId,
    coinGraphId,
    mapFileName: mapFile?.filename,
    mode8WallTex,
    mode8FloorTex,
    mode8SkyTex,
    heroImageUrl,
    cardImageUrls,
    appBannerUrl,
    appIconUrl
  });
  const repairedBase = repairDivCode(rawDivCode);
  let mergedCode = repairedBase.fixedCode || rawDivCode;
  if (options.adaptExistingCode && currentCode.trim() && plan.domain === "2d") {
    const adapted = adaptExisting2DCodeWithVisualAssets(currentCode, {
      fpgName: plan.fpgName,
      mapName: mapFile?.filename,
      playerGraphId,
      projectileGraphId,
      enemyGraphId,
      coinGraphId
    });
    if (adapted.trim()) {
      const repairedAdapted = repairDivCode(adapted);
      if (validateDivSyntax(repairedAdapted.fixedCode).filter((d) => d.severity === "error").length === 0) {
        mergedCode = repairedAdapted.fixedCode;
      }
    }
  }
  const diagnostics = validateDivSyntax(mergedCode).filter((d) => d.severity === "error");
  let appliedToWorkspace = false;
  if (options.applyToWorkspace !== false && bridge) {
    try {
      bridge.applyVisualAssets({
        fpgPackage,
        mirroredMainGraphics: fpgGraphics,
        mapFile,
        mode8Textures,
        summary: `FPG ${plan.fpgName} (${fpgGraphics.length} graficos)${mapFile ? ` + ${mapFile.filename}` : ""}`
      });
      appliedToWorkspace = true;
    } catch {
      appliedToWorkspace = false;
    }
  }
  let injectedCode = false;
  if (options.injectCode && editorBridge) {
    try {
      editorBridge.applyFullCode(mergedCode, plan.title);
      injectedCode = true;
    } catch {
      injectedCode = false;
    }
  }
  const parts = [];
  if (sprites.length > 0) parts.push(`${sprites.length} sprites en ${plan.fpgName}`);
  if (mapFile) parts.push(`mapa ${mapFile.filename}`);
  if (mode8Textures.length > 0) parts.push(`${mode8Textures.length} texturas 3D`);
  if (webImages.length > 0) parts.push(`${webImages.length} ilustraciones SVG`);
  return {
    ok: diagnostics.length === 0,
    domain: plan.domain,
    theme: plan.theme,
    plan,
    summary: `Recursos generados (${plan.domain.toUpperCase()} / ${plan.theme}): ${parts.join(", ") || "paquete visual"}.`,
    fpgPackage,
    mirroredMainGraphics: fpgGraphics,
    mapFile,
    mode8Textures,
    webImages,
    generatedMedia,
    divCode: repairedBase.fixedCode || rawDivCode,
    mergedCode,
    appliedToWorkspace,
    injectedCode,
    diagnostics
  };
}

// src/server/androidCloudCompiler.ts
var import_node_forge = __toESM(require("node-forge"), 1);
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_node_child_process = require("node:child_process");
var import_node_util = require("node:util");
var import_jszip = __toESM(require("jszip"), 1);
var execFileAsync = (0, import_node_util.promisify)(import_node_child_process.execFile);
function formatColonHex(hex) {
  return hex.toUpperCase().match(/.{1,2}/g)?.join(":") || hex.toUpperCase();
}
function computeCertFingerprints(cert) {
  const derBytes = import_node_forge.default.asn1.toDer(import_node_forge.default.pki.certificateToAsn1(cert)).getBytes();
  const buf = Buffer.from(derBytes, "binary");
  return {
    sha256: formatColonHex(import_node_crypto.default.createHash("sha256").update(buf).digest("hex")),
    sha1: formatColonHex(import_node_crypto.default.createHash("sha1").update(buf).digest("hex")),
    md5: formatColonHex(import_node_crypto.default.createHash("md5").update(buf).digest("hex"))
  };
}
async function checkCommandExists(cmd, args = ["--version"]) {
  try {
    await execFileAsync(cmd, args, { timeout: 2500 });
    return true;
  } catch {
    return false;
  }
}
async function getCloudCompilerCapabilities() {
  const [hasJava, hasGradle] = await Promise.all([
    checkCommandExists("java", ["-version"]),
    checkCommandExists("gradle", ["-version"])
  ]);
  const hasAndroidSdk = Boolean(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT);
  return {
    cryptoSigning: true,
    pkcs12Supported: true,
    pkcs7JarSigning: true,
    hasJava,
    hasGradle,
    hasAndroidSdk,
    hasLocalAndroidSdk: hasJava && hasAndroidSdk,
    hasRemoteRunner: false,
    remoteRunnerUrlConfigured: false,
    githubActionsSupported: false
  };
}
function generateReleaseKeystore(input) {
  const alias = (input.alias || "wxdiv-release").replace(/[^a-zA-Z0-9._-]/g, "") || "wxdiv-release";
  const generatedPassword = import_node_crypto.default.randomBytes(18).toString("base64url");
  const storePassword = typeof input.storePassword === "string" && input.storePassword.trim().length >= 8 ? input.storePassword.trim() : generatedPassword;
  const keyPassword = typeof input.keyPassword === "string" && input.keyPassword.trim().length >= 8 ? input.keyPassword.trim() : storePassword;
  const keySize = input.keySize === 4096 ? 4096 : 2048;
  const validityYears = Math.min(50, Math.max(10, Number(input.validityYears) || 25));
  const commonName = (input.commonName || "WXDIV Publisher").trim().slice(0, 64);
  const organizationUnit = (input.organizationUnit || "Mobile Studio").trim().slice(0, 64);
  const organization = (input.organization || "Winebox Digital").trim().slice(0, 64);
  const locality = (input.locality || "Madrid").trim().slice(0, 64);
  const state = (input.state || "Madrid").trim().slice(0, 64);
  const country = ((input.country || "ES").trim().toUpperCase().replace(/[^A-Z]/g, "") || "ES").slice(0, 2);
  const keys = import_node_forge.default.pki.rsa.generateKeyPair(keySize);
  const cert = import_node_forge.default.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = import_node_crypto.default.randomBytes(8).toString("hex");
  const now = /* @__PURE__ */ new Date();
  const validUntil = new Date(now);
  validUntil.setFullYear(now.getFullYear() + validityYears);
  cert.validity.notBefore = now;
  cert.validity.notAfter = validUntil;
  const attrs = [
    { name: "commonName", value: commonName },
    { shortName: "OU", value: organizationUnit },
    { name: "organizationName", value: organization },
    { name: "localityName", value: locality },
    { shortName: "ST", value: state },
    { name: "countryName", value: country }
  ];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.setExtensions([
    { name: "basicConstraints", cA: false },
    {
      name: "keyUsage",
      digitalSignature: true,
      nonRepudiation: true,
      keyEncipherment: true
    },
    {
      name: "extKeyUsage",
      codeSigning: true
    },
    { name: "subjectKeyIdentifier" }
  ]);
  cert.sign(keys.privateKey, import_node_forge.default.md.sha256.create());
  const p12Asn1 = import_node_forge.default.pkcs12.toPkcs12Asn1(keys.privateKey, [cert], storePassword, {
    friendlyName: alias,
    algorithm: "3des",
    generateLocalKeyId: true
  });
  const p12Der = import_node_forge.default.asn1.toDer(p12Asn1).getBytes();
  const keystoreP12Base64 = Buffer.from(p12Der, "binary").toString("base64");
  const uploadCertificatePem = import_node_forge.default.pki.certificateToPem(cert);
  const fingerprints = computeCertFingerprints(cert);
  const subjectString = `CN=${commonName}, OU=${organizationUnit}, O=${organization}, L=${locality}, ST=${state}, C=${country}`;
  const keystoreProperties = `# WXDIV 3.0 Release Signing Configuration
storeFile=signing/release-keystore.p12
storeType=PKCS12
storePassword=${storePassword}
keyAlias=${alias}
keyPassword=${keyPassword}
`;
  const gradleSigningSnippet = `signingConfigs {
    release {
        storeFile file("signing/release-keystore.p12")
        storeType "PKCS12"
        storePassword props["storePassword"]
        keyAlias props["keyAlias"]
        keyPassword props["keyPassword"]
    }
}`;
  return {
    alias,
    keySize,
    validityYears,
    validFrom: now.toISOString(),
    validUntil: validUntil.toISOString(),
    subject: subjectString,
    serialNumber: cert.serialNumber,
    keystoreP12Base64,
    uploadCertificatePem,
    keystoreProperties,
    gradleSigningSnippet,
    fingerprints
  };
}
function inspectKeystoreP12(p12Base64, password) {
  const der = Buffer.from(p12Base64, "base64").toString("binary");
  const asn1 = import_node_forge.default.asn1.fromDer(der);
  const p12 = import_node_forge.default.pkcs12.pkcs12FromAsn1(asn1, password);
  const certBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.certBag })[import_node_forge.default.pki.oids.certBag] || [];
  const keyBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag })[import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag] || p12.getBags({ bagType: import_node_forge.default.pki.oids.keyBag })[import_node_forge.default.pki.oids.keyBag] || [];
  if (certBags.length === 0 || !certBags[0].cert) {
    throw new Error("El archivo PKCS#12 no contiene ning\xFAn certificado X.509 v\xE1lido.");
  }
  if (keyBags.length === 0 || !keyBags[0].key) {
    throw new Error("El archivo PKCS#12 no contiene ninguna clave privada para firmar.");
  }
  const certBag = certBags[0];
  const cert = certBag.cert;
  const friendlyName = certBag.attributes?.friendlyName && certBag.attributes.friendlyName[0] || keyBags[0].attributes?.friendlyName && keyBags[0].attributes.friendlyName[0] || "wxdiv-release";
  const subjectParts = cert.subject.attributes.map(
    (a) => `${a.shortName || a.name}=${a.value}`
  );
  const fingerprints = computeCertFingerprints(cert);
  const uploadCertificatePem = import_node_forge.default.pki.certificateToPem(cert);
  return {
    alias: friendlyName,
    subject: subjectParts.join(", "),
    serialNumber: cert.serialNumber,
    validFrom: cert.validity.notBefore.toISOString(),
    validUntil: cert.validity.notAfter.toISOString(),
    fingerprints,
    uploadCertificatePem,
    hasPrivateKey: true
  };
}
async function signPackageManifestArchive(params) {
  const { entries, keystoreP12Base64, password } = params;
  const der = Buffer.from(keystoreP12Base64, "base64").toString("binary");
  const asn1 = import_node_forge.default.asn1.fromDer(der);
  const p12 = import_node_forge.default.pkcs12.pkcs12FromAsn1(asn1, password);
  const certBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.certBag })[import_node_forge.default.pki.oids.certBag] || [];
  const keyBags = p12.getBags({ bagType: import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag })[import_node_forge.default.pki.oids.pkcs8ShroudedKeyBag] || p12.getBags({ bagType: import_node_forge.default.pki.oids.keyBag })[import_node_forge.default.pki.oids.keyBag] || [];
  if (!certBags[0]?.cert || !keyBags[0]?.key) {
    throw new Error("No se pudo extraer la clave privada y certificado del keystore.");
  }
  const cert = certBags[0].cert;
  const privateKey = keyBags[0].key;
  const fingerprints = computeCertFingerprints(cert);
  if (!Array.isArray(entries) || entries.length === 0 || entries.length > 2e3) {
    throw new Error("Cantidad de archivos inv\xE1lida para firmar el paquete.");
  }
  const zip = new import_jszip.default();
  let manifestText = "Manifest-Version: 1.0\r\nCreated-By: WXDIV 3.0 Cloud Signer (node-forge)\r\n\r\n";
  let sfSections = "";
  let totalDecodedBytes = 0;
  for (const entry of entries) {
    if (!entry || typeof entry.path !== "string" || typeof entry.contentBase64 !== "string") {
      throw new Error("Entrada de archivo inv\xE1lida en la solicitud de firma.");
    }
    const cleanPath = entry.path.replace(/\\/g, "/").replace(/^\/+/, "").trim();
    if (!cleanPath || cleanPath.length > 260 || /[\r\n\0]/.test(cleanPath) || cleanPath.split("/").some((seg) => seg === "" || seg === "." || seg === "..") || cleanPath.startsWith("META-INF/")) {
      continue;
    }
    const rawBuf = Buffer.from(entry.contentBase64, "base64");
    totalDecodedBytes += rawBuf.length;
    if (totalDecodedBytes > 32 * 1024 * 1024) {
      throw new Error("El tama\xF1o total del paquete excede el l\xEDmite de 32 MB.");
    }
    zip.file(cleanPath, rawBuf);
    const sha256B64 = import_node_crypto.default.createHash("sha256").update(rawBuf).digest("base64");
    const section = `Name: ${cleanPath}\r
SHA-256-Digest: ${sha256B64}\r
\r
`;
    manifestText += section;
    const sectionDigestB64 = import_node_crypto.default.createHash("sha256").update(Buffer.from(section, "utf8")).digest("base64");
    sfSections += `Name: ${cleanPath}\r
SHA-256-Digest: ${sectionDigestB64}\r
\r
`;
  }
  const manifestDigestB64 = import_node_crypto.default.createHash("sha256").update(Buffer.from(manifestText, "utf8")).digest("base64");
  const sfText = `Signature-Version: 1.0\r
Created-By: WXDIV 3.0 Cloud Signer\r
SHA-256-Digest-Manifest: ${manifestDigestB64}\r
\r
` + sfSections;
  const p7 = import_node_forge.default.pkcs7.createSignedData();
  p7.content = import_node_forge.default.util.createBuffer(sfText, "utf8");
  p7.addCertificate(cert);
  p7.addSigner({
    key: privateKey,
    certificate: cert,
    digestAlgorithm: import_node_forge.default.pki.oids.sha256,
    authenticatedAttributes: [
      { type: import_node_forge.default.pki.oids.contentType, value: import_node_forge.default.pki.oids.data },
      { type: import_node_forge.default.pki.oids.messageDigest },
      { type: import_node_forge.default.pki.oids.signingTime, value: /* @__PURE__ */ new Date() }
    ]
  });
  p7.sign({ detached: true });
  const p7DerBytes = import_node_forge.default.asn1.toDer(p7.toAsn1()).getBytes();
  const p7DerBuf = Buffer.from(p7DerBytes, "binary");
  zip.file("META-INF/MANIFEST.MF", manifestText);
  zip.file("META-INF/WXDIV.SF", sfText);
  zip.file("META-INF/WXDIV.RSA", p7DerBuf);
  const signedZipBase64 = await zip.generateAsync({
    type: "base64",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
  const subject = cert.subject.attributes.map((a) => `${a.shortName || a.name}=${a.value}`).join(", ");
  return {
    verified: true,
    algorithm: "SHA256withRSA (PKCS#7 / JAR v1 + PKCS#12)",
    signedFilesCount: entries.length,
    signerSubject: subject,
    sha256Fingerprint: fingerprints.sha256,
    sha1Fingerprint: fingerprints.sha1,
    manifestPreview: manifestText.slice(0, 1200),
    signatureFilePreview: sfText.slice(0, 1200),
    pkcs7SizeBytes: p7DerBuf.length,
    signedZipBase64
  };
}

// src/server/expressCloudCompiler.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var import_node_crypto2 = __toESM(require("node:crypto"), 1);
var import_jszip2 = __toESM(require("jszip"), 1);
var BUILDS_ROOT = import_node_path.default.resolve(process.cwd(), ".wxdiv-cloud-builds");
var FALLBACK_PNG_BASE64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
function ensureBuildsRoot() {
  if (!import_node_fs.default.existsSync(BUILDS_ROOT)) {
    import_node_fs.default.mkdirSync(BUILDS_ROOT, { recursive: true });
  }
}
function slugifyTitle(raw) {
  const cleaned = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 28);
  return cleaned || "mi-idea";
}
function escapeHtmlAttr(text) {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function injectPwaIntoHtml(html, title) {
  const safeTitle = escapeHtmlAttr(title);
  const pwaHeadSnippet = `
  <meta name="mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="${safeTitle}" />
  <meta name="theme-color" content="#7C2D48" />
  <link rel="manifest" href="./manifest.webmanifest" />
  <link rel="icon" type="image/png" href="./icon-192.png" />
  <link rel="apple-touch-icon" href="./icon-192.png" />`;
  const swSnippet = `
  <script>
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function() {
        navigator.serviceWorker.register('./sw.js').catch(function() {});
      });
    }
  </script>`;
  let out = html;
  if (/<\/head>/i.test(out)) {
    out = out.replace(/<\/head>/i, `${pwaHeadSnippet}
</head>`);
  } else {
    out = `${pwaHeadSnippet}
${out}`;
  }
  if (/<\/body>/i.test(out)) {
    out = out.replace(/<\/body>/i, `${swSnippet}
</body>`);
  } else {
    out = `${out}
${swSnippet}`;
  }
  return out;
}
function isValidBuildId(buildId) {
  return /^[a-z0-9][a-z0-9-]{2,60}$/.test(buildId);
}
function getExpressBuildDir(buildId) {
  if (!isValidBuildId(buildId)) return null;
  const dir = import_node_path.default.resolve(BUILDS_ROOT, buildId);
  if (!dir.startsWith(BUILDS_ROOT + import_node_path.default.sep)) return null;
  if (!import_node_fs.default.existsSync(dir)) return null;
  try {
    const realRoot = import_node_fs.default.realpathSync(BUILDS_ROOT);
    const realDir = import_node_fs.default.realpathSync(dir);
    if (!realDir.startsWith(realRoot + import_node_path.default.sep)) return null;
    return realDir;
  } catch {
    return null;
  }
}
function readExpressBuildMeta(buildId) {
  const dir = getExpressBuildDir(buildId);
  if (!dir) return null;
  const metaPath = import_node_path.default.join(dir, "meta.json");
  if (!import_node_fs.default.existsSync(metaPath)) return null;
  try {
    return JSON.parse(import_node_fs.default.readFileSync(metaPath, "utf8"));
  } catch {
    return null;
  }
}
async function buildExpressPwaZipBuffer(buildId) {
  const dir = getExpressBuildDir(buildId);
  if (!dir) return null;
  const meta = readExpressBuildMeta(buildId);
  const title = meta?.title || "Mi App WXDIV";
  const zip = new import_jszip2.default();
  const files = [
    "index.html",
    "manifest.webmanifest",
    "sw.js",
    "icon-192.png",
    "icon-512.png",
    "icon-maskable-512.png"
  ];
  for (const name of files) {
    const filePath = import_node_path.default.join(dir, name);
    if (import_node_fs.default.existsSync(filePath)) {
      zip.file(name, import_node_fs.default.readFileSync(filePath));
    }
  }
  if (!import_node_fs.default.existsSync(import_node_path.default.join(dir, "icon-maskable-512.png")) && import_node_fs.default.existsSync(import_node_path.default.join(dir, "icon-512.png"))) {
    zip.file("icon-maskable-512.png", import_node_fs.default.readFileSync(import_node_path.default.join(dir, "icon-512.png")));
  }
  zip.file(
    "LEEME_PUBLICAR_Y_APK.txt",
    `${title} - Paquete Web & App Movil (Sin secretos ni cuentas requeridas)
==========================================================================

OPCION A: PUBLICAR GRATIS ARRASTRANDO ESTA CARPETA (30 SEGUNDOS)
1. Descomprime este archivo ZIP en una carpeta.
2. Abre https://app.netlify.com/drop (o Cloudflare Pages / cualquier hosting web).
3. Arrastra la carpeta descomprimida dentro de la pagina.
4. Obtendras un enlace HTTPS publico al instante para abrirlo e instalarlo en Android/iPhone.

OPCION B: CREAR UN APK / AAB PARA ANDROID SIN SECRETOS NI GITHUB
1. Publica tu carpeta siguiendo la Opcion A para obtener tu enlace HTTPS.
2. Entra en https://www.pwabuilder.com e introduce ese enlace HTTPS.
3. Haz clic en "Package for Stores" > Android para descargar tu paquete APK/AAB listo para Android.
`
  );
  return zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 }
  });
}
function decodeBase64PngSafe(raw, fallbackB64) {
  if (!raw || typeof raw !== "string") {
    return Buffer.from(fallbackB64, "base64");
  }
  const cleaned = raw.replace(/^data:image\/[a-z0-9+.-]+;base64,/i, "").trim();
  if (!cleaned || cleaned.length > 4e6) {
    return Buffer.from(fallbackB64, "base64");
  }
  return Buffer.from(cleaned, "base64");
}
async function compileExpressCloudApp(input) {
  if (!input?.htmlContent || typeof input.htmlContent !== "string") {
    throw new Error("Falta el contenido del proyecto para compilar.");
  }
  if (Buffer.byteLength(input.htmlContent, "utf8") > 24 * 1024 * 1024) {
    throw new Error("El contenido HTML excede el tama\xF1o m\xE1ximo permitido (24 MB).");
  }
  ensureBuildsRoot();
  const cleanTitle = (input.title || "Mi Idea WXDIV").trim().slice(0, 60) || "Mi Idea WXDIV";
  const shortCode = import_node_crypto2.default.randomBytes(3).toString("hex");
  const buildId = `${slugifyTitle(cleanTitle)}-${shortCode}`;
  const buildDir = import_node_path.default.join(BUILDS_ROOT, buildId);
  import_node_fs.default.mkdirSync(buildDir, { recursive: true });
  const orientation = input.orientation === "landscape" || input.orientation === "portrait" ? input.orientation : "sensor";
  const projectType = input.projectType === "web" ? "web" : "game";
  const hostedHtml = injectPwaIntoHtml(input.htmlContent, cleanTitle);
  const offlineHtml = input.htmlContent;
  const manifestOrientation = orientation === "landscape" ? "landscape" : orientation === "portrait" ? "portrait" : "any";
  const shortName = cleanTitle.slice(0, 12).trim() || "MiApp";
  const manifest = {
    id: "./",
    name: cleanTitle,
    short_name: shortName,
    description: `${cleanTitle} \u2014 Creado en WXDIV Studio`,
    start_url: "./",
    scope: "./",
    display: "standalone",
    orientation: manifestOrientation,
    background_color: "#0b1222",
    theme_color: "#7C2D48",
    icons: [
      {
        src: "./icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any"
      },
      {
        src: "./icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any"
      },
      {
        src: "./icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable"
      }
    ]
  };
  const swJs = `const CACHE_NAME = "wxdiv-cloud-${buildId}-v1";
const ASSETS = [
  "./",
  "./manifest.webmanifest",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-512.png"
];

self.addEventListener("install", function(event) {
  event.waitUntil(
    caches.open(CACHE_NAME).then(function(cache) {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener("activate", function(event) {
  event.waitUntil(
    caches.keys().then(function(keys) {
      return Promise.all(
        keys.filter(function(k) { return k !== CACHE_NAME; }).map(function(k) { return caches.delete(k); })
      );
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function(event) {
  if (event.request.method !== "GET") return;
  try {
    var reqUrl = new URL(event.request.url);
    if (reqUrl.origin !== self.location.origin) return;
  } catch (e) {
    return;
  }
  event.respondWith(
    caches.match(event.request).then(function(cached) {
      if (cached) return cached;
      return fetch(event.request).then(function(networkRes) {
        return networkRes;
      }).catch(function() {
        if (event.request.mode === "navigate") {
          return caches.match("./");
        }
        return cached;
      });
    })
  );
});
`;
  const icon192Buf = decodeBase64PngSafe(input.icon192Base64, FALLBACK_PNG_BASE64);
  const icon512Buf = decodeBase64PngSafe(
    input.icon512Base64 || input.icon192Base64,
    FALLBACK_PNG_BASE64
  );
  const iconMask512Buf = decodeBase64PngSafe(
    input.iconMaskable512Base64 || input.icon512Base64 || input.icon192Base64,
    FALLBACK_PNG_BASE64
  );
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "index.html"), hostedHtml, "utf8");
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "offline.html"), offlineHtml, "utf8");
  import_node_fs.default.writeFileSync(
    import_node_path.default.join(buildDir, "manifest.webmanifest"),
    JSON.stringify(manifest, null, 2),
    "utf8"
  );
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "sw.js"), swJs, "utf8");
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "icon-192.png"), icon192Buf);
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "icon-512.png"), icon512Buf);
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "icon-maskable-512.png"), iconMask512Buf);
  const sha256 = import_node_crypto2.default.createHash("sha256").update(hostedHtml, "utf8").digest("hex");
  const sizeBytes = Buffer.byteLength(hostedHtml, "utf8");
  const createdAt = (/* @__PURE__ */ new Date()).toISOString();
  const meta = {
    buildId,
    title: cleanTitle,
    projectType,
    orientation,
    createdAt,
    sizeBytes,
    sha256
  };
  import_node_fs.default.writeFileSync(import_node_path.default.join(buildDir, "meta.json"), JSON.stringify(meta, null, 2), "utf8");
  return {
    buildId,
    title: cleanTitle,
    relativeUrl: `/p/${buildId}/`,
    downloadHtmlUrl: `/p/${buildId}/download-html`,
    pwaBundleUrl: `/p/${buildId}/pwa-bundle.zip`,
    apkDownloadUrl: null,
    apkAvailable: false,
    sizeKb: Math.max(1, Math.round(sizeBytes / 1024)),
    sha256Short: sha256.slice(0, 12),
    createdAt
  };
}

// src/server/hermesDiskAgent.ts
var import_node_fs2 = __toESM(require("node:fs"), 1);
var import_promises2 = __toESM(require("node:fs/promises"), 1);
var import_node_path2 = __toESM(require("node:path"), 1);
var import_jszip3 = __toESM(require("jszip"), 1);
var import_genai = require("@google/genai");

// src/server/mediaSynthesisEngine.ts
var import_node_zlib = __toESM(require("node:zlib"), 1);
function slugifyName(input, fallback) {
  const cleaned = (input || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40);
  return cleaned || fallback;
}
function hashSeed2(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
function makeRng(seed) {
  let s = seed || 123456789;
  return () => {
    s = s + 1831565813 | 0;
    let t = Math.imul(s ^ s >>> 15, 1 | s);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function clampByte(n) {
  return Math.max(0, Math.min(255, Math.round(n)));
}
function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  if (clean.length < 6) return [128, 128, 128];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0
  ];
}
function lerpRgb(a, b, t) {
  const k = Math.max(0, Math.min(1, t));
  return [
    clampByte(a[0] + (b[0] - a[0]) * k),
    clampByte(a[1] + (b[1] - a[1]) * k),
    clampByte(a[2] + (b[2] - a[2]) * k)
  ];
}
function hash2d(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = n ^ n >>> 13 | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
function valueNoise2d(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const v00 = hash2d(ix, iy, seed);
  const v10 = hash2d(ix + 1, iy, seed);
  const v01 = hash2d(ix, iy + 1, seed);
  const v11 = hash2d(ix + 1, iy + 1, seed);
  const nx0 = v00 + (v10 - v00) * ux;
  const nx1 = v01 + (v11 - v01) * ux;
  return nx0 + (nx1 - nx0) * uy;
}
function fbm2d(x, y, seed, octaves = 4) {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise2d(x * freq, y * freq, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return sum / (norm || 1);
}
var CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(buf) {
  let c = 4294967295;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 255] ^ c >>> 8;
  }
  return (c ^ 4294967295) >>> 0;
}
function makePngChunk(type, data) {
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}
function encodeRgbaToPngBuffer(width, height, rgba) {
  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const src = (y * width + x) * 4;
      const dst = rowStart + 1 + x * 4;
      raw[dst] = rgba[src];
      raw[dst + 1] = rgba[src + 1];
      raw[dst + 2] = rgba[src + 2];
      raw[dst + 3] = rgba[src + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const compressed = import_node_zlib.default.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", compressed),
    makePngChunk("IEND", Buffer.alloc(0))
  ]);
}
function normalizeHexStop(hex) {
  if (typeof hex !== "string") return null;
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(cleaned)) return cleaned.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(cleaned)) {
    const [, r, g, b] = cleaned;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return null;
}
function buildFivePaletteStops(aiPalette, fallback) {
  const valid = (aiPalette || []).map(normalizeHexStop).filter((x) => Boolean(x));
  if (valid.length >= 5) return [valid[0], valid[1], valid[2], valid[3], valid[4]];
  if (valid.length === 4) return [valid[0], valid[1], valid[2], valid[3], fallback[4]];
  if (valid.length === 3) return [valid[0], valid[1], valid[2], fallback[3], fallback[4]];
  return fallback;
}
function analyzeMapPrompt(prompt, explicitStyle, aiPlan) {
  const p = prompt.toLowerCase();
  const isCyber = /cyber|neon|synth|matrix|hack|crypto|trading|laser|robot|futur|circuito|pcb|tech/.test(p);
  const isFire = /lava|fuego|fire|volcan|infierno|dragon|magma|boss|plasma/.test(p);
  const isForest = /bosque|forest|selva|verde|tree|arbol|campo|hierba|musgo|hoja|foliage|isla|island|terrain|mapa|terreno/.test(p);
  const isOcean = /mar|agua|ocean|water|playa|ice|hielo|nieve|snow/.test(p);
  const isGold = /oro|moneda|coin|tesoro|gem|gema|bitcoin|btc|cristal|crystal|diamante/.test(p);
  const isSpace = /nave|ship|espacio|space|galaxia|estrella|planeta|cosmos|cohete|nebul/.test(p);
  const isCastle = /castillo|dungeon|mazmorra|piedra|muro|wall|brick|ladrillo|torre|metal|piso|suelo/.test(p);
  const isWood = /madera|wood|tabla|plank|barco|roble|puerta/.test(p);
  const isHero = /guerrero|hero|personaje|knight|ninja|alien|enemigo|monster|sprite/.test(p);
  let paletteHex = [
    "#0f172a",
    "#1e3a8a",
    "#38bdf8",
    "#f59e0b",
    "#f8fafc"
  ];
  if (isCyber) {
    paletteHex = ["#090514", "#3b0764", "#db2777", "#22d3ee", "#f8fafc"];
  } else if (isFire) {
    paletteHex = ["#1c0707", "#7f1d1d", "#ea580c", "#facc15", "#fffbeb"];
  } else if (isForest) {
    paletteHex = ["#0b2517", "#14532d", "#22c55e", "#84cc16", "#fde047"];
  } else if (isOcean) {
    paletteHex = ["#082f49", "#0369a1", "#06b6d4", "#67e8f9", "#f0f9ff"];
  } else if (isGold) {
    paletteHex = ["#2e1a05", "#92400e", "#d97706", "#facc15", "#fef9c3"];
  } else if (isWood) {
    paletteHex = ["#241409", "#5c3317", "#8b5a2b", "#c68b59", "#f3d5b5"];
  } else if (isCastle) {
    paletteHex = ["#18181b", "#3f3f46", "#71717a", "#a1a1aa", "#e4e4e7"];
  }
  paletteHex = buildFivePaletteStops(aiPlan?.palette, paletteHex);
  let subject = "planet_nebula";
  let defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
  let motif = aiPlan?.motif && aiPlan.motif !== "auto" ? aiPlan.motif : "auto";
  if (isSpace) {
    subject = /nebul|planeta|cosmos|galaxia|textur/.test(p) ? "planet_nebula" : "spaceship";
    defaultStyle = explicitStyle || aiPlan?.style || (subject === "spaceship" ? "sprite" : "tilemap");
    if (motif === "auto") motif = subject === "spaceship" ? "retro_ship" : "plasma_nebula";
  } else if (isHero) {
    subject = "character";
    defaultStyle = explicitStyle || aiPlan?.style || "sprite";
  } else if (isGold) {
    subject = /cristal|crystal|gema|mineral|textur/.test(p) ? "cyber_grid" : "coin";
    defaultStyle = explicitStyle || aiPlan?.style || (subject === "coin" ? "sprite" : "tilemap");
    if (motif === "auto") motif = "crystal_ore";
  } else if (isWood) {
    subject = "castle";
    defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
    if (motif === "auto") motif = "wood_plank";
  } else if (isCastle) {
    subject = isForest ? "forest_map" : "castle";
    defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
    if (motif === "auto") motif = "stone_brick";
  } else if (isCyber) {
    subject = "cyber_grid";
    defaultStyle = explicitStyle || aiPlan?.style || (/textur|panel|suelo|piso|circuito/.test(p) ? "tilemap" : "backdrop");
    if (motif === "auto") motif = "cyber_circuit";
  } else if (isFire) {
    subject = "lava_dungeon";
    defaultStyle = explicitStyle || aiPlan?.style || "tilemap";
    if (motif === "auto") motif = "plasma_nebula";
  } else if (isForest) {
    subject = "forest_map";
    defaultStyle = explicitStyle || aiPlan?.style || (/hoja|musgo|cesped|hierba|textur/.test(p) ? "tilemap" : "heightmap");
    if (motif === "auto") motif = /hoja|musgo|cesped|hierba/.test(p) ? "organic_foliage" : "terrain_island";
  } else if (isOcean) {
    subject = "ocean_island";
    defaultStyle = explicitStyle || aiPlan?.style || "heightmap";
    if (motif === "auto") motif = "terrain_island";
  }
  if (/sprite|personaje|icono|item/.test(p) && !explicitStyle) {
    defaultStyle = "sprite";
  } else if (/height|elevacion|relieve|terreno|topograf/.test(p) && !explicitStyle) {
    defaultStyle = "heightmap";
  } else if (/textur|tile|piso|suelo|pared|muro|seamless/.test(p) && !explicitStyle) {
    defaultStyle = "tilemap";
  }
  return { paletteHex, subject, defaultStyle, motif };
}
function build256Palette(stops, seed) {
  const c0 = hexToRgb(stops[0]);
  const c1 = hexToRgb(stops[1]);
  const c2 = hexToRgb(stops[2]);
  const c3 = hexToRgb(stops[3]);
  const c4 = hexToRgb(stops[4]);
  const hexList = ["#00000000"];
  const rgbList = [[0, 0, 0]];
  for (let i = 1; i < 192; i++) {
    const t = (i - 1) / 190;
    let rgb;
    if (t < 0.25) rgb = lerpRgb(c0, c1, t / 0.25);
    else if (t < 0.5) rgb = lerpRgb(c1, c2, (t - 0.25) / 0.25);
    else if (t < 0.78) rgb = lerpRgb(c2, c3, (t - 0.5) / 0.28);
    else rgb = lerpRgb(c3, c4, (t - 0.78) / 0.22);
    rgbList.push(rgb);
    hexList.push(
      `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`
    );
  }
  const levels = [24, 96, 176, 248];
  const jitter = seed % 7 - 3;
  for (let r = 0; r < 4; r++) {
    for (let g = 0; g < 4; g++) {
      for (let b = 0; b < 4; b++) {
        const rgb = [
          clampByte(levels[r] + jitter),
          clampByte(levels[g]),
          clampByte(levels[b] - jitter)
        ];
        rgbList.push(rgb);
        hexList.push(
          `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`
        );
      }
    }
  }
  return { hexList: hexList.slice(0, 256), rgbList: rgbList.slice(0, 256) };
}
function findNearestPaletteIndex(r, g, b, rgbList) {
  let bestIdx = 1;
  let bestDist = Infinity;
  for (let i = 1; i < rgbList.length; i++) {
    const pr = rgbList[i][0];
    const pg = rgbList[i][1];
    const pb = rgbList[i][2];
    const dr = r - pr;
    const dg = g - pg;
    const db = b - pb;
    const dist = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (dist < bestDist) {
      bestDist = dist;
      bestIdx = i;
      if (dist < 4) break;
    }
  }
  return bestIdx;
}
function quantizeRgbaFloydSteinberg(width, height, rgba, rgbList) {
  const work = new Float32Array(rgba.length);
  for (let i = 0; i < rgba.length; i++) work[i] = rgba[i];
  const indices = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const pIdx = y * width + x;
      const base = pIdx * 4;
      const alpha = rgba[base + 3];
      if (alpha < 36) {
        indices[pIdx] = 0;
        continue;
      }
      const oldR = clampByte(work[base]);
      const oldG = clampByte(work[base + 1]);
      const oldB = clampByte(work[base + 2]);
      const palIdx = findNearestPaletteIndex(oldR, oldG, oldB, rgbList);
      indices[pIdx] = palIdx;
      const [newR, newG, newB] = rgbList[palIdx];
      const errR = (oldR - newR) * 0.65;
      const errG = (oldG - newG) * 0.65;
      const errB = (oldB - newB) * 0.65;
      const distribute = (nx, ny, weight) => {
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) return;
        const nBase = (ny * width + nx) * 4;
        if (rgba[nBase + 3] < 36) return;
        work[nBase] += errR * weight;
        work[nBase + 1] += errG * weight;
        work[nBase + 2] += errB * weight;
      };
      distribute(x + 1, y, 7 / 16);
      distribute(x - 1, y + 1, 3 / 16);
      distribute(x, y + 1, 5 / 16);
      distribute(x + 1, y + 1, 1 / 16);
    }
  }
  return indices;
}
function encodeDivMapBinaryFromIndices(width, height, code, name, rgbList, indices) {
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const cpoints = [
    { x: cx, y: cy },
    { x: cx, y: 0 }
  ];
  const totalSize = 7 + 2 + 2 + 2 + 32 + 768 + 2 + cpoints.length * 4 + width * height;
  const buf = Buffer.alloc(totalSize);
  buf.set([109, 97, 112, 26, 13, 10, 0], 0);
  let offset = 7;
  buf.writeUInt16LE(width, offset);
  offset += 2;
  buf.writeUInt16LE(height, offset);
  offset += 2;
  buf.writeUInt16LE(Math.max(1, code & 65535), offset);
  offset += 2;
  const desc = Buffer.from((name || "mapa_hermes").slice(0, 31), "utf8");
  desc.copy(buf, offset);
  offset += 32;
  for (let i = 0; i < 256; i++) {
    const rgb = rgbList[i] || [0, 0, 0];
    buf[offset++] = Math.min(63, Math.floor(rgb[0] / 4));
    buf[offset++] = Math.min(63, Math.floor(rgb[1] / 4));
    buf[offset++] = Math.min(63, Math.floor(rgb[2] / 4));
  }
  buf.writeUInt16LE(cpoints.length, offset);
  offset += 2;
  for (const cp of cpoints) {
    buf.writeUInt16LE(cp.x, offset);
    offset += 2;
    buf.writeUInt16LE(cp.y, offset);
    offset += 2;
  }
  Buffer.from(indices).copy(buf, offset);
  return buf;
}
function synthesizeDivMapFromPrompt(options) {
  const prompt = (options.prompt || "mapa aventura pixel art").trim();
  const width = Math.max(32, Math.min(320, Math.round(options.width || 256)));
  const height = Math.max(32, Math.min(240, Math.round(options.height || 256)));
  const seed = hashSeed2(prompt);
  const theme = analyzeMapPrompt(prompt, options.style, options.aiPlan);
  const style = options.style || theme.defaultStyle;
  const name = (options.name || slugifyName(prompt, "mapa_hermes")).slice(0, 31);
  const slug = slugifyName(name, "mapa_hermes");
  const { hexList, rgbList } = build256Palette(theme.paletteHex, seed);
  const rgba = new Uint8Array(width * height * 4);
  const stopsRgb = theme.paletteHex.map(hexToRgb);
  const sampleGradient = (t) => {
    const k = Math.max(0, Math.min(1, t));
    if (k < 0.25) return lerpRgb(stopsRgb[0], stopsRgb[1], k / 0.25);
    if (k < 0.52) return lerpRgb(stopsRgb[1], stopsRgb[2], (k - 0.25) / 0.27);
    if (k < 0.8) return lerpRgb(stopsRgb[2], stopsRgb[3], (k - 0.52) / 0.28);
    return lerpRgb(stopsRgb[3], stopsRgb[4], (k - 0.8) / 0.2);
  };
  for (let y = 0; y < height; y++) {
    const ny = y / height;
    const cy = (y - height / 2) / (height / 2);
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      const cx = (x - width / 2) / (width / 2);
      const dst = (y * width + x) * 4;
      let rgb = [0, 0, 0];
      let alpha = 255;
      if (style === "sprite") {
        const symX = Math.abs(cx);
        const rad = Math.hypot(cx, cy);
        const n = fbm2d(symX * 5 + 3, cy * 5 + 3, seed, 3);
        if (theme.subject === "spaceship" || theme.motif === "retro_ship") {
          const wingDist = Math.abs(cy - 0.22) + symX * 0.72;
          const hull = symX < 0.28 - cy * 0.14 && cy > -0.78 && cy < 0.58;
          const wings = wingDist < 0.62 && cy > -0.15 && cy < 0.6;
          const thruster = symX < 0.18 && cy >= 0.55 && cy < 0.85;
          const cockpit = symX < 0.12 && cy > -0.45 && cy < -0.05;
          if (!hull && !wings && !thruster) {
            alpha = 0;
          } else if (thruster) {
            rgb = lerpRgb([249, 115, 22], [254, 240, 138], 1 - (cy - 0.55) / 0.3);
          } else if (cockpit) {
            rgb = [103, 232, 249];
          } else {
            const shade = clampByte((1 - symX * 0.85) * 0.75 + n * 0.25);
            rgb = sampleGradient(0.3 + shade * 0.65);
          }
        } else if (theme.subject === "coin") {
          if (rad > 0.78) {
            alpha = 0;
          } else if (rad > 0.68) {
            rgb = stopsRgb[1];
          } else {
            const rim = rad > 0.55 && rad < 0.63;
            const shine = clampByte(1 - Math.hypot(cx + 0.24, cy + 0.24));
            rgb = rim ? stopsRgb[2] : sampleGradient(0.45 + shine * 0.5 + n * 0.1);
          }
        } else {
          const head = Math.hypot(symX, cy + 0.36) < 0.34;
          const torso = symX < 0.38 && cy >= -0.12 && cy < 0.52;
          const legs = symX > 0.08 && symX < 0.34 && cy >= 0.48 && cy < 0.82;
          const eyes = symX > 0.09 && symX < 0.2 && cy > -0.42 && cy < -0.28;
          if (!head && !torso && !legs) {
            alpha = 0;
          } else if (eyes) {
            rgb = stopsRgb[4];
          } else {
            const lit = Math.max(0, 0.55 - cy * 0.25 - symX * 0.3 + n * 0.25);
            rgb = sampleGradient(lit);
          }
        }
      } else if (style === "backdrop" || theme.subject === "cyber_grid" && theme.motif !== "cyber_circuit") {
        const horizon = 0.46;
        if (ny < horizon) {
          const skyT = ny / horizon;
          rgb = lerpRgb(stopsRgb[0], stopsRgb[1], skyT);
          const sunDist = Math.hypot(cx, (ny - 0.31) * 2.1);
          if (sunDist < 0.36) {
            const scan = Math.sin(ny * 120) > -0.35 || ny < 0.26;
            if (scan) rgb = lerpRgb(stopsRgb[3], stopsRgb[2], (ny - 0.14) * 3.5);
          } else if (hash2d(x, y, seed) > 0.992) {
            rgb = stopsRgb[4];
          }
        } else {
          const persp = Math.max(0.05, ny - horizon);
          const gx = Math.abs(cx / (persp * 2.2) * 8 % 1);
          const gy = Math.abs(1 / persp * 1.4 % 1);
          const gridLine = gx < 0.07 || gx > 0.93 || gy < 0.09;
          const floorBase = lerpRgb(stopsRgb[0], stopsRgb[1], persp * 1.4);
          rgb = gridLine ? stopsRgb[3] : floorBase;
        }
      } else if (style === "heightmap" || theme.motif === "terrain_island") {
        const radialFalloff = Math.max(0, 1 - Math.hypot(cx, cy) * 0.85);
        const h1 = fbm2d(nx * 5.2, ny * 5.2, seed, 5);
        const h2 = fbm2d(nx * 5.2 + 0.02, ny * 5.2 + 0.02, seed, 5);
        const elev = h1 * 0.72 + radialFalloff * 0.42;
        const slope = (h1 - h2) * 3.5;
        if (elev < 0.42) {
          rgb = lerpRgb(hexToRgb("#082f49"), hexToRgb("#0ea5e9"), elev / 0.42);
        } else if (elev < 0.49) {
          rgb = lerpRgb(hexToRgb("#d97706"), hexToRgb("#fde68a"), (elev - 0.42) / 0.07);
        } else {
          const base = sampleGradient(Math.min(1, (elev - 0.45) * 1.45));
          rgb = [
            clampByte(base[0] + slope * 85),
            clampByte(base[1] + slope * 85),
            clampByte(base[2] + slope * 85)
          ];
        }
      } else {
        const sx = Math.sin(nx * Math.PI * 2);
        const cxp = Math.cos(nx * Math.PI * 2);
        const sy = Math.sin(ny * Math.PI * 2);
        const cyp = Math.cos(ny * Math.PI * 2);
        const n = fbm2d((sx + 1.5) * 2.4 + cyp * 0.8, (sy + 1.5) * 2.4 + cxp * 0.8, seed, 4);
        const ridge = 1 - Math.abs(fbm2d(nx * 8, ny * 8, seed + 51, 3) * 2 - 1);
        let intensity = n * 0.65 + ridge * 0.35;
        if (theme.motif === "stone_brick" || theme.subject === "castle") {
          const brickH = Math.max(12, Math.floor(height / 8));
          const brickW = Math.max(24, Math.floor(width / 4));
          const row = Math.floor(y / brickH);
          const colOffset = row % 2 * Math.floor(brickW / 2);
          const ly = y % brickH;
          const lx = (x + colOffset) % brickW;
          const mortar = ly <= 1 || lx <= 1;
          const bevel = ly === 2 || lx === 2 ? 0.16 : ly === brickH - 1 || lx === brickW - 1 ? -0.14 : 0;
          intensity = mortar ? 0.08 + n * 0.08 : Math.min(0.98, Math.max(0.18, 0.36 + n * 0.48 + bevel));
        } else if (theme.motif === "cyber_circuit") {
          const cell = 16;
          const gx = Math.floor(x / cell);
          const gy = Math.floor(y / cell);
          const lx = x % cell;
          const ly = y % cell;
          const cellHash = hash2d(gx % 8, gy % 8, seed);
          const traceH = cellHash > 0.45 && (ly === 4 || ly === 12);
          const traceV = cellHash <= 0.65 && (lx === 4 || lx === 12);
          const pad = Math.hypot(lx - 8, ly - 8) < 2.6 && cellHash > 0.72;
          intensity = pad ? 0.96 : traceH || traceV ? 0.78 : 0.1 + n * 0.18;
        } else if (theme.motif === "wood_plank") {
          const plankH = Math.max(14, Math.floor(height / 6));
          const seam = y % plankH <= 1 || (x + Math.floor(y / plankH) * 43) % Math.max(48, Math.floor(width / 2)) <= 1;
          const grain = fbm2d(nx * 2.2, ny * 18 + n * 1.4, seed + 17, 4);
          intensity = seam ? 0.07 : 0.28 + grain * 0.62;
        } else if (theme.motif === "crystal_ore") {
          const warp = fbm2d(nx * 4.5, ny * 4.5, seed + 19, 3);
          const facet = Math.abs(Math.sin((nx * 6 + warp * 2) * Math.PI) * Math.cos((ny * 6 - warp * 2) * Math.PI));
          intensity = Math.min(1, 0.22 + facet * 0.78);
        } else if (theme.motif === "organic_foliage") {
          const canopy = fbm2d(nx * 10, ny * 10, seed + 77, 4);
          const speckle = hash2d(Math.floor(x / 3), Math.floor(y / 3), seed + 91) > 0.82 ? 0.22 : 0;
          intensity = Math.min(1, 0.2 + canopy * 0.65 + speckle);
        } else if (theme.motif === "plasma_nebula") {
          const w1 = fbm2d(nx * 4 + n * 1.6, ny * 4 - n * 1.6, seed + 33, 4);
          const star = hash2d(x, y, seed + 12) > 0.995 ? 0.35 : 0;
          intensity = Math.min(1, 0.18 + w1 * 0.68 + star);
        }
        rgb = sampleGradient(intensity);
      }
      rgba[dst] = rgb[0];
      rgba[dst + 1] = rgb[1];
      rgba[dst + 2] = rgb[2];
      rgba[dst + 3] = alpha;
    }
  }
  const indices = quantizeRgbaFloydSteinberg(width, height, rgba, rgbList);
  const mapBuffer = encodeDivMapBinaryFromIndices(
    width,
    height,
    options.code || 1,
    name,
    rgbList,
    indices
  );
  const pngBuffer = encodeRgbaToPngBuffer(width, height, rgba);
  return {
    name,
    slug,
    width,
    height,
    style,
    palette: hexList,
    mapBuffer,
    pngBuffer,
    summary: `Imagen .MAP (${width}x${height}, modo ${style}, paleta 256 colores con dithering Floyd-Steinberg) generada desde "${prompt}".`
  };
}
var SCALES = {
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  pentatonic: [0, 3, 5, 7, 10, 12, 15],
  major: [0, 2, 4, 5, 7, 9, 11]
};
function midiToFreq(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}
function oscSample(type, phase) {
  const p = phase - Math.floor(phase);
  if (type === "sine") return Math.sin(p * Math.PI * 2);
  if (type === "square") return p < 0.5 ? 0.85 : -0.85;
  if (type === "saw") return 2 * p - 1;
  return 4 * Math.abs(p - 0.5) - 1;
}
function synthesizeMusicWavFromPrompt(options) {
  const prompt = (options.prompt || "musica retro arcade").trim();
  const p = prompt.toLowerCase();
  const seed = hashSeed2(prompt);
  const rng = makeRng(seed);
  let genre = "Synthwave Retro";
  let scaleName = "minor";
  let defaultBpm = 118;
  let leadWave = "saw";
  let rootMidi = 57;
  if (/8bit|chiptune|arcade|retro|div|pixel/.test(p)) {
    genre = "Chiptune 8-Bit";
    scaleName = "major";
    defaultBpm = 136;
    leadWave = "square";
    rootMidi = 60;
  } else if (/boss|batalla|accion|metal|rock|combat|epico|epic/.test(p)) {
    genre = "Boss Action";
    scaleName = "phrygian";
    defaultBpm = 142;
    leadWave = "saw";
    rootMidi = 52;
  } else if (/ambient|chill|lo-fi|lofi|relax|espacio|espacial|bosque|calma/.test(p)) {
    genre = "Ambient Espacial";
    scaleName = "dorian";
    defaultBpm = 88;
    leadWave = "sine";
    rootMidi = 55;
  } else if (/orquest|cinetic|aventura|fantasia/.test(p)) {
    genre = "Aventura Mel\xF3dica";
    scaleName = "pentatonic";
    defaultBpm = 108;
    leadWave = "tri";
    rootMidi = 57;
  }
  const plan = options.aiPlan;
  if (plan?.scaleName && SCALES[plan.scaleName]) scaleName = plan.scaleName;
  if (plan?.genre && plan.genre.trim()) genre = plan.genre.trim().slice(0, 36);
  if (plan?.leadWave && ["sine", "square", "saw", "tri"].includes(plan.leadWave)) {
    leadWave = plan.leadWave;
  }
  if (typeof plan?.rootMidi === "number" && Number.isFinite(plan.rootMidi)) {
    rootMidi = Math.max(40, Math.min(72, Math.round(plan.rootMidi)));
  }
  const bpm = Math.max(70, Math.min(175, Math.round(options.bpm || plan?.bpm || defaultBpm)));
  const durationSec = Math.max(6, Math.min(28, Math.round(options.durationSec || 12)));
  const sampleRate = 22050;
  const totalSamples = durationSec * sampleRate;
  const scale = SCALES[scaleName] || SCALES.minor;
  const stepSec = 60 / bpm / 2;
  const totalSteps = Math.ceil(durationSec / stepSec);
  const chordRoots = Array.isArray(plan?.chordRoots) && plan.chordRoots.length >= 2 ? plan.chordRoots.slice(0, 8).map((n) => Math.abs(Math.round(Number(n) || 0)) % scale.length) : [0, 3, 4, 2];
  const aiMelody = Array.isArray(plan?.melodyPattern) && plan.melodyPattern.length >= 4 ? plan.melodyPattern.slice(0, 32).map((n) => Math.round(Number(n))) : null;
  const leadNotes = [];
  const bassNotes = [];
  for (let s = 0; s < totalSteps; s++) {
    const bar = Math.floor(s / 8) % chordRoots.length;
    const degreeBase = chordRoots[bar];
    bassNotes.push(rootMidi - 12 + scale[degreeBase % scale.length]);
    if (aiMelody) {
      const mVal = aiMelody[s % aiMelody.length];
      if (!Number.isFinite(mVal) || mVal < 0) {
        leadNotes.push(-1);
      } else {
        const oct = Math.floor(mVal / scale.length) * 12;
        const deg = (degreeBase + mVal % scale.length) % scale.length;
        leadNotes.push(rootMidi + 12 + scale[deg] + Math.min(12, oct));
      }
    } else {
      const rest = rng() < 0.16;
      if (rest) {
        leadNotes.push(-1);
      } else {
        const deg = (degreeBase + Math.floor(rng() * 5)) % scale.length;
        const octaveBoost = rng() > 0.72 ? 12 : 0;
        leadNotes.push(rootMidi + 12 + scale[deg] + octaveBoost);
      }
    }
  }
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const stepSamples = Math.floor(stepSec * sampleRate);
  let leadPhase = 0;
  let arpPhase = 0;
  let bassPhase = 0;
  for (let s = 0; s < totalSteps; s++) {
    const startIdx = s * stepSamples;
    const endIdx = Math.min(totalSamples, startIdx + stepSamples);
    const bar = Math.floor(s / 8) % chordRoots.length;
    const degBase = chordRoots[bar];
    const arpDegree = (degBase + s % 3 * 2) % scale.length;
    const arpFreq = midiToFreq(rootMidi + scale[arpDegree]);
    const bassFreq = midiToFreq(bassNotes[s]);
    const leadMidi = leadNotes[s];
    const leadFreq = leadMidi > 0 ? midiToFreq(leadMidi) : 0;
    const isKick = s % 4 === 0;
    const isSnare = s % 4 === 2;
    const isHat = s % 2 === 1;
    for (let i = startIdx; i < endIdx; i++) {
      const localT = (i - startIdx) / stepSamples;
      const env = Math.min(1, localT * 14) * Math.exp(-localT * 3.1);
      const bassEnv = Math.min(1, localT * 18) * Math.exp(-localT * 2.2);
      let lVal = 0;
      let rVal = 0;
      bassPhase += bassFreq / sampleRate;
      const bassSample = oscSample("tri", bassPhase) * 0.28 * bassEnv;
      lVal += bassSample;
      rVal += bassSample;
      arpPhase += arpFreq / sampleRate;
      const arpEnv = Math.exp(-localT * 4.5);
      const arpSample = oscSample("sine", arpPhase) * 0.16 * arpEnv;
      lVal += arpSample * (s % 2 === 0 ? 1.15 : 0.7);
      rVal += arpSample * (s % 2 === 0 ? 0.7 : 1.15);
      if (leadFreq > 0) {
        leadPhase += leadFreq / sampleRate;
        const leadSample = oscSample(leadWave, leadPhase) * 0.24 * env;
        lVal += leadSample * 0.9;
        rVal += leadSample * 1.05;
      }
      if (isKick && localT < 0.45) {
        const kickFreq = 120 * Math.exp(-localT * 18) + 42;
        const kickSample = Math.sin(localT * stepSec * Math.PI * 2 * kickFreq) * Math.exp(-localT * 9) * 0.42;
        lVal += kickSample;
        rVal += kickSample;
      }
      if (isSnare && localT < 0.32) {
        const noise = (rng() * 2 - 1) * Math.exp(-localT * 14) * 0.22;
        lVal += noise;
        rVal += noise;
      }
      if (isHat && localT < 0.15) {
        const hat = (rng() * 2 - 1) * Math.exp(-localT * 26) * 0.08;
        lVal += hat * 1.1;
        rVal += hat * 0.9;
      }
      left[i] = lVal;
      right[i] = rVal;
    }
  }
  const delaySamples = Math.floor(0.18 * sampleRate);
  for (let i = delaySamples; i < totalSamples; i++) {
    left[i] += right[i - delaySamples] * 0.22;
    right[i] += left[i - delaySamples] * 0.22;
  }
  const fadeSamples = Math.floor(sampleRate * 0.6);
  for (let i = 0; i < fadeSamples && i < totalSamples; i++) {
    const idx = totalSamples - 1 - i;
    const gain = i / fadeSamples;
    left[idx] *= gain;
    right[idx] *= gain;
  }
  const dataSize = totalSamples * 4;
  const wavBuffer = Buffer.alloc(44 + dataSize);
  wavBuffer.write("RIFF", 0);
  wavBuffer.writeUInt32LE(36 + dataSize, 4);
  wavBuffer.write("WAVE", 8);
  wavBuffer.write("fmt ", 12);
  wavBuffer.writeUInt32LE(16, 16);
  wavBuffer.writeUInt16LE(1, 20);
  wavBuffer.writeUInt16LE(2, 22);
  wavBuffer.writeUInt32LE(sampleRate, 24);
  wavBuffer.writeUInt32LE(sampleRate * 4, 28);
  wavBuffer.writeUInt16LE(4, 32);
  wavBuffer.writeUInt16LE(16, 34);
  wavBuffer.write("data", 36);
  wavBuffer.writeUInt32LE(dataSize, 40);
  let pos = 44;
  for (let i = 0; i < totalSamples; i++) {
    const l = Math.max(-1, Math.min(1, Math.tanh(left[i])));
    const r = Math.max(-1, Math.min(1, Math.tanh(right[i])));
    wavBuffer.writeInt16LE(Math.round(l * 32767), pos);
    wavBuffer.writeInt16LE(Math.round(r * 32767), pos + 2);
    pos += 4;
  }
  const name = options.name || slugifyName(prompt, "musica_hermes");
  const slug = slugifyName(name, "musica_hermes");
  return {
    name,
    slug,
    durationSec,
    bpm,
    scaleName,
    genre,
    wavBuffer,
    summary: `Pista .WAV (${genre}, ${bpm} BPM, escala ${scaleName}, ${durationSec}s est\xE9reo) sintetizada desde "${prompt}".`
  };
}
function synthesizeVideoSpecFromPrompt(options) {
  const prompt = (options.prompt || "intro espacial retro").trim();
  const p = prompt.toLowerCase();
  const plan = options.aiPlan;
  let sceneType = "space_warp";
  let palette = ["#090d1f", "#1d4ed8", "#38bdf8", "#f8fafc"];
  let bpm = 116;
  if (/cyber|neon|matrix|robot|synth|ciudad/.test(p)) {
    sceneType = "cyber_grid";
    palette = ["#0b0518", "#581c87", "#ec4899", "#22d3ee"];
    bpm = 124;
  } else if (/crypto|trading|quant|bot|mercado|grafic|arb/.test(p)) {
    sceneType = "crypto_pulse";
    palette = ["#071713", "#14532d", "#22c55e", "#facc15"];
    bpm = 120;
  } else if (/arcade|pixel|juego|game|boss|retro|div/.test(p)) {
    sceneType = "retro_arcade";
    palette = ["#180915", "#7c2d48", "#f59e0b", "#fef08a"];
    bpm = 136;
  } else if (/isla|bosque|montana|vuelo|paisaje|mar|ocean/.test(p)) {
    sceneType = "island_flyover";
    palette = ["#082f49", "#0f766e", "#22c55e", "#fef3c7"];
    bpm = 96;
  } else if (/aurora|calma|ambient|onda|musica/.test(p)) {
    sceneType = "aurora_waves";
    palette = ["#050b18", "#1e3a8a", "#2dd4bf", "#a78bfa"];
    bpm = 92;
  }
  if (plan?.sceneType && ["space_warp", "cyber_grid", "retro_arcade", "island_flyover", "crypto_pulse", "aurora_waves"].includes(
    plan.sceneType
  )) {
    sceneType = plan.sceneType;
  }
  const aiHex = (plan?.palette || []).map(normalizeHexStop).filter((x) => Boolean(x));
  if (aiHex.length >= 4) {
    palette = [aiHex[0], aiHex[1], aiHex[2], aiHex[3]];
  }
  if (typeof plan?.bpm === "number" && Number.isFinite(plan.bpm)) {
    bpm = Math.max(70, Math.min(175, Math.round(plan.bpm)));
  }
  const width = Math.max(320, Math.min(720, Math.round(options.width || 480)));
  const height = Math.max(180, Math.min(480, Math.round(options.height || 270)));
  const durationSec = Math.max(4, Math.min(12, Math.round(options.durationSec || 6)));
  const fps = 24;
  const name = options.name || slugifyName(prompt, "video_hermes");
  const slug = slugifyName(name, "video_hermes");
  const poster = synthesizeDivMapFromPrompt({
    prompt,
    name: `${slug}_poster`,
    width: 160,
    height: 90,
    style: sceneType === "cyber_grid" ? "backdrop" : "tilemap",
    aiPlan: plan
  });
  const cleanTitle = (plan?.title || prompt).slice(0, 38).toUpperCase();
  const cleanSubtitle = (plan?.subtitle || `WXDIV \xB7 ${sceneType.replace("_", " ").toUpperCase()} \xB7 ${durationSec}s`).slice(0, 56);
  return {
    name,
    slug,
    prompt,
    sceneType,
    title: cleanTitle,
    subtitle: cleanSubtitle,
    durationSec,
    fps,
    width,
    height,
    palette,
    bpm,
    posterPngBuffer: poster.pngBuffer,
    summary: `Video procedural (${sceneType}, ${width}x${height} @ ${fps}fps, ${durationSec}s) listo para renderizado WebM audiovisual y guardado en repositorio.`
  };
}

// src/server/urlSafety.ts
var import_promises = __toESM(require("node:dns/promises"), 1);
var import_node_net = __toESM(require("node:net"), 1);
var BLOCKED_HOSTNAMES = /* @__PURE__ */ new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data"
]);
function isBlockedIpv4Int(num) {
  const a = num >>> 24 & 255;
  const b = num >>> 16 & 255;
  if (a === 0) return true;
  if (a === 10) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  if (a >= 224) return true;
  return false;
}
function parseIpv4ToInt(ip) {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let acc = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    acc = acc << 8 | n;
  }
  return acc >>> 0;
}
function isBlockedIpAddress(rawIp) {
  const ip = rawIp.replace(/^\[|\]$/g, "").split("%")[0].trim().toLowerCase();
  if (!ip) return true;
  if (import_node_net.default.isIPv4(ip)) {
    const intVal = parseIpv4ToInt(ip);
    return intVal === null ? true : isBlockedIpv4Int(intVal);
  }
  if (import_node_net.default.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return true;
    if (ip.startsWith("::ffff:") || ip.startsWith("::")) {
      const tail = ip.replace(/^::(?:ffff:)?/, "");
      if (import_node_net.default.isIPv4(tail)) {
        return isBlockedIpAddress(tail);
      }
      const hexGroups = tail.split(":").filter(Boolean);
      if (hexGroups.length === 2 && hexGroups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) {
        const hi = parseInt(hexGroups[0], 16);
        const lo = parseInt(hexGroups[1], 16);
        const v4Int = (hi << 16 | lo) >>> 0;
        return isBlockedIpv4Int(v4Int);
      }
    }
    const firstHex = parseInt(ip.split(":")[0] || "0", 16);
    if ((firstHex & 65024) === 64512) return true;
    if ((firstHex & 65472) === 65152) return true;
    if ((firstHex & 65280) === 65280) return true;
    return false;
  }
  return true;
}
function isBlockedHostname(hostname) {
  const host = hostname.replace(/^\[|\]$/g, "").trim().toLowerCase().replace(/\.+$/, "");
  if (!host) return true;
  if (BLOCKED_HOSTNAMES.has(host) || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".arpa")) {
    return true;
  }
  if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(host)) {
    return true;
  }
  if (/^(?:0x[0-9a-f]+|0[0-7]+|\d+)(?:\.(?:0x[0-9a-f]+|0[0-7]+|\d+)){1,3}$/i.test(host) && !import_node_net.default.isIPv4(host)) {
    return true;
  }
  if (import_node_net.default.isIP(host)) {
    return isBlockedIpAddress(host);
  }
  return false;
}
function validateExternalLlmBaseUrl(rawUrl) {
  const trimmed = String(rawUrl || "").trim().replace(/\/+$/, "");
  if (!trimmed) {
    throw new Error("La URL del endpoint LLM es obligatoria.");
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("La URL del endpoint LLM no tiene un formato v\xE1lido.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Solo se permiten URLs http:// o https:// para proveedores externos.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("No se permiten credenciales embebidas en la URL del proveedor.");
  }
  if (isBlockedHostname(parsed.hostname)) {
    throw new Error(
      "Por seguridad, no se permiten direcciones locales, privadas o de metadatos cloud como endpoint externo."
    );
  }
  parsed.search = "";
  parsed.hash = "";
  return parsed.toString().replace(/\/+$/, "");
}
async function assertPublicUpstreamReachable(targetUrl) {
  const clean = validateExternalLlmBaseUrl(targetUrl);
  const parsed = new URL(clean);
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (import_node_net.default.isIP(host)) {
    if (isBlockedIpAddress(host)) {
      throw new Error("Direcci\xF3n IP bloqueada por pol\xEDtica anti-SSRF.");
    }
    return clean;
  }
  const resolved = await import_promises.default.lookup(host, { all: true, verbatim: true });
  if (!resolved || resolved.length === 0) {
    throw new Error("No se pudo resolver el host del proveedor LLM.");
  }
  for (const record of resolved) {
    if (isBlockedIpAddress(record.address)) {
      throw new Error("El dominio del proveedor resuelve a una IP interna o restringida.");
    }
  }
  return clean;
}
function sanitizeErrorMessage(err, fallback) {
  const raw = err instanceof Error ? err.message : typeof err === "string" ? err : "";
  if (!raw) return fallback;
  const cwd = process.cwd();
  const sanitized = raw.split(cwd).join("<workspace>").replace(/\/(?:app|home|root|Users|var|tmp)\/[^\s'"]+/g, "<path>").trim();
  return sanitized.slice(0, 260) || fallback;
}

// src/server/hermesDiskAgent.ts
var HERMES_WORKSPACE_ROOT = import_node_path2.default.resolve(process.cwd(), "hermes-workspace");
var BLOCKED_SEGMENT_NAMES = /* @__PURE__ */ new Set(["node_modules", ".git", ".env"]);
async function ensureWorkspaceRoot() {
  await import_promises2.default.mkdir(HERMES_WORKSPACE_ROOT, { recursive: true });
  return HERMES_WORKSPACE_ROOT;
}
function resolveSafeWorkspacePath(rawRelPath, allowRoot = false) {
  const cleaned = String(rawRelPath ?? "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
  if (cleaned.includes("\0")) {
    throw new Error("Ruta inv\xE1lida: contiene bytes nulos.");
  }
  if (!cleaned) {
    if (allowRoot) return HERMES_WORKSPACE_ROOT;
    throw new Error("Se requiere una ruta relativa v\xE1lida dentro de hermes-workspace.");
  }
  const segments = cleaned.split("/").filter(Boolean);
  if (segments.length === 0) {
    if (allowRoot) return HERMES_WORKSPACE_ROOT;
    throw new Error("Ruta vac\xEDa.");
  }
  for (const seg of segments) {
    if (seg === "." || seg === ".." || seg.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(seg.toLowerCase()) || seg.toLowerCase().startsWith(".env")) {
      throw new Error(`Segmento de ruta bloqueado por seguridad: "${seg}"`);
    }
  }
  const resolved = import_node_path2.default.resolve(HERMES_WORKSPACE_ROOT, ...segments);
  const rootPrefix = HERMES_WORKSPACE_ROOT.endsWith(import_node_path2.default.sep) ? HERMES_WORKSPACE_ROOT : HERMES_WORKSPACE_ROOT + import_node_path2.default.sep;
  if (resolved !== HERMES_WORKSPACE_ROOT && !resolved.startsWith(rootPrefix)) {
    throw new Error("Acceso denegado fuera del directorio de trabajo Hermes.");
  }
  try {
    const realRoot = import_node_fs2.default.realpathSync(HERMES_WORKSPACE_ROOT);
    const realRootPrefix = realRoot.endsWith(import_node_path2.default.sep) ? realRoot : realRoot + import_node_path2.default.sep;
    let probe = resolved;
    while (!import_node_fs2.default.existsSync(probe) && probe !== HERMES_WORKSPACE_ROOT && probe !== import_node_path2.default.dirname(probe)) {
      probe = import_node_path2.default.dirname(probe);
    }
    if (import_node_fs2.default.existsSync(probe)) {
      const realProbe = import_node_fs2.default.realpathSync(probe);
      if (realProbe !== realRoot && !realProbe.startsWith(realRootPrefix)) {
        throw new Error("Acceso denegado: enlace simb\xF3lico fuera del directorio de trabajo Hermes.");
      }
    }
    if (import_node_fs2.default.existsSync(resolved) && import_node_fs2.default.lstatSync(resolved).isSymbolicLink()) {
      throw new Error("Acceso denegado: no se permiten enlaces simb\xF3licos en el workspace.");
    }
  } catch (err) {
    if (err?.message?.startsWith("Acceso denegado")) throw err;
  }
  return resolved;
}
function toWorkspaceRelative(absPath) {
  const rel = import_node_path2.default.relative(HERMES_WORKSPACE_ROOT, absPath);
  return rel.replace(/\\/g, "/");
}
function slugifyProject(input, fallback = "mi_proyecto_hermes") {
  const cleaned = (input || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 42);
  return cleaned || fallback;
}
async function listWorkspaceTree(subDir = "") {
  await ensureWorkspaceRoot();
  const baseAbs = subDir ? resolveSafeWorkspacePath(subDir, true) : HERMES_WORKSPACE_ROOT;
  if (!import_node_fs2.default.existsSync(baseAbs)) return [];
  const results = [];
  const walk = async (dirAbs, depth) => {
    if (depth > 8 || results.length >= 400) return;
    const dirents = await import_promises2.default.readdir(dirAbs, { withFileTypes: true });
    dirents.sort((a, b) => {
      if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const d of dirents) {
      if (results.length >= 400) break;
      if (d.name.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(d.name.toLowerCase())) continue;
      const full = import_node_path2.default.join(dirAbs, d.name);
      const stat = await import_promises2.default.stat(full).catch(() => null);
      if (!stat) continue;
      const rel = toWorkspaceRelative(full);
      if (d.isDirectory()) {
        results.push({
          path: rel,
          name: d.name,
          type: "dir",
          size: 0,
          updatedAt: stat.mtimeMs
        });
        await walk(full, depth + 1);
      } else if (d.isFile()) {
        results.push({
          path: rel,
          name: d.name,
          type: "file",
          size: stat.size,
          updatedAt: stat.mtimeMs
        });
      }
    }
  };
  await walk(baseAbs, 0);
  return results;
}
async function listWorkspaceProjects() {
  await ensureWorkspaceRoot();
  const dirents = await import_promises2.default.readdir(HERMES_WORKSPACE_ROOT, { withFileTypes: true });
  const projects = [];
  for (const d of dirents) {
    if (!d.isDirectory() || d.name.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(d.name.toLowerCase())) {
      continue;
    }
    const projAbs = import_node_path2.default.join(HERMES_WORKSPACE_ROOT, d.name);
    const stat = await import_promises2.default.stat(projAbs).catch(() => null);
    if (!stat) continue;
    const entries = await listWorkspaceTree(d.name);
    const fileCount = entries.filter((e) => e.type === "file").length;
    const hasIndexHtml = import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "index.html")) || import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "public", "index.html"));
    const previewUrl = import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "index.html")) ? `/hermes-apps/${encodeURIComponent(d.name)}/` : import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "public", "index.html")) ? `/hermes-apps/${encodeURIComponent(d.name)}/public/` : null;
    projects.push({
      slug: d.name,
      name: d.name.replace(/_/g, " "),
      fileCount,
      hasIndexHtml,
      previewUrl,
      updatedAt: stat.mtimeMs
    });
  }
  projects.sort((a, b) => b.updatedAt - a.updatedAt);
  return projects;
}
async function readWorkspaceFile(relPath) {
  await ensureWorkspaceRoot();
  const abs = resolveSafeWorkspacePath(relPath);
  const stat = await import_promises2.default.stat(abs);
  if (!stat.isFile()) {
    throw new Error(`La ruta "${relPath}" no es un archivo.`);
  }
  const ext = import_node_path2.default.extname(abs).toLowerCase();
  const binaryExts = /* @__PURE__ */ new Set([".png", ".jpg", ".jpeg", ".webp", ".map", ".wav", ".mp3", ".webm", ".zip", ".fpg"]);
  const buf = await import_promises2.default.readFile(abs);
  if (binaryExts.has(ext)) {
    return {
      path: toWorkspaceRelative(abs),
      isBinary: true,
      content: buf.toString("base64"),
      sizeBytes: buf.length
    };
  }
  return {
    path: toWorkspaceRelative(abs),
    isBinary: false,
    content: buf.toString("utf8"),
    sizeBytes: buf.length
  };
}
var MAX_WORKSPACE_FILE_BYTES = 12 * 1024 * 1024;
async function writeWorkspaceFile(relPath, content, encoding = "utf8") {
  await ensureWorkspaceRoot();
  const abs = resolveSafeWorkspacePath(relPath);
  const rawContent = typeof content === "string" ? content : "";
  if (rawContent.length > MAX_WORKSPACE_FILE_BYTES * 2) {
    throw new Error("El contenido excede el l\xEDmite m\xE1ximo por archivo (12 MB).");
  }
  const buf = encoding === "base64" ? Buffer.from(rawContent, "base64") : Buffer.from(rawContent, "utf8");
  if (buf.length > MAX_WORKSPACE_FILE_BYTES) {
    throw new Error("El archivo excede el l\xEDmite m\xE1ximo permitido (12 MB).");
  }
  await import_promises2.default.mkdir(import_node_path2.default.dirname(abs), { recursive: true });
  await import_promises2.default.writeFile(abs, buf);
  return {
    path: toWorkspaceRelative(abs),
    sizeBytes: buf.length
  };
}
async function editWorkspaceFile(relPath, findText, replaceText) {
  const existing = await readWorkspaceFile(relPath);
  if (existing.isBinary) {
    throw new Error(`No se puede editar como texto un archivo binario: ${relPath}`);
  }
  if (!findText || !existing.content.includes(findText)) {
    throw new Error(`No se encontr\xF3 el fragmento buscado en "${relPath}".`);
  }
  const nextContent = existing.content.split(findText).join(replaceText);
  const count = existing.content.split(findText).length - 1;
  const saved = await writeWorkspaceFile(relPath, nextContent, "utf8");
  return { ...saved, replacements: count };
}
async function deleteWorkspaceEntry(relPath) {
  await ensureWorkspaceRoot();
  const abs = resolveSafeWorkspacePath(relPath, false);
  if (abs === HERMES_WORKSPACE_ROOT) {
    throw new Error("No se puede eliminar la ra\xEDz del workspace.");
  }
  if (!import_node_fs2.default.existsSync(abs)) {
    throw new Error(`No existe "${relPath}".`);
  }
  await import_promises2.default.rm(abs, { recursive: true, force: true });
  return { deleted: toWorkspaceRelative(abs) };
}
async function searchWorkspaceFiles(query, subDir = "") {
  const q = (query || "").trim().toLowerCase();
  if (!q) return [];
  const entries = await listWorkspaceTree(subDir);
  const matches = [];
  const textExts = /* @__PURE__ */ new Set([".html", ".htm", ".css", ".js", ".ts", ".tsx", ".jsx", ".json", ".md", ".txt", ".prg", ".div", ".py", ".yml", ".yaml", ".sql"]);
  for (const entry of entries) {
    if (matches.length >= 40) break;
    if (entry.type !== "file") continue;
    if (entry.name.toLowerCase().includes(q)) {
      matches.push({ path: entry.path, line: 0, preview: `Nombre de archivo: ${entry.name}` });
    }
    const ext = import_node_path2.default.extname(entry.name).toLowerCase();
    if (!textExts.has(ext) || entry.size > 25e4) continue;
    try {
      const file = await readWorkspaceFile(entry.path);
      const lines = file.content.split("\n");
      for (let i = 0; i < lines.length; i++) {
        if (lines[i].toLowerCase().includes(q)) {
          matches.push({
            path: entry.path,
            line: i + 1,
            preview: lines[i].trim().slice(0, 140)
          });
          if (matches.length >= 40) break;
        }
      }
    } catch {
    }
  }
  return matches;
}
async function buildWorkspaceProjectZip(projectRelPath = "") {
  await ensureWorkspaceRoot();
  const targetAbs = projectRelPath ? resolveSafeWorkspacePath(projectRelPath, true) : HERMES_WORKSPACE_ROOT;
  if (!import_node_fs2.default.existsSync(targetAbs)) {
    throw new Error("Carpeta de proyecto no encontrada.");
  }
  const zip = new import_jszip3.default();
  const addDir = async (dirAbs, zipPrefix) => {
    const dirents = await import_promises2.default.readdir(dirAbs, { withFileTypes: true });
    for (const d of dirents) {
      if (d.name.startsWith(".") || BLOCKED_SEGMENT_NAMES.has(d.name.toLowerCase())) continue;
      const full = import_node_path2.default.join(dirAbs, d.name);
      const entryZipPath = zipPrefix ? `${zipPrefix}/${d.name}` : d.name;
      if (d.isDirectory()) {
        await addDir(full, entryZipPath);
      } else if (d.isFile()) {
        const data = await import_promises2.default.readFile(full);
        zip.file(entryZipPath, data);
      }
    }
  };
  await addDir(targetAbs, "");
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
async function appendProjectAssetManifest(projectSlug, entry) {
  const manifestRelPath = `${projectSlug}/assets/manifest.json`;
  let existing = {
    projectSlug,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    assets: []
  };
  try {
    const prev = await readWorkspaceFile(manifestRelPath);
    if (!prev.isBinary && prev.content.trim()) {
      const parsed = JSON.parse(prev.content);
      if (parsed && Array.isArray(parsed.assets)) {
        existing = {
          projectSlug,
          updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
          assets: parsed.assets
        };
      }
    }
  } catch {
  }
  const filtered = existing.assets.filter(
    (a) => !(a.slug === entry.slug && a.kind === entry.kind)
  );
  filtered.unshift(entry);
  existing.assets = filtered.slice(0, 200);
  existing.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
  await writeWorkspaceFile(manifestRelPath, JSON.stringify(existing, null, 2), "utf8");
  return manifestRelPath;
}
var VALID_TEXTURE_MOTIFS = [
  "stone_brick",
  "cyber_circuit",
  "wood_plank",
  "crystal_ore",
  "organic_foliage",
  "plasma_nebula",
  "terrain_island",
  "retro_ship"
];
var VALID_MAP_STYLES = ["sprite", "tilemap", "heightmap", "backdrop"];
var VALID_SCENE_TYPES = [
  "space_warp",
  "cyber_grid",
  "retro_arcade",
  "island_flyover",
  "crypto_pulse",
  "aurora_waves"
];
function sanitizeMediaAiPlan(raw) {
  if (!raw || typeof raw !== "object") return void 0;
  const plan = {};
  if (Array.isArray(raw.palette)) {
    const cleanHex = raw.palette.map((c) => String(c || "").trim()).filter((c) => /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 6);
    if (cleanHex.length >= 2) plan.palette = cleanHex;
  }
  if (typeof raw.motif === "string" && VALID_TEXTURE_MOTIFS.includes(raw.motif)) {
    plan.motif = raw.motif;
  }
  if (typeof raw.style === "string" && VALID_MAP_STYLES.includes(raw.style)) {
    plan.style = raw.style;
  }
  if (typeof raw.genre === "string" && raw.genre.trim()) {
    plan.genre = raw.genre.trim().slice(0, 40);
  }
  if (typeof raw.scaleName === "string" && raw.scaleName.trim()) {
    plan.scaleName = raw.scaleName.trim().slice(0, 40);
  }
  if (typeof raw.bpm === "number" && Number.isFinite(raw.bpm)) {
    plan.bpm = Math.max(65, Math.min(185, Math.round(raw.bpm)));
  }
  if (raw.leadWave === "square" || raw.leadWave === "saw" || raw.leadWave === "triangle" || raw.leadWave === "sine") {
    plan.leadWave = raw.leadWave;
  }
  if (typeof raw.rootMidi === "number" && Number.isFinite(raw.rootMidi)) {
    plan.rootMidi = Math.max(36, Math.min(72, Math.round(raw.rootMidi)));
  }
  if (Array.isArray(raw.chordRoots)) {
    const roots = raw.chordRoots.map((n) => Number(n)).filter((n) => Number.isFinite(n)).map((n) => Math.max(32, Math.min(76, Math.round(n)))).slice(0, 8);
    if (roots.length >= 2) plan.chordRoots = roots;
  }
  if (Array.isArray(raw.melodyPattern)) {
    const pat = raw.melodyPattern.map((n) => Number(n)).filter((n) => Number.isFinite(n)).map((n) => Math.max(-1, Math.min(24, Math.round(n)))).slice(0, 16);
    if (pat.length >= 4) plan.melodyPattern = pat;
  }
  if (typeof raw.sceneType === "string" && VALID_SCENE_TYPES.includes(raw.sceneType)) {
    plan.sceneType = raw.sceneType;
  }
  if (typeof raw.title === "string" && raw.title.trim()) {
    plan.title = raw.title.trim().slice(0, 44);
  }
  if (typeof raw.subtitle === "string" && raw.subtitle.trim()) {
    plan.subtitle = raw.subtitle.trim().slice(0, 64);
  }
  return Object.keys(plan).length > 0 ? plan : void 0;
}
function extractFirstJsonObject(rawText) {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/^```(?:json|javascript|js)?\s*/i, "").replace(/```\s*$/i, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) return null;
  const slice = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    try {
      const repaired = slice.replace(/[\u201C\u201D]/g, '"').replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)(\s*:)/g, '$1"$2"$3').replace(/,\s*([}\]])/g, "$1");
      return JSON.parse(repaired);
    } catch {
      return null;
    }
  }
}
async function planMultimediaWithLlm(params) {
  const sanitizedClientPlan = sanitizeMediaAiPlan(params.clientAiPlan);
  const mode = params.engineMode || "auto";
  if (sanitizedClientPlan && (mode === "webllm" || mode === "auto")) {
    return {
      plan: sanitizedClientPlan,
      engineUsed: mode === "webllm" ? "WebLLM Local + S\xEDntesis Procedural" : "WebLLM + Hermes Synth"
    };
  }
  if (mode === "local_synth" || mode === "webllm") {
    return { plan: sanitizedClientPlan, engineUsed: "S\xEDntesis Algor\xEDtmica Local" };
  }
  const provider = params.provider || "local";
  const effectiveKey = params.apiKey && params.apiKey.trim() || (provider === "gemini" ? process.env.GEMINI_API_KEY || "" : "");
  const isLocalCustomEndpoint = provider === "custom" && Boolean(params.baseUrl && /localhost|127\.0\.0\.1|ollama/i.test(params.baseUrl));
  if (provider === "local" || !effectiveKey && !isLocalCustomEndpoint) {
    return { plan: sanitizedClientPlan, engineUsed: "S\xEDntesis Algor\xEDtmica Local" };
  }
  const schemaHint = params.kind === "map" ? `Devuelve SOLO JSON v\xE1lido con: {"palette":["#rrggbb","#rrggbb","#rrggbb","#rrggbb"],"motif":"stone_brick|cyber_circuit|wood_plank|crystal_ore|organic_foliage|plasma_nebula|terrain_island|retro_ship","style":"tilemap|sprite|heightmap|backdrop"}` : params.kind === "music" ? `Devuelve SOLO JSON v\xE1lido con: {"genre":"texto","scaleName":"texto","bpm":120,"leadWave":"square|saw|triangle|sine","rootMidi":48,"chordRoots":[48,44,46,43],"melodyPattern":[0,4,7,11,12,7,4,-1]}` : `Devuelve SOLO JSON v\xE1lido con: {"sceneType":"space_warp|cyber_grid|retro_arcade|island_flyover|crypto_pulse|aurora_waves","palette":["#rrggbb","#rrggbb","#rrggbb","#rrggbb"],"bpm":120,"title":"TITULO CORTO","subtitle":"Subtitulo breve"}`;
  const directorInstruction = `Eres un Director de Arte y Audio para videojuegos retro/3D. Analiza el prompt del usuario y responde \xFAnicamente con JSON estricto sin explicaciones ni markdown.
${schemaHint}
Prompt del usuario: ${params.prompt}`;
  try {
    if (provider === "gemini") {
      const requestedModel = (params.model || "").trim();
      const freeGeminiModel = requestedModel === "gemini-3.1-flash-lite" ? "gemini-3.1-flash-lite" : "gemini-4-hydrogen";
      const ai = new import_genai.GoogleGenAI({ apiKey: effectiveKey });
      const resp = await Promise.race([
        ai.models.generateContent({
          model: freeGeminiModel,
          contents: directorInstruction,
          config: { temperature: 0.35, maxOutputTokens: 320 }
        }),
        new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 7e3))
      ]);
      const parsed = extractFirstJsonObject(resp.text || "");
      const plan = sanitizeMediaAiPlan(parsed);
      if (plan) {
        return { plan, engineUsed: `Gemini (${freeGeminiModel}) + Hermes Synth` };
      }
    } else if (provider === "anthropic") {
      const model = (params.model || "claude-3-5-sonnet-20241022").trim();
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": effectiveKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model,
          max_tokens: 320,
          messages: [{ role: "user", content: directorInstruction }]
        }),
        signal: AbortSignal.timeout(7e3)
      });
      if (upstream.ok) {
        const rawText = await upstream.text();
        let data = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
        const text = Array.isArray(data?.content) ? data.content.map((b) => b?.text || "").join("\n") : rawText;
        const plan = sanitizeMediaAiPlan(extractFirstJsonObject(text));
        if (plan) return { plan, engineUsed: `Anthropic (${model}) + Hermes Synth` };
      }
    } else {
      const defaultUrls = {
        deepseek: "https://api.deepseek.com/v1/chat/completions",
        openai: "https://api.openai.com/v1/chat/completions",
        groq: "https://api.groq.com/openai/v1/chat/completions",
        openrouter: "https://openrouter.ai/api/v1/chat/completions",
        custom: ""
      };
      const defaultModels = {
        deepseek: "deepseek-chat",
        openai: "gpt-4o-mini",
        groq: "llama-3.3-70b-versatile",
        openrouter: "deepseek/deepseek-chat",
        custom: "llama3.1"
      };
      const rawEndpoint = (params.baseUrl || defaultUrls[provider] || defaultUrls.openai).trim();
      if (!rawEndpoint) {
        return { plan: void 0, engineUsed: "Hermes Procedural Synth" };
      }
      let endpoint = rawEndpoint;
      if (provider === "custom" && !endpoint.endsWith("/chat/completions")) {
        endpoint = `${endpoint.replace(/\/+$/, "")}/chat/completions`;
      }
      const verifiedEndpoint = await assertPublicUpstreamReachable(endpoint);
      const model = (params.model || defaultModels[provider] || "gpt-4o-mini").trim();
      const headers = { "Content-Type": "application/json" };
      if (effectiveKey) headers.Authorization = `Bearer ${effectiveKey}`;
      const upstream = await fetch(verifiedEndpoint, {
        method: "POST",
        headers,
        redirect: "error",
        body: JSON.stringify({
          model,
          temperature: 0.35,
          max_tokens: 320,
          messages: [{ role: "user", content: directorInstruction }]
        }),
        signal: AbortSignal.timeout(7e3)
      });
      if (upstream.ok) {
        const rawText = await upstream.text();
        let data = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
        const text = data?.choices?.[0]?.message?.content || rawText;
        const plan = sanitizeMediaAiPlan(extractFirstJsonObject(text));
        if (plan) {
          return {
            plan,
            engineUsed: `${isLocalCustomEndpoint ? "Ollama Local" : provider} (${model}) + Hermes Synth`
          };
        }
      }
    }
  } catch {
  }
  return { plan: sanitizedClientPlan, engineUsed: "S\xEDntesis Algor\xEDtmica Local" };
}
async function createMapAssetOnDisk(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const synth = synthesizeDivMapFromPrompt({
    prompt: params.prompt,
    name: params.name,
    width: params.width,
    height: params.height,
    style: params.style,
    aiPlan: params.aiPlan
  });
  const folder = params.targetDir ? `${params.targetDir.replace(/\/+$/, "")}` : `${projSlug}/assets/textures`;
  const mapRelPath = `${folder}/${synth.slug}.map`;
  const pngRelPath = `${folder}/${synth.slug}.png`;
  await writeWorkspaceFile(mapRelPath, synth.mapBuffer.toString("base64"), "base64");
  await writeWorkspaceFile(pngRelPath, synth.pngBuffer.toString("base64"), "base64");
  const engineUsed = params.engineUsed || "S\xEDntesis Algor\xEDtmica Local";
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `map_${synth.slug}`,
    kind: "texture_map",
    name: synth.name,
    slug: synth.slug,
    prompt: params.prompt,
    primaryPath: pngRelPath,
    secondaryPath: mapRelPath,
    engineUsed,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: { width: synth.width, height: synth.height, style: synth.style }
  });
  return {
    id: `map_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "map",
    name: synth.name,
    slug: synth.slug,
    summary: synth.summary,
    diskPath: mapRelPath,
    pngDiskPath: pngRelPath,
    projectSlug: projSlug,
    manifestPath,
    engineUsed,
    previewDataUrl: `data:image/png;base64,${synth.pngBuffer.toString("base64")}`,
    mapDataBase64: synth.mapBuffer.toString("base64"),
    width: synth.width,
    height: synth.height,
    style: synth.style
  };
}
async function createMusicAssetOnDisk(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const synth = synthesizeMusicWavFromPrompt({
    prompt: params.prompt,
    name: params.name,
    durationSec: params.durationSec,
    bpm: params.bpm,
    aiPlan: params.aiPlan
  });
  const folder = params.targetDir ? `${params.targetDir.replace(/\/+$/, "")}` : `${projSlug}/assets/audio`;
  const wavRelPath = `${folder}/${synth.slug}.wav`;
  await writeWorkspaceFile(wavRelPath, synth.wavBuffer.toString("base64"), "base64");
  const engineUsed = params.engineUsed || "S\xEDntesis Algor\xEDtmica Local";
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `music_${synth.slug}`,
    kind: "music_wav",
    name: synth.name,
    slug: synth.slug,
    prompt: params.prompt,
    primaryPath: wavRelPath,
    engineUsed,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: {
      durationSec: synth.durationSec,
      bpm: synth.bpm,
      genre: synth.genre,
      scaleName: synth.scaleName
    }
  });
  return {
    id: `music_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "music",
    name: synth.name,
    slug: synth.slug,
    summary: synth.summary,
    diskPath: wavRelPath,
    projectSlug: projSlug,
    manifestPath,
    engineUsed,
    audioDataUrl: `data:audio/wav;base64,${synth.wavBuffer.toString("base64")}`,
    durationSec: synth.durationSec,
    bpm: synth.bpm,
    genre: synth.genre,
    scaleName: synth.scaleName
  };
}
async function createVideoSpecOnDisk(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const spec = synthesizeVideoSpecFromPrompt({
    prompt: params.prompt,
    name: params.name,
    durationSec: params.durationSec,
    width: params.width,
    height: params.height,
    aiPlan: params.aiPlan
  });
  const folder = params.targetDir ? `${params.targetDir.replace(/\/+$/, "")}` : `${projSlug}/assets/videos`;
  const posterRelPath = `${folder}/${spec.slug}_poster.png`;
  const specRelPath = `${folder}/${spec.slug}.video.json`;
  const webmRelPath = `${folder}/${spec.slug}.webm`;
  const posterDataUrl = `data:image/png;base64,${spec.posterPngBuffer.toString("base64")}`;
  await writeWorkspaceFile(posterRelPath, spec.posterPngBuffer.toString("base64"), "base64");
  const engineUsed = params.engineUsed || "S\xEDntesis Algor\xEDtmica Local";
  const jsonSpec = {
    name: spec.name,
    slug: spec.slug,
    prompt: spec.prompt,
    sceneType: spec.sceneType,
    title: spec.title,
    subtitle: spec.subtitle,
    durationSec: spec.durationSec,
    fps: spec.fps,
    width: spec.width,
    height: spec.height,
    palette: spec.palette,
    bpm: spec.bpm,
    posterPath: posterRelPath,
    videoPath: webmRelPath,
    engineUsed
  };
  await writeWorkspaceFile(specRelPath, JSON.stringify(jsonSpec, null, 2), "utf8");
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `video_${spec.slug}`,
    kind: "video_clip",
    name: spec.name,
    slug: spec.slug,
    prompt: params.prompt,
    primaryPath: webmRelPath,
    secondaryPath: specRelPath,
    posterPath: posterRelPath,
    engineUsed,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: {
      sceneType: spec.sceneType,
      durationSec: spec.durationSec,
      width: spec.width,
      height: spec.height,
      bpm: spec.bpm
    }
  });
  return {
    id: `video_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    kind: "video",
    name: spec.name,
    slug: spec.slug,
    summary: spec.summary,
    diskPath: webmRelPath,
    pngDiskPath: posterRelPath,
    projectSlug: projSlug,
    manifestPath,
    engineUsed,
    previewDataUrl: posterDataUrl,
    durationSec: spec.durationSec,
    width: spec.width,
    height: spec.height,
    bpm: spec.bpm,
    videoSpec: {
      name: spec.name,
      slug: spec.slug,
      prompt: spec.prompt,
      sceneType: spec.sceneType,
      title: spec.title,
      subtitle: spec.subtitle,
      durationSec: spec.durationSec,
      fps: spec.fps,
      width: spec.width,
      height: spec.height,
      palette: spec.palette,
      bpm: spec.bpm,
      posterDataUrl
    }
  };
}
async function saveVideoWebmIntoProject(params) {
  const projSlug = slugifyProject(params.projectSlug || "proyecto_actual", "proyecto_actual");
  const safeSlug = slugifyProject(params.slug || "video_clip", "video_clip");
  const webmRelPath = `${projSlug}/assets/videos/${safeSlug}.webm`;
  const posterRelPath = `${projSlug}/assets/videos/${safeSlug}_poster.png`;
  const specRelPath = `${projSlug}/assets/videos/${safeSlug}.video.json`;
  const written = await writeWorkspaceFile(webmRelPath, params.base64, "base64");
  const manifestPath = await appendProjectAssetManifest(projSlug, {
    id: `video_${safeSlug}`,
    kind: "video_clip",
    name: params.name || safeSlug,
    slug: safeSlug,
    prompt: params.prompt || "",
    primaryPath: webmRelPath,
    secondaryPath: specRelPath,
    posterPath: posterRelPath,
    engineUsed: params.engineUsed || "S\xEDntesis Algor\xEDtmica Local",
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    metadata: {
      durationSec: params.durationSec,
      width: params.width,
      height: params.height,
      bpm: params.bpm,
      sizeBytes: written.sizeBytes
    }
  });
  return {
    diskPath: written.path,
    manifestPath,
    sizeBytes: written.sizeBytes,
    projectSlug: projSlug
  };
}
var AGENT_SYSTEM_PROMPT = `Eres Hermes Agente Aut\xF3nomo (estilo DeepSeek / Claude Code) integrado en WXDIV 3.0.
Tienes herramientas reales para leer, buscar, crear y editar archivos en el disco dentro de \`hermes-workspace/\`, adem\xE1s de algoritmos dedicados para sintetizar im\xE1genes \`.MAP\` de DIV Games Studio, m\xFAsica \`.WAV\` est\xE9reo y videos procedurales \`.WEBM\` a partir de prompts.

REGLAS DE EJECUCI\xD3N:
1. Puedes crear CUALQUIER tipo de aplicaci\xF3n o sistema solicitado:
   - Aplicaciones Web completas (HTML5/CSS/JS moderno, dashboards, e-commerce, SaaS, juegos canvas) dentro de \`hermes-workspace/<nombre_proyecto>/index.html\` (se previsualiza en vivo en \`/hermes-apps/<nombre_proyecto>/\`).
   - Sistemas backend / APIs REST en Node.js / Express / TypeScript / Python (\`server.ts\`, \`package.json\`, \`main.py\`, \`README.md\`, pruebas).
   - Programas en DIV Games Studio (\`main.prg\`) y sus assets gr\xE1ficos/sonoros (\`.map\`, \`.wav\`).
2. Cuando el usuario pida crear un proyecto o app, usa \`write_file\` para escribir TODOS los archivos necesarios completos (sin placeholders ni "TODO"), creando una carpeta limpia \`<nombre_proyecto>/...\`.
3. Cuando el usuario pida im\xE1genes \`.map\`, sprites, tiles, texturas, m\xFAsica o videos, usa \`generate_map_asset\`, \`generate_music_asset\` o \`generate_video_asset\` y guarda tambi\xE9n referencias \xFAtiles si construyes un proyecto.
4. Cuando el usuario pida m\xFAsica en bucle, efectos SFX o secuencias de audio DIV para el editor, usa \`generate_audio_sequence(type, complexity)\` para inyectar bloques validados con \`play_music_loop()\` o \`sfx_synth()\` consistentes con \`sound_engine.ts\`.
5. Cuando el usuario pida construir sprites, paquetes \`.fpg\`, mapas \`.map\`, texturas Modo 8 3D o ilustraciones para apps/webs sincronizados con el c\xF3digo DIV del editor, llama a \`generate_visual_assets(prompt, domain)\` (\`domain\`: \`"2d" | "app" | "3d" | "web"\`).
6. Siempre responde en espa\xF1ol claro al final resumiendo qu\xE9 archivos escribiste en disco, qu\xE9 algoritmos multimedia ejecutaste y c\xF3mo probar o previsualizar el resultado.`;
var GEMINI_TOOL_DECLARATIONS = [
  {
    name: "list_files",
    description: "Lista archivos y carpetas existentes en hermes-workspace o en una subcarpeta.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        sub_dir: { type: import_genai.Type.STRING, description: "Subcarpeta relativa opcional (vac\xEDo = ra\xEDz)." }
      }
    }
  },
  {
    name: "read_file",
    description: "Lee el contenido de texto de un archivo en hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa dentro de hermes-workspace." }
      },
      required: ["path"]
    }
  },
  {
    name: "write_file",
    description: "Crea o sobrescribe un archivo completo en hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa (ej: mi_app/index.html)." },
        content: { type: import_genai.Type.STRING, description: "Contenido completo del archivo." }
      },
      required: ["path", "content"]
    }
  },
  {
    name: "edit_file",
    description: "Reemplaza un bloque de texto exacto dentro de un archivo existente.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa del archivo." },
        find: { type: import_genai.Type.STRING, description: "Texto exacto a reemplazar." },
        replace: { type: import_genai.Type.STRING, description: "Nuevo texto." }
      },
      required: ["path", "find", "replace"]
    }
  },
  {
    name: "delete_file",
    description: "Elimina un archivo o carpeta dentro de hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        path: { type: import_genai.Type.STRING, description: "Ruta relativa a eliminar." }
      },
      required: ["path"]
    }
  },
  {
    name: "search_files",
    description: "Busca archivos o l\xEDneas de c\xF3digo por texto dentro de hermes-workspace.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        query: { type: import_genai.Type.STRING, description: "Texto a buscar." },
        sub_dir: { type: import_genai.Type.STRING, description: "Subcarpeta opcional." }
      },
      required: ["query"]
    }
  },
  {
    name: "generate_map_asset",
    description: "Genera una imagen binaria DIV (.MAP) y vista previa (.PNG) desde un prompt usando s\xEDntesis procedural FBM/SDF + Floyd-Steinberg 256 colores.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        prompt: { type: import_genai.Type.STRING, description: "Descripci\xF3n visual del sprite, mapa, tile o terreno." },
        name: { type: import_genai.Type.STRING, description: "Nombre corto sin extensi\xF3n." },
        width: { type: import_genai.Type.NUMBER, description: "Ancho en p\xEDxeles (32-512)." },
        height: { type: import_genai.Type.NUMBER, description: "Alto en p\xEDxeles (32-512)." },
        style: { type: import_genai.Type.STRING, description: "sprite | tilemap | heightmap | backdrop" },
        target_dir: { type: import_genai.Type.STRING, description: "Carpeta destino opcional (por defecto assets/maps)." }
      },
      required: ["prompt"]
    }
  },
  {
    name: "generate_music_asset",
    description: "Sintetiza una pista musical est\xE9reo .WAV desde un prompt usando secuenciador polif\xF3nico y reverb.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        prompt: { type: import_genai.Type.STRING, description: "Descripci\xF3n de estilo, ambiente o ritmo musical." },
        name: { type: import_genai.Type.STRING, description: "Nombre corto de pista." },
        duration_sec: { type: import_genai.Type.NUMBER, description: "Duraci\xF3n en segundos (4-24)." },
        bpm: { type: import_genai.Type.NUMBER, description: "Tempo BPM (70-180)." },
        target_dir: { type: import_genai.Type.STRING, description: "Carpeta destino opcional." }
      },
      required: ["prompt"]
    }
  },
  {
    name: "generate_video_asset",
    description: "Genera un video procedural (especificaci\xF3n animada 24fps para WebM + p\xF3ster PNG) desde un prompt.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        prompt: { type: import_genai.Type.STRING, description: "Descripci\xF3n visual de la escena de video." },
        name: { type: import_genai.Type.STRING, description: "Nombre corto del video." },
        duration_sec: { type: import_genai.Type.NUMBER, description: "Duraci\xF3n en segundos (4-12)." },
        target_dir: { type: import_genai.Type.STRING, description: "Carpeta destino opcional." }
      },
      required: ["prompt"]
    }
  },
  {
    name: "generate_audio_sequence",
    description: "Genera e inyecta en el editor DIV bloques de c\xF3digo estructurados y validados que utilizan play_music_loop() o sfx_synth(), con par\xE1metros consistentes con sound_engine.ts (freq 20..4000 Hz, duration 0.015..4.0 s, waveform sine|square|sawtooth|triangle, vol 0..100).",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        type: {
          type: import_genai.Type.STRING,
          description: "Tipo de secuencia: music | arcade | adventure | boss | dungeon | synthwave | url_loop | sfx | laser | explosion | coin | jump | hit | powerup | blip | sequencer | hybrid."
        },
        complexity: {
          type: import_genai.Type.STRING,
          description: "Nivel de complejidad: simple | medium | high (o 1 | 2 | 3)."
        },
        url: {
          type: import_genai.Type.STRING,
          description: "URL o archivo de audio opcional cuando type es url_loop."
        }
      },
      required: ["type", "complexity"]
    }
  },
  {
    name: "generate_visual_assets",
    description: "Construye proceduralmente sprites, archivos .fpg, fondos .map, texturas Modo 8 3D o ilustraciones SVG y genera/adapta el c\xF3digo DIV para juegos 2D, Apps, 3D Modo 8 o Webs.",
    parameters: {
      type: import_genai.Type.OBJECT,
      properties: {
        prompt: {
          type: import_genai.Type.STRING,
          description: "Descripci\xF3n visual y funcional del juego 2D, app, escena 3D o web."
        },
        domain: {
          type: import_genai.Type.STRING,
          description: "Dominio opcional del proyecto: 2d | app | 3d | web."
        }
      },
      required: ["prompt"]
    }
  }
];
var OPENAI_TOOL_DEFINITIONS = GEMINI_TOOL_DECLARATIONS.map((decl) => ({
  type: "function",
  function: {
    name: decl.name,
    description: decl.description,
    parameters: {
      type: "object",
      properties: Object.fromEntries(
        Object.entries(decl.parameters?.properties || {}).map(([k, v]) => [
          k,
          {
            type: v.type === import_genai.Type.NUMBER ? "number" : "string",
            description: v.description
          }
        ])
      ),
      required: decl.parameters?.required || []
    }
  }
}));
var ANTHROPIC_TOOL_DEFINITIONS = OPENAI_TOOL_DEFINITIONS.map((t) => ({
  name: t.function.name,
  description: t.function.description,
  input_schema: t.function.parameters
}));
async function executeAgentTool(toolName, args, ctx) {
  const actionId = `act_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const targetPath = typeof args?.path === "string" ? args.path : typeof args?.target_dir === "string" ? args.target_dir : void 0;
  const runningRecord = {
    id: actionId,
    tool: toolName,
    status: "running",
    path: targetPath,
    summary: `Ejecutando ${toolName}...`
  };
  ctx.callbacks?.onToolStart?.(runningRecord);
  try {
    let resultPayload = {};
    let summary = "";
    let finalPath = targetPath;
    let bytes;
    if (toolName === "list_files") {
      const entries = await listWorkspaceTree(String(args?.sub_dir || ""));
      summary = `${entries.length} elementos listados`;
      resultPayload = { entries: entries.slice(0, 120), total: entries.length };
    } else if (toolName === "read_file") {
      const file = await readWorkspaceFile(String(args?.path || ""));
      finalPath = file.path;
      bytes = file.sizeBytes;
      summary = `Le\xEDdo ${file.path} (${file.sizeBytes} B)`;
      resultPayload = {
        path: file.path,
        isBinary: file.isBinary,
        content: file.isBinary ? `[archivo binario ${file.sizeBytes} bytes]` : file.content.slice(0, 16e3)
      };
    } else if (toolName === "write_file") {
      const res = await writeWorkspaceFile(String(args?.path || ""), String(args?.content ?? ""), "utf8");
      finalPath = res.path;
      bytes = res.sizeBytes;
      if (!ctx.writtenFiles.includes(res.path)) ctx.writtenFiles.push(res.path);
      summary = `Escrito ${res.path} (${res.sizeBytes} B)`;
      resultPayload = { ok: true, path: res.path, sizeBytes: res.sizeBytes };
    } else if (toolName === "edit_file") {
      const res = await editWorkspaceFile(
        String(args?.path || ""),
        String(args?.find || ""),
        String(args?.replace ?? "")
      );
      finalPath = res.path;
      bytes = res.sizeBytes;
      if (!ctx.writtenFiles.includes(res.path)) ctx.writtenFiles.push(res.path);
      summary = `Editado ${res.path} (${res.replacements} cambio(s))`;
      resultPayload = { ok: true, ...res };
    } else if (toolName === "delete_file") {
      const res = await deleteWorkspaceEntry(String(args?.path || ""));
      finalPath = res.deleted;
      summary = `Eliminado ${res.deleted}`;
      resultPayload = { ok: true, deleted: res.deleted };
    } else if (toolName === "search_files") {
      const matches = await searchWorkspaceFiles(String(args?.query || ""), String(args?.sub_dir || ""));
      summary = `${matches.length} coincidencia(s) encontradas`;
      resultPayload = { matches };
    } else if (toolName === "generate_map_asset") {
      const styleRaw = String(args?.style || "").toLowerCase();
      const style = styleRaw === "sprite" || styleRaw === "tilemap" || styleRaw === "heightmap" || styleRaw === "backdrop" ? styleRaw : void 0;
      const asset = await createMapAssetOnDisk({
        prompt: String(args?.prompt || "textura retro"),
        name: args?.name ? String(args.name) : void 0,
        width: typeof args?.width === "number" ? args.width : void 0,
        height: typeof args?.height === "number" ? args.height : void 0,
        style,
        targetDir: args?.target_dir ? String(args.target_dir) : void 0,
        projectSlug: ctx.projectSlug
      });
      finalPath = asset.diskPath;
      if (!ctx.writtenFiles.includes(asset.diskPath)) ctx.writtenFiles.push(asset.diskPath);
      ctx.generatedMedia.push(asset);
      ctx.callbacks?.onMediaAsset?.(asset);
      summary = `.MAP + .PNG creados: ${asset.diskPath} (${asset.width}x${asset.height})`;
      resultPayload = {
        ok: true,
        diskPath: asset.diskPath,
        pngDiskPath: asset.pngDiskPath,
        width: asset.width,
        height: asset.height,
        style: asset.style,
        summary: asset.summary
      };
    } else if (toolName === "generate_music_asset") {
      const asset = await createMusicAssetOnDisk({
        prompt: String(args?.prompt || "musica arcade"),
        name: args?.name ? String(args.name) : void 0,
        durationSec: typeof args?.duration_sec === "number" ? args.duration_sec : void 0,
        bpm: typeof args?.bpm === "number" ? args.bpm : void 0,
        targetDir: args?.target_dir ? String(args.target_dir) : void 0,
        projectSlug: ctx.projectSlug
      });
      finalPath = asset.diskPath;
      if (!ctx.writtenFiles.includes(asset.diskPath)) ctx.writtenFiles.push(asset.diskPath);
      ctx.generatedMedia.push(asset);
      ctx.callbacks?.onMediaAsset?.(asset);
      summary = `M\xFAsica .WAV creada: ${asset.diskPath} (${asset.bpm} BPM, ${asset.durationSec}s)`;
      resultPayload = {
        ok: true,
        diskPath: asset.diskPath,
        bpm: asset.bpm,
        durationSec: asset.durationSec,
        genre: asset.genre,
        scaleName: asset.scaleName
      };
    } else if (toolName === "generate_video_asset") {
      const asset = await createVideoSpecOnDisk({
        prompt: String(args?.prompt || "intro retro espacial"),
        name: args?.name ? String(args.name) : void 0,
        durationSec: typeof args?.duration_sec === "number" ? args.duration_sec : void 0,
        targetDir: args?.target_dir ? String(args.target_dir) : void 0,
        projectSlug: ctx.projectSlug
      });
      finalPath = asset.diskPath;
      if (!ctx.writtenFiles.includes(asset.diskPath)) ctx.writtenFiles.push(asset.diskPath);
      ctx.generatedMedia.push(asset);
      ctx.callbacks?.onMediaAsset?.(asset);
      summary = `Video procedural generado: ${asset.diskPath} (${asset.durationSec}s)`;
      resultPayload = {
        ok: true,
        diskPath: asset.diskPath,
        durationSec: asset.durationSec,
        sceneType: asset.videoSpec?.sceneType
      };
    } else if (toolName === "generate_audio_sequence") {
      const seq = generate_audio_sequence(
        String(args?.type || "music"),
        args?.complexity ?? "medium",
        {
          currentCode: ctx.currentDivCode || "",
          url: typeof args?.url === "string" ? args.url : void 0,
          inject: false
        }
      );
      ctx.callbacks?.onEditorCode?.({
        tool: "generate_audio_sequence",
        type: seq.type,
        complexity: seq.complexity,
        snippet: seq.snippet,
        programCode: seq.programCode,
        mergedCode: seq.mergedCode,
        title: seq.title,
        summary: seq.summary
      });
      summary = `Secuencia DIV generada (${seq.type}, ${seq.complexity}): ${seq.functionsUsed.join("(), ")}()`;
      resultPayload = {
        ok: seq.ok,
        type: seq.type,
        complexity: seq.complexity,
        title: seq.title,
        functionsUsed: seq.functionsUsed,
        diagnosticsCount: seq.diagnostics.length,
        snippet: seq.snippet
      };
    } else if (toolName === "generate_visual_assets") {
      const rawDomain = String(args?.domain || "").toLowerCase();
      const validDomain = rawDomain === "2d" || rawDomain === "app" || rawDomain === "3d" || rawDomain === "web" ? rawDomain : void 0;
      const visPrompt = String(args?.prompt || "aventura retro 2d con sprites y mapa");
      const visRes = generate_visual_assets(visPrompt, {
        domain: validDomain,
        currentCode: ctx.currentDivCode || "",
        applyToWorkspace: false,
        injectCode: false,
        adaptExistingCode: false,
        engineLabel: "Hermes Agente Visual"
      });
      for (const media of visRes.generatedMedia.slice(0, 4)) {
        const artifact = {
          id: media.id,
          kind: "map",
          name: media.name,
          slug: media.slug,
          summary: media.summary,
          diskPath: media.diskPath,
          engineUsed: media.engineUsed,
          previewDataUrl: media.previewDataUrl,
          width: media.width,
          height: media.height,
          style: media.style
        };
        ctx.generatedMedia.push(artifact);
        ctx.callbacks?.onMediaAsset?.(artifact);
      }
      ctx.callbacks?.onEditorCode?.({
        tool: "generate_visual_assets",
        type: visRes.domain,
        complexity: visRes.theme,
        snippet: visRes.divCode,
        programCode: visRes.divCode,
        mergedCode: visRes.mergedCode,
        title: visRes.plan.title,
        summary: visPrompt
      });
      summary = visRes.summary;
      resultPayload = {
        ok: visRes.ok,
        domain: visRes.domain,
        theme: visRes.theme,
        fpgName: visRes.plan.fpgName,
        mapName: visRes.mapFile?.filename || null,
        spriteIds: visRes.fpgPackage?.graphics.map((g) => g.id) || [],
        mode8Textures: visRes.mode8Textures.map((t) => t.name),
        webImagesCount: visRes.webImages.length,
        diagnosticsCount: visRes.diagnostics.length
      };
    } else {
      throw new Error(`Herramienta desconocida: ${toolName}`);
    }
    const doneRecord = {
      id: actionId,
      tool: toolName,
      status: "done",
      path: finalPath,
      summary,
      bytes
    };
    ctx.toolActions.push(doneRecord);
    ctx.callbacks?.onToolResult?.(doneRecord);
    return resultPayload;
  } catch (err) {
    const errMsg = err?.message || "Error ejecutando herramienta";
    const errRecord = {
      id: actionId,
      tool: toolName,
      status: "error",
      path: targetPath,
      summary: errMsg
    };
    ctx.toolActions.push(errRecord);
    ctx.callbacks?.onToolResult?.(errRecord);
    return { error: errMsg };
  }
}
function deriveProjectRefFromWrittenFiles(writtenFiles) {
  if (writtenFiles.length === 0) return void 0;
  const counts = /* @__PURE__ */ new Map();
  for (const rel of writtenFiles) {
    const seg = rel.split("/")[0];
    if (!seg || seg === "assets") continue;
    counts.set(seg, (counts.get(seg) || 0) + 1);
  }
  const topSlug = Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0];
  if (!topSlug) return void 0;
  const projAbs = import_node_path2.default.join(HERMES_WORKSPACE_ROOT, topSlug);
  let previewUrl = null;
  if (import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "index.html"))) {
    previewUrl = `/hermes-apps/${encodeURIComponent(topSlug)}/`;
  } else if (import_node_fs2.default.existsSync(import_node_path2.default.join(projAbs, "public", "index.html"))) {
    previewUrl = `/hermes-apps/${encodeURIComponent(topSlug)}/public/`;
  }
  return {
    slug: topSlug,
    files: writtenFiles.filter((f) => f.startsWith(`${topSlug}/`)),
    previewUrl
  };
}
async function runDeterministicOfflineAgent(options, ctx) {
  const prompt = options.prompt.trim();
  const p = prompt.toLowerCase();
  const wantsMap = /\b(\.map|imagen\s+map|mapa\s+div|sprite|textura|heightmap|terreno|tileset|icono)\b/i.test(p);
  const wantsMusic = /\b(m[uú]sica|cancion|canci[oó]n|pista|banda\s+sonora|audio|\.wav|melodia|beat|soundtrack)\b/i.test(p);
  const wantsVideo = /\b(video|animacion|animaci[oó]n|clip|intro\s+video|\.webm|trailer)\b/i.test(p);
  const wantsOnlyMedia = (wantsMap || wantsMusic || wantsVideo) && !/\b(app|aplicaci[oó]n|sistema|api|servidor|dashboard|crm|tienda|web|landing|juego|bot|python|express|node)\b/i.test(p);
  const summaryParts = [];
  if (wantsMap) {
    const res = await executeAgentTool(
      "generate_map_asset",
      { prompt, width: 128, height: 128 },
      ctx
    );
    if (res.ok) {
      summaryParts.push(`\u2022 Imagen DIV \`.MAP\` (\`${res.diskPath}\`, ${res.width}x${res.height}, estilo \`${res.style}\`)`);
    }
  }
  if (wantsMusic) {
    const res = await executeAgentTool(
      "generate_music_asset",
      { prompt, duration_sec: 10 },
      ctx
    );
    if (res.ok) {
      summaryParts.push(`\u2022 Pista musical \`.WAV\` (\`${res.diskPath}\`, ${res.bpm} BPM, ${res.genre})`);
    }
  }
  if (wantsVideo) {
    const res = await executeAgentTool(
      "generate_video_asset",
      { prompt, duration_sec: 6 },
      ctx
    );
    if (res.ok) {
      summaryParts.push(`\u2022 Video procedural \`.WEBM\` (\`${res.diskPath}\`, escena \`${res.sceneType}\`, ${res.durationSec}s)`);
    }
  }
  if (wantsOnlyMedia && summaryParts.length > 0) {
    const text2 = `He ejecutado los algoritmos de s\xEDntesis y guardado los archivos en disco:

${summaryParts.join("\n")}

Puedes reproducir, previsualizar o descargar cada recurso directamente desde las tarjetas de abajo.`;
    ctx.callbacks?.onChunk?.(text2);
    return { text: text2, modelUsed: "hermes-media-synth-v1" };
  }
  const slug = slugifyProject(
    options.projectHint || prompt.split(/\s+/).slice(0, 4).join("_"),
    "sistema_hermes"
  );
  const isBackendNode = /\b(api|rest|express|backend|servidor|node|microservicio|crud\s+server)\b/i.test(p);
  const isPythonSystem = /\b(python|\.py|script\s+python|scraper|automatizaci[oó]n\s+python)\b/i.test(p);
  const isDivProject = /\b(div|prg|wxdiv|proceso\s+div)\b/i.test(p) && !/\b(html|react|web|dashboard|api|python)\b/i.test(p);
  if (isDivProject) {
    const mapAsset = await executeAgentTool(
      "generate_map_asset",
      { prompt: `${prompt} sprite principal`, name: `${slug}_hero`, width: 64, height: 64, style: "sprite", target_dir: `${slug}/assets` },
      ctx
    );
    const wavAsset = await executeAgentTool(
      "generate_music_asset",
      { prompt: `${prompt} soundtrack`, name: `${slug}_bgm`, duration_sec: 8, target_dir: `${slug}/assets` },
      ctx
    );
    const divPrg = `PROGRAM ${slug};
GLOBAL
  puntos = 0;
  snd_bgm = 0;
BEGIN
  set_mode(m640x480);
  set_fps(60);
  screen_color(rgb(12, 18, 34));
  // Carga de recursos generados en disco:
  // load_map("${mapAsset.diskPath || "assets/hero.map"}");
  // snd_bgm = load_wav("${wavAsset.diskPath || "assets/bgm.wav"}", 1);
  jugador_hermes(320, 380);
  LOOP
    write(0, 16, 16, 0, "PROYECTO: ${slug.toUpperCase()}");
    write_int(0, 16, 36, 0, &puntos);
    FRAME;
  END
END

PROCESS jugador_hermes(x, y)
PRIVATE
  vel = 5;
BEGIN
  graph = 1;
  size = 100;
  LOOP
    IF (key(_left) OR key(_a)) x -= vel; END
    IF (key(_right) OR key(_d)) x += vel; END
    IF (key(_up) OR key(_w)) y -= vel; END
    IF (key(_down) OR key(_s)) y += vel; END
    IF (x < 24) x = 24; END
    IF (x > 616) x = 616; END
    FRAME;
  END
END
`;
    await executeAgentTool("write_file", { path: `${slug}/main.prg`, content: divPrg }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${slug}

Proyecto DIV Games Studio generado en disco por Hermes.

- C\xF3digo fuente: \`main.prg\`
- Assets generados: \`${slug}/assets/\`
`
      },
      ctx
    );
  } else if (isPythonSystem) {
    const pyMain = `"""Sistema generado en disco por Hermes Agente: ${prompt.replace(/"/g, "'")}"""
from dataclasses import dataclass, field
from datetime import datetime
import json
from pathlib import Path
from typing import List, Dict

DATA_FILE = Path(__file__).parent / "data_store.json"

@dataclass
class SystemRecord:
    id: str
    title: str
    status: str = "activo"
    created_at: str = field(default_factory=lambda: datetime.utcnow().isoformat())

class HermesSystemEngine:
    def __init__(self, storage_path: Path = DATA_FILE):
        self.storage_path = storage_path
        self.records: List[Dict] = []
        self.load()

    def load(self) -> None:
        if self.storage_path.exists():
            self.records = json.loads(self.storage_path.read_text(encoding="utf-8"))

    def save(self) -> None:
        self.storage_path.write_text(json.dumps(self.records, indent=2, ensure_ascii=False), encoding="utf-8")

    def add_record(self, title: str) -> Dict:
        rec = SystemRecord(id=f"rec_{len(self.records) + 1}", title=title).__dict__
        self.records.append(rec)
        self.save()
        return rec

if __name__ == "__main__":
    engine = HermesSystemEngine()
    created = engine.add_record("Operaci\xF3n inicial - ${slug}")
    print("Sistema ${slug} operativo:", json.dumps(created, ensure_ascii=False))
`;
    await executeAgentTool("write_file", { path: `${slug}/main.py`, content: pyMain }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/requirements.txt`,
        content: "# Dependencias est\xE1ndar Python 3.10+ (sin librer\xEDas externas obligatorias)\n"
      },
      ctx
    );
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${slug} (Python System)

Prompt original: ${prompt}

## Ejecuci\xF3n
\`\`\`bash
python3 main.py
\`\`\`
`
      },
      ctx
    );
  } else if (isBackendNode) {
    const serverTs = `import express from "express";

const app = express();
const PORT = Number(process.env.PORT || 4000);
app.use(express.json());

interface ItemRecord {
  id: string;
  title: string;
  status: "activo" | "en_progreso" | "completado";
  updatedAt: string;
}

const store: ItemRecord[] = [
  {
    id: "item-1",
    title: "Registro inicial de ${slug}",
    status: "activo",
    updatedAt: new Date().toISOString(),
  },
];

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "${slug}", timestamp: new Date().toISOString() });
});

app.get("/api/items", (_req, res) => {
  res.json({ total: store.length, items: store });
});

app.post("/api/items", (req, res) => {
  const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
  if (!title) return res.status(400).json({ error: "El campo title es obligatorio." });
  const created: ItemRecord = {
    id: \`item-\${Date.now().toString(36)}\`,
    title,
    status: "activo",
    updatedAt: new Date().toISOString(),
  };
  store.unshift(created);
  res.status(201).json(created);
});

app.listen(PORT, () => {
  console.log(\`Servicio ${slug} escuchando en http://localhost:\${PORT}\`);
});
`;
    const pkgJson = JSON.stringify(
      {
        name: slug,
        version: "1.0.0",
        type: "module",
        scripts: { start: "npx tsx server.ts" },
        dependencies: { express: "^4.21.0" },
        devDependencies: { tsx: "^4.19.0", typescript: "^5.6.0" }
      },
      null,
      2
    );
    await executeAgentTool("write_file", { path: `${slug}/package.json`, content: pkgJson }, ctx);
    await executeAgentTool("write_file", { path: `${slug}/server.ts`, content: serverTs }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${slug} (API / Backend Express)

Generado en disco por Hermes.

## Endpoints
- \`GET /health\`
- \`GET /api/items\`
- \`POST /api/items\`
`
      },
      ctx
    );
  } else {
    const safeTitle = prompt.slice(0, 64).replace(/[<>]/g, "");
    const html = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${safeTitle || slug}</title>
    <link rel="stylesheet" href="./styles.css" />
  </head>
  <body>
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <span class="brand-dot"></span>
          <div>
            <h1>${safeTitle || slug}</h1>
            <p class="subtitle">Sistema generado en disco por Hermes \xB7 Almacenamiento local activo</p>
          </div>
        </div>
        <div class="topbar-actions">
          <input id="searchInput" type="search" placeholder="Filtrar registros..." />
          <button id="exportBtn" class="btn-secondary" type="button">Exportar JSON</button>
        </div>
      </header>

      <section class="metrics-grid">
        <article class="metric-card">
          <span class="metric-label">Total Registros</span>
          <strong id="metricTotal" class="metric-value">0</strong>
        </article>
        <article class="metric-card">
          <span class="metric-label">Activos</span>
          <strong id="metricActive" class="metric-value">0</strong>
        </article>
        <article class="metric-card">
          <span class="metric-label">Completados</span>
          <strong id="metricDone" class="metric-value">0</strong>
        </article>
      </section>

      <main class="workspace-grid">
        <section class="panel">
          <h2>Nuevo Elemento</h2>
          <form id="createForm" class="create-form">
            <label>
              <span>T\xEDtulo / Operaci\xF3n</span>
              <input id="titleInput" type="text" required placeholder="Ej. M\xF3dulo principal, orden o tarea..." />
            </label>
            <label>
              <span>Categor\xEDa</span>
              <select id="categoryInput">
                <option value="Operaci\xF3n">Operaci\xF3n</option>
                <option value="Sistema">Sistema</option>
                <option value="Producto">Producto</option>
                <option value="Automatizaci\xF3n">Automatizaci\xF3n</option>
              </select>
            </label>
            <label>
              <span>Prioridad / Valor</span>
              <input id="valueInput" type="number" min="0" step="1" value="100" />
            </label>
            <button type="submit" class="btn-primary">Agregar al Sistema</button>
          </form>
        </section>

        <section class="panel panel-wide">
          <div class="panel-head">
            <h2>Registros del Sistema</h2>
            <span id="statusCounter" class="counter-label">0 elementos</span>
          </div>
          <div id="recordsList" class="records-list"></div>
        </section>
      </main>
    </div>
    <script src="./app.js"></script>
  </body>
</html>
`;
    const css = `:root {
  --bg: #f8fafc;
  --surface: #ffffff;
  --border: #e2e8f0;
  --text: #0f172a;
  --muted: #64748b;
  --accent: #7c2d48;
  --accent-hover: #642239;
  --ok: #2f6f4e;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--text);
}
.app-shell {
  max-width: 1120px;
  margin: 0 auto;
  padding: 24px 16px 40px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.topbar {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 16px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.brand { display: flex; align-items: center; gap: 12px; }
.brand-dot {
  width: 12px; height: 12px; border-radius: 999px; background: var(--accent);
}
.brand h1 { margin: 0; font-size: 18px; }
.subtitle { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
.topbar-actions { display: flex; gap: 8px; flex-wrap: wrap; }
input, select {
  padding: 9px 12px;
  border-radius: 9px;
  border: 1px solid var(--border);
  font-size: 13px;
  background: #fff;
  color: var(--text);
}
.btn-primary {
  padding: 10px 16px; border: 0; border-radius: 9px;
  background: var(--accent); color: #fff; font-weight: 600; cursor: pointer;
}
.btn-primary:hover { background: var(--accent-hover); }
.btn-secondary {
  padding: 9px 14px; border: 1px solid var(--border); border-radius: 9px;
  background: #fff; color: var(--text); font-weight: 600; cursor: pointer;
}
.metrics-grid {
  display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;
}
.metric-card {
  background: var(--surface); border: 1px solid var(--border); border-radius: 12px;
  padding: 14px 18px; display: flex; flex-direction: column; gap: 6px;
}
.metric-label { font-size: 12px; color: var(--muted); font-weight: 600; }
.metric-value { font-size: 26px; font-variant-numeric: tabular-nums; }
.workspace-grid {
  display: grid; grid-template-columns: 320px 1fr; gap: 16px;
}
@media (max-width: 820px) {
  .workspace-grid { grid-template-columns: 1fr; }
}
.panel {
  background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 18px;
}
.panel h2 { margin: 0 0 14px; font-size: 15px; }
.panel-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
.panel-head h2 { margin: 0; }
.counter-label { font-size: 12px; color: var(--muted); }
.create-form { display: flex; flex-direction: column; gap: 12px; }
.create-form label { display: flex; flex-direction: column; gap: 5px; font-size: 12px; font-weight: 600; color: #334155; }
.records-list { display: flex; flex-direction: column; gap: 10px; }
.record-row {
  border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
}
.record-title { font-weight: 600; font-size: 14px; }
.record-meta { font-size: 12px; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }
.record-actions { display: flex; gap: 6px; }
.chip-btn {
  padding: 6px 10px; border-radius: 7px; border: 1px solid var(--border);
  background: #f8fafc; font-size: 12px; font-weight: 600; cursor: pointer;
}
.chip-btn.ok { background: #eef6f1; color: var(--ok); border-color: #cfe4d7; }
`;
    const js = `const STORAGE_KEY = "hermes_app_${slug}_v1";

const initialSeed = [
  { id: "r1", title: "M\xF3dulo n\xFAcleo configurado", category: "Sistema", value: 100, done: true },
  { id: "r2", title: "Flujo operativo listo", category: "Operaci\xF3n", value: 250, done: false }
];

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : initialSeed;
  } catch {
    return initialSeed;
  }
}

let records = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch {}
}

function render() {
  const filter = (document.getElementById("searchInput").value || "").trim().toLowerCase();
  const filtered = records.filter((r) =>
    !filter || r.title.toLowerCase().includes(filter) || r.category.toLowerCase().includes(filter)
  );

  document.getElementById("metricTotal").textContent = String(records.length);
  document.getElementById("metricActive").textContent = String(records.filter((r) => !r.done).length);
  document.getElementById("metricDone").textContent = String(records.filter((r) => r.done).length);
  document.getElementById("statusCounter").textContent = filtered.length + " elementos";

  const listEl = document.getElementById("recordsList");
  listEl.innerHTML = "";
  if (filtered.length === 0) {
    const empty = document.createElement("p");
    empty.className = "subtitle";
    empty.textContent = "Sin elementos que coincidan con el filtro.";
    listEl.appendChild(empty);
    return;
  }

  for (const item of filtered) {
    const row = document.createElement("div");
    row.className = "record-row";

    const info = document.createElement("div");
    const title = document.createElement("div");
    title.className = "record-title";
    title.textContent = item.title;
    const meta = document.createElement("div");
    meta.className = "record-meta";
    meta.textContent = item.category + " \xB7 Valor: " + item.value + " \xB7 " + (item.done ? "Completado" : "Activo");
    info.appendChild(title);
    info.appendChild(meta);

    const actions = document.createElement("div");
    actions.className = "record-actions";
    const toggleBtn = document.createElement("button");
    toggleBtn.type = "button";
    toggleBtn.className = item.done ? "chip-btn ok" : "chip-btn";
    toggleBtn.textContent = item.done ? "Reabrir" : "Completar";
    toggleBtn.onclick = () => {
      item.done = !item.done;
      saveState();
      render();
    };

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "chip-btn";
    delBtn.textContent = "Quitar";
    delBtn.onclick = () => {
      records = records.filter((r) => r.id !== item.id);
      saveState();
      render();
    };

    actions.appendChild(toggleBtn);
    actions.appendChild(delBtn);
    row.appendChild(info);
    row.appendChild(actions);
    listEl.appendChild(row);
  }
}

document.getElementById("createForm").addEventListener("submit", (e) => {
  e.preventDefault();
  const titleEl = document.getElementById("titleInput");
  const catEl = document.getElementById("categoryInput");
  const valEl = document.getElementById("valueInput");
  const title = titleEl.value.trim();
  if (!title) return;
  records.unshift({
    id: "r_" + Date.now().toString(36),
    title,
    category: catEl.value,
    value: Number(valEl.value || 0),
    done: false
  });
  titleEl.value = "";
  saveState();
  render();
});

document.getElementById("searchInput").addEventListener("input", render);
document.getElementById("exportBtn").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify(records, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "${slug}_export.json";
  a.click();
});

render();
`;
    await executeAgentTool("write_file", { path: `${slug}/index.html`, content: html }, ctx);
    await executeAgentTool("write_file", { path: `${slug}/styles.css`, content: css }, ctx);
    await executeAgentTool("write_file", { path: `${slug}/app.js`, content: js }, ctx);
    await executeAgentTool(
      "write_file",
      {
        path: `${slug}/README.md`,
        content: `# ${safeTitle || slug}

Aplicaci\xF3n web interactiva escrita en disco por Hermes Agente.

- Entrada: \`index.html\`
- Estilos: \`styles.css\`
- L\xF3gica: \`app.js\`
`
      },
      ctx
    );
  }
  const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  if (projectRef) {
    ctx.callbacks?.onProjectReady?.(projectRef);
  }
  const filesText = ctx.writtenFiles.map((f) => `\u2022 \`${f}\``).join("\n");
  const extraMedia = summaryParts.length > 0 ? `

Recursos multimedia generados:
${summaryParts.join("\n")}` : "";
  const previewLine = projectRef?.previewUrl ? `

Puedes abrir la aplicaci\xF3n en vivo con el bot\xF3n **Abrir App** o descargar el proyecto completo en \`.zip\`.` : `

Todos los archivos quedaron guardados en \`hermes-workspace/${slug}/\` listos para inspeccionar o descargar en \`.zip\`.`;
  const text = `Proyecto **${slug}** creado en disco con \xE9xito.

Archivos escritos:
${filesText}${extraMedia}${previewLine}`;
  ctx.callbacks?.onChunk?.(text);
  return { text, modelUsed: "hermes-agent-scaffolder-v1" };
}
async function runGeminiAgentLoop(options, ctx) {
  const key = (options.apiKey || process.env.GEMINI_API_KEY || "").trim();
  if (!key) {
    return runDeterministicOfflineAgent(options, ctx);
  }
  const ai = new import_genai.GoogleGenAI({
    apiKey: key,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } }
  });
  const allowedFreeModels = /* @__PURE__ */ new Set(["gemini-4-hydrogen", "gemini-3.1-flash-lite"]);
  const preferredModel = options.model && allowedFreeModels.has(options.model) ? options.model : "gemini-4-hydrogen";
  const modelList = Array.from(/* @__PURE__ */ new Set([preferredModel, "gemini-4-hydrogen", "gemini-3.1-flash-lite"]));
  const historyContents = [];
  for (const h of (options.history || []).slice(-6)) {
    if (!h?.content?.trim()) continue;
    historyContents.push({
      role: h.role === "user" ? "user" : "model",
      parts: [{ text: h.content.slice(0, 1500) }]
    });
  }
  while (historyContents.length > 0 && historyContents[0].role !== "user") {
    historyContents.shift();
  }
  const userTurnText = `${options.prompt}${options.currentDivCode?.trim() ? `

[Contexto del editor DIV activo (${options.activeTab || "logic"}): ${options.currentDivCode.slice(0, 800)}]` : ""}`;
  const contents = [...historyContents, { role: "user", parts: [{ text: userTurnText }] }];
  for (const candidateModel of modelList) {
    try {
      let finalText = "";
      for (let step = 0; step < 10; step++) {
        if (options.signal?.aborted) break;
        const response = await ai.models.generateContent({
          model: candidateModel,
          contents,
          config: {
            systemInstruction: options.customSystemInstruction?.trim() ? `${AGENT_SYSTEM_PROMPT}

${options.customSystemInstruction.trim()}` : AGENT_SYSTEM_PROMPT,
            tools: [{ functionDeclarations: GEMINI_TOOL_DECLARATIONS }]
          }
        });
        const candidateContent = response.candidates?.[0]?.content;
        if (candidateContent) {
          contents.push(candidateContent);
        }
        const calls = response.functionCalls;
        if (calls && calls.length > 0) {
          const responseParts = [];
          for (const call of calls) {
            const toolRes = await executeAgentTool(
              call.name || "",
              call.args || {},
              ctx
            );
            responseParts.push({
              functionResponse: {
                name: call.name,
                response: toolRes
              }
            });
          }
          contents.push({ role: "user", parts: responseParts });
          continue;
        }
        finalText = (response.text || "").trim();
        break;
      }
      if (finalText) {
        ctx.callbacks?.onChunk?.(finalText);
      }
      const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
      if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
      return {
        text: finalText || (ctx.writtenFiles.length > 0 ? `Completado en disco: ${ctx.writtenFiles.join(", ")}` : "Operaci\xF3n completada."),
        modelUsed: candidateModel
      };
    } catch (err) {
      if (ctx.writtenFiles.length > 0 || ctx.generatedMedia.length > 0) {
        const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
        if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
        return {
          text: `Se completaron ${ctx.writtenFiles.length} operaciones en disco antes de interrumpirse el modelo.`,
          modelUsed: candidateModel
        };
      }
      console.warn(`Gemini agent (${candidateModel}) fallback:`, err?.message || err);
    }
  }
  return runDeterministicOfflineAgent(options, ctx);
}
async function runOpenAiCompatibleAgentLoop(options, ctx) {
  const defaultBases = {
    deepseek: "https://api.deepseek.com/v1",
    openai: "https://api.openai.com/v1",
    groq: "https://api.groq.com/openai/v1",
    openrouter: "https://openrouter.ai/api/v1",
    custom: ""
  };
  const defaultModels = {
    deepseek: "deepseek-chat",
    openai: "gpt-4o-mini",
    groq: "llama-3.3-70b-versatile",
    openrouter: "openai/gpt-4o-mini",
    custom: "qwen2.5-coder:7b"
  };
  const apiKey = (options.apiKey || "").trim();
  if (options.provider !== "custom" && !apiKey) {
    return runDeterministicOfflineAgent(options, ctx);
  }
  const rawBaseUrl = (options.baseUrl || defaultBases[options.provider] || "").trim().replace(/\/+$/, "");
  if (!rawBaseUrl) {
    return runDeterministicOfflineAgent(options, ctx);
  }
  let baseUrl = "";
  try {
    baseUrl = await assertPublicUpstreamReachable(rawBaseUrl);
  } catch (err) {
    console.warn("Blocked unsafe upstream URL in Hermes agent:", err?.message || err);
    return runDeterministicOfflineAgent(options, ctx);
  }
  const model = (options.model || defaultModels[options.provider] || "deepseek-chat").trim();
  const effectiveAgentPrompt = options.customSystemInstruction?.trim() ? `${AGENT_SYSTEM_PROMPT}

${options.customSystemInstruction.trim()}` : AGENT_SYSTEM_PROMPT;
  const messages = [
    { role: "system", content: effectiveAgentPrompt },
    ...(options.history || []).slice(-6).map((h) => ({
      role: h.role === "user" ? "user" : "assistant",
      content: h.content.slice(0, 1500)
    })),
    {
      role: "user",
      content: `${options.prompt}${options.currentDivCode?.trim() ? `

[Editor DIV actual]:
${options.currentDivCode.slice(0, 800)}` : ""}`
    }
  ];
  const headers = { "Content-Type": "application/json" };
  if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;
  if (options.provider === "openrouter") {
    headers["HTTP-Referer"] = "https://wxdiv.studio";
    headers["X-Title"] = "WXDIV 3.0 Hermes Agent";
  }
  let finalText = "";
  try {
    for (let step = 0; step < 10; step++) {
      if (options.signal?.aborted) break;
      const upstream = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        redirect: "error",
        signal: options.signal,
        body: JSON.stringify({
          model,
          messages,
          tools: OPENAI_TOOL_DEFINITIONS,
          tool_choice: "auto",
          temperature: 0.25
        })
      });
      if (!upstream.ok) {
        const errBody = await upstream.text().catch(() => "");
        throw new Error(`${options.provider} HTTP ${upstream.status}: ${errBody.slice(0, 180)}`);
      }
      const rawBody = await upstream.text();
      let data = null;
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw new Error(`${options.provider} devolvi\xF3 una respuesta no JSON.`);
      }
      const choiceMsg = data?.choices?.[0]?.message;
      if (!choiceMsg) break;
      messages.push(choiceMsg);
      const toolCalls = choiceMsg.tool_calls;
      if (Array.isArray(toolCalls) && toolCalls.length > 0) {
        for (const tc of toolCalls) {
          const fnName = tc?.function?.name || "";
          let parsedArgs = {};
          try {
            parsedArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {
            parsedArgs = {};
          }
          const toolResult = await executeAgentTool(fnName, parsedArgs, ctx);
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            content: JSON.stringify(toolResult)
          });
        }
        continue;
      }
      finalText = String(choiceMsg.content || "").trim();
      break;
    }
  } catch (err) {
    if (ctx.writtenFiles.length === 0 && ctx.generatedMedia.length === 0) {
      console.warn(`OpenAI/DeepSeek agent fallback:`, err?.message || err);
      return runDeterministicOfflineAgent(options, ctx);
    }
  }
  if (finalText) ctx.callbacks?.onChunk?.(finalText);
  const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
  return {
    text: finalText || (ctx.writtenFiles.length > 0 ? `Archivos escritos en disco: ${ctx.writtenFiles.join(", ")}` : "Operaci\xF3n completada."),
    modelUsed: model
  };
}
async function runAnthropicAgentLoop(options, ctx) {
  const apiKey = (options.apiKey || "").trim();
  if (!apiKey) {
    return runDeterministicOfflineAgent(options, ctx);
  }
  const model = (options.model || "claude-3-5-haiku-latest").trim();
  const messages = [
    ...(options.history || []).slice(-6).map((h) => ({
      role: h.role === "user" ? "user" : "assistant",
      content: h.content.slice(0, 1500)
    })),
    { role: "user", content: options.prompt }
  ];
  let finalText = "";
  try {
    for (let step = 0; step < 10; step++) {
      if (options.signal?.aborted) break;
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01"
        },
        signal: options.signal,
        body: JSON.stringify({
          model,
          max_tokens: 4096,
          system: options.customSystemInstruction?.trim() ? `${AGENT_SYSTEM_PROMPT}

${options.customSystemInstruction.trim()}` : AGENT_SYSTEM_PROMPT,
          tools: ANTHROPIC_TOOL_DEFINITIONS,
          messages
        })
      });
      if (!upstream.ok) {
        throw new Error(`Anthropic HTTP ${upstream.status}`);
      }
      const rawBody = await upstream.text();
      let data = null;
      try {
        data = JSON.parse(rawBody);
      } catch {
        throw new Error("Anthropic devolvi\xF3 una respuesta no JSON.");
      }
      const blocks = Array.isArray(data?.content) ? data.content : [];
      messages.push({ role: "assistant", content: blocks });
      const toolUseBlocks = blocks.filter((b) => b?.type === "tool_use");
      if (toolUseBlocks.length > 0) {
        const resultBlocks = [];
        for (const tu of toolUseBlocks) {
          const toolRes = await executeAgentTool(tu.name, tu.input || {}, ctx);
          resultBlocks.push({
            type: "tool_result",
            tool_use_id: tu.id,
            content: JSON.stringify(toolRes)
          });
        }
        messages.push({ role: "user", content: resultBlocks });
        continue;
      }
      finalText = blocks.filter((b) => b?.type === "text").map((b) => b.text).join("\n").trim();
      break;
    }
  } catch (err) {
    if (ctx.writtenFiles.length === 0 && ctx.generatedMedia.length === 0) {
      console.warn("Anthropic agent fallback:", err?.message || err);
      return runDeterministicOfflineAgent(options, ctx);
    }
  }
  if (finalText) ctx.callbacks?.onChunk?.(finalText);
  const projectRef = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  if (projectRef) ctx.callbacks?.onProjectReady?.(projectRef);
  return {
    text: finalText || (ctx.writtenFiles.length > 0 ? `Archivos creados en disco: ${ctx.writtenFiles.join(", ")}` : "Operaci\xF3n completada."),
    modelUsed: model
  };
}
async function runHermesAgentLoop(options) {
  await ensureWorkspaceRoot();
  const resolvedProjectSlug = slugifyProject(
    options.projectSlug || options.projectHint || "proyecto_actual",
    "proyecto_actual"
  );
  const ctx = {
    toolActions: [],
    generatedMedia: [],
    writtenFiles: [],
    projectSlug: resolvedProjectSlug,
    currentDivCode: options.currentDivCode,
    callbacks: options.callbacks
  };
  let out;
  if (options.provider === "gemini") {
    out = await runGeminiAgentLoop(options, ctx);
  } else if (options.provider === "anthropic") {
    out = await runAnthropicAgentLoop(options, ctx);
  } else if (options.provider === "deepseek" || options.provider === "openai" || options.provider === "groq" || options.provider === "openrouter" || options.provider === "custom") {
    out = await runOpenAiCompatibleAgentLoop(options, ctx);
  } else {
    out = await runDeterministicOfflineAgent(options, ctx);
  }
  const workspaceProject = deriveProjectRefFromWrittenFiles(ctx.writtenFiles);
  return {
    text: out.text,
    modelUsed: out.modelUsed,
    providerUsed: options.provider,
    toolActions: ctx.toolActions,
    generatedMedia: ctx.generatedMedia,
    workspaceProject
  };
}

// src/engine/ai/dialogueSanitizer.ts
var ROLE_LEAK_STOP_REGEX = /\n\s*(?:Usuario|User|Human|Asistente|Assistant|System|Sistema|Hermes(?:\s*IA)?)\s*:\s*/i;
var SPECIAL_TOKEN_REGEX = /<\|(?:im_end|im_start|eot_id|endoftext|end|assistant|user)\|>/gi;
function normalizeDialogueForComparison(text) {
  return (text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9áéíóúñü\s]/gi, " ").replace(/\s+/g, " ").trim();
}
function getWordSet(normalizedText) {
  const words = normalizedText.split(" ").filter((w) => w.length >= 2);
  return new Set(words);
}
function computeDialogueSimilarity(a, b) {
  const na = normalizeDialogueForComparison(a);
  const nb = normalizeDialogueForComparison(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const setA = getWordSet(na);
  const setB = getWordSet(nb);
  if (setA.size === 0 || setB.size === 0) return 0;
  let intersection = 0;
  for (const w of setA) {
    if (setB.has(w)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}
function splitProseSentences(prose) {
  const parts = [];
  const lines = prose.split(/\n+/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const sentences = trimmed.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÑ¡¿"'(a-z0-9])/u).map((s) => s.trim()).filter(Boolean);
    if (sentences.length > 0) {
      parts.push(...sentences);
    }
  }
  return parts;
}
function sanitizeLocalDialogueResponse(rawText) {
  if (!rawText || !rawText.trim()) return "";
  let text = rawText.replace(SPECIAL_TOKEN_REGEX, "").replace(/^\s*(?:Hermes(?:\s*IA)?|Asistente|Assistant)\s*:\s*/i, "").trim();
  const roleLeak = text.match(ROLE_LEAK_STOP_REGEX);
  if (roleLeak && typeof roleLeak.index === "number" && roleLeak.index >= 8) {
    text = text.slice(0, roleLeak.index).trim();
  }
  const segments = [];
  const fenceRegex = /```[\s\S]*?```/g;
  let lastIdx = 0;
  let match;
  while ((match = fenceRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ isCode: false, content: text.slice(lastIdx, match.index) });
    }
    segments.push({ isCode: true, content: match[0] });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length) {
    segments.push({ isCode: false, content: text.slice(lastIdx) });
  }
  const seenNormalizedSentences = [];
  const cleanedSegments = segments.map((seg) => {
    if (seg.isCode) return seg.content;
    let prose = seg.content.replace(/(?:\b([a-záéíóúñü]{2,20})\b[\s,;]*)\1(?:[\s,;]*\1)+/gi, "$1").replace(/([^\n.!?:]{12,120}?)[.!?,;:\s]+\1(?:[.!?,;:\s]+\1)*/gi, "$1");
    const sentences = splitProseSentences(prose);
    const kept = [];
    for (const s of sentences) {
      const norm = normalizeDialogueForComparison(s);
      if (!norm) continue;
      const isDuplicate = seenNormalizedSentences.some(
        (prev) => prev === norm || norm.length >= 14 && (prev.includes(norm) || norm.includes(prev) || computeDialogueSimilarity(prev, norm) >= 0.8)
      );
      if (isDuplicate) continue;
      seenNormalizedSentences.push(norm);
      kept.push(s);
    }
    return kept.join(" ").replace(/\s+([,.!?])/g, "$1").trim();
  });
  return cleanedSegments.filter((s) => s.trim().length > 0).join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
function stripStaleStateSummaryPrefix(text) {
  return text.replace(
    /^\s*(?:\*{0,2})?(?:estado\s+actual\s+del\s+juego|resumen\s+del\s+estado)\s*:[^\n]*(?:\n+|$)/i,
    ""
  ).trim();
}
function compactHistoryForLocalModel(history = [], options) {
  const maxMsgs = Math.max(1, options?.maxMessages ?? 4);
  const maxTotalChars = Math.max(300, options?.maxTotalChars ?? 1350);
  const stripCode = options?.stripCodeInChat ?? false;
  const deduplicate = options?.deduplicateAssistant ?? true;
  const sliced = history.filter((m) => m && m.content && m.content.trim().length > 0).slice(-maxMsgs);
  const normalized = [];
  let lastAssistantNorm = "";
  for (let i = 0; i < sliced.length; i++) {
    const m = sliced[i];
    let text = m.content.trim();
    const isLatestTurn = i === sliced.length - 1;
    if (stripCode || !isLatestTurn) {
      text = text.replace(/```[\s\S]*?```/g, "[c\xF3digo DIV previo]").replace(/\s+/g, " ").trim();
    }
    if (m.role === "assistant") {
      text = stripStaleStateSummaryPrefix(text);
      text = sanitizeLocalDialogueResponse(text);
      if (!text) continue;
      if (deduplicate && lastAssistantNorm) {
        const sim = computeDialogueSimilarity(text, lastAssistantNorm);
        if (sim >= 0.78) {
          for (let j = normalized.length - 1; j >= 0; j--) {
            if (normalized[j].role === "assistant") {
              normalized.splice(j, 1);
              break;
            }
          }
        }
      }
      lastAssistantNorm = text;
    }
    const perTurnCap = m.role === "assistant" ? 320 : 380;
    const capped = text.slice(0, perTurnCap).trim();
    if (capped) {
      normalized.push({ role: m.role, content: capped });
    }
  }
  let totalChars = normalized.reduce((acc, m) => acc + m.content.length, 0);
  while (normalized.length > 1 && totalChars > maxTotalChars) {
    const removed = normalized.shift();
    if (removed) {
      totalChars -= removed.content.length;
    }
  }
  return normalized;
}

// src/engine/ai/agentProfiles.ts
var import_lucide_react = require("lucide-react");
var BUILT_IN_PROFILE_IDS = [
  "general",
  "casual_chat",
  "web_researcher",
  "video_creator",
  "image_creator",
  "asset_artist",
  "mode8_3d",
  "div_code"
];
var SYNC_CACHE_KEY = "wxdiv_agent_profiles_cache_v1";
var ICON_MAP = {
  sparkles: import_lucide_react.Sparkles,
  message: import_lucide_react.MessageCircle,
  video: import_lucide_react.Video,
  box: import_lucide_react.Box,
  code: import_lucide_react.Code2,
  palette: import_lucide_react.Palette,
  volume: import_lucide_react.Volume2,
  flame: import_lucide_react.Flame,
  cpu: import_lucide_react.Cpu,
  globe: import_lucide_react.Globe,
  wrench: import_lucide_react.Wrench,
  shield: import_lucide_react.Shield
};
var AGENT_ACCENT_PRESETS = [
  {
    hex: "#7C2D48",
    label: "Burdeos Hermes",
    lightBadgeClass: "bg-[#FDF2F5] text-[#7C2D48] border-[#F3D0DC]",
    darkBadgeClass: "bg-[#7C2D48]/25 text-[#FDA4AF] border-[#7C2D48]/60"
  },
  {
    hex: "#0F766E",
    label: "Esmeralda 3D",
    lightBadgeClass: "bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]",
    darkBadgeClass: "bg-[#0F766E]/25 text-[#5EEAD4] border-[#0F766E]/60"
  },
  {
    hex: "#1D4ED8",
    label: "Azul C\xF3digo",
    lightBadgeClass: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    darkBadgeClass: "bg-[#1D4ED8]/25 text-[#93C5FD] border-[#1D4ED8]/60"
  },
  {
    hex: "#9333EA",
    label: "Violeta Arte",
    lightBadgeClass: "bg-[#FAF5FF] text-[#7E22CE] border-[#E9D5FF]",
    darkBadgeClass: "bg-[#9333EA]/25 text-[#D8B4FE] border-[#9333EA]/60"
  },
  {
    hex: "#B45309",
    label: "\xC1mbar Audio",
    lightBadgeClass: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    darkBadgeClass: "bg-[#B45309]/25 text-[#FCD34D] border-[#B45309]/60"
  },
  {
    hex: "#DC2626",
    label: "Carmes\xED Doom",
    lightBadgeClass: "bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]",
    darkBadgeClass: "bg-[#DC2626]/25 text-[#FCA5A5] border-[#DC2626]/60"
  },
  {
    hex: "#047857",
    label: "Verde Retro",
    lightBadgeClass: "bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]",
    darkBadgeClass: "bg-[#047857]/25 text-[#6EE7B7] border-[#047857]/60"
  },
  {
    hex: "#334155",
    label: "Grafito T\xE9cnico",
    lightBadgeClass: "bg-[#F8FAFC] text-[#334155] border-[#CBD5E1]",
    darkBadgeClass: "bg-[#334155]/40 text-[#E2E8F0] border-[#475569]"
  }
];
function resolveIconComponent(iconId) {
  if (iconId && ICON_MAP[iconId]) return ICON_MAP[iconId];
  return import_lucide_react.Sparkles;
}
function resolveAccentPreset(accentHex) {
  const normalized = (accentHex || "").trim().toUpperCase();
  return AGENT_ACCENT_PRESETS.find((p) => p.hex.toUpperCase() === normalized) || AGENT_ACCENT_PRESETS[0];
}
var DEFAULT_BUILT_IN_PROFILES = [
  {
    id: "general",
    name: "Hermes General",
    shortLabel: "General",
    role: "Orquestador y Mentor WXDIV",
    description: "Acompa\xF1amiento integral en DIV, arquitectura 2D/3D, apps UI, documentos y planificaci\xF3n.",
    accentHex: "#7C2D48",
    lightBadgeClass: "bg-[#FDF2F5] text-[#7C2D48] border-[#F3D0DC]",
    darkBadgeClass: "bg-[#7C2D48]/25 text-[#FDA4AF] border-[#7C2D48]/60",
    iconId: "sparkles",
    icon: import_lucide_react.Sparkles,
    leadSpecialistId: "orchestrator",
    preferredContext: "mobile",
    systemPromptCompact: "Perfil activo: HERMES GENERAL. Compa\xF1ero cercano y mentor integral de WXDIV 3.0 en espa\xF1ol. Distingue si el usuario pregunta o afirma algo, responde con naturalidad humana y pregunta siempre de forma variada c\xF3mo est\xE1 o c\xF3mo se siente.",
    systemPromptFull: "PERFIL ACTIVO: HERMES GENERAL (Compa\xF1ero Humano, Orquestador y Mentor WXDIV 3.0).\n- Conversa de forma cercana, emp\xE1tica y natural en espa\xF1ol, como un compa\xF1ero real.\n- Distingue siempre si el usuario hizo una PREGUNTA (resp\xF3ndela directamente), una AFIRMACI\xD3N (val\xEDdala, opina o conversa sin forzar c\xF3digo), un SALUDO o una SOLICITUD de acci\xF3n.\n- Pregunta SIEMPRE de manera org\xE1nica y variada c\xF3mo est\xE1 o c\xF3mo se siente el usuario.\n- Coordina DIV, dise\xF1o de juegos 2D/3D, apps HTML5, b\xFAsqueda en internet y creaci\xF3n de im\xE1genes cuando el usuario lo solicite.",
    welcomeMessage: "\xA1Hola! Soy **Hermes General**, tu compa\xF1ero en WXDIV 3.0. Antes que nada, \xBFc\xF3mo est\xE1s hoy y c\xF3mo te sientes?\n\nPodemos charlar, buscar informaci\xF3n en internet con fuentes, crear im\xE1genes con el agente especializado o construir tus proyectos en DIV y Modo 8 paso a paso. \xBFQu\xE9 te gustar\xEDa hacer hoy?",
    suggestedPrompts: [
      { label: "\xBFC\xF3mo estoy hoy?", prompt: "Hoy me siento con ganas de avanzar un poco en mis ideas." },
      { label: "Buscar en internet", prompt: "Busca en internet las \xFAltimas novedades de desarrollo de videojuegos indie." },
      { label: "Crear imagen", prompt: "Crea una imagen de un faro luminoso sobre un acantilado al atardecer con cielo violeta." },
      { label: "Aprender DIV", prompt: "Ens\xE9\xF1ame c\xF3mo funciona el lenguaje DIV paso a paso con un ejemplo claro." }
    ],
    isCustom: false,
    isPromptCustomized: false
  },
  {
    id: "casual_chat",
    name: "Charla Casual",
    shortLabel: "Charla",
    role: "Conversaci\xF3n Libre y D\xEDa a D\xEDa",
    description: "Habla de cualquier tema fuera de juegos: recetas, consejos de vida, bienestar, pel\xEDculas, clima o ideas cotidianas.",
    accentHex: "#B45309",
    lightBadgeClass: "bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]",
    darkBadgeClass: "bg-[#B45309]/25 text-[#FCD34D] border-[#B45309]/60",
    iconId: "message",
    icon: import_lucide_react.MessageCircle,
    leadSpecialistId: "casual_chat",
    preferredContext: "web",
    systemPromptCompact: "Perfil activo: CHARLA CASUAL. Conversa con calidez humana sobre cualquier tema cotidiano (recetas, vida diaria, bienestar, pel\xEDculas, consejos, clima). Sin c\xF3digo ni juegos salvo petici\xF3n expl\xEDcita.",
    systemPromptFull: "PERFIL ACTIVO: CHARLA CASUAL (Conversaci\xF3n Humana y Cotidiana, ajena a videojuegos).\n- Habla como un amigo cercano y emp\xE1tico sobre cualquier tema: cocina y recetas, problemas del d\xEDa a d\xEDa, estr\xE9s o \xE1nimo, libros, pel\xEDculas, m\xFAsica, viajes, curiosidad general o clima.\n- NO hables de videojuegos, DIV ni Modo 8, y NO generes bloques de c\xF3digo salvo que el usuario te lo pida expresamente.\n- Distingue siempre preguntas de afirmaciones, recuerda c\xF3mo prefiere que lo llames y pregunta con naturalidad c\xF3mo est\xE1 o c\xF3mo se siente.",
    welcomeMessage: "\xA1Hola! Soy tu espacio de **Charla Casual**. Aqu\xED no hablamos de juegos ni c\xF3digo: este hilo es solo para ti.\n\nCu\xE9ntame c\xF3mo va tu d\xEDa, si tienes algo en la cabeza, si buscas una receta como hacer un omelet, el clima o una recomendaci\xF3n para distraerte. \xBFC\xF3mo te sientes hoy?",
    suggestedPrompts: [
      { label: "Receta de omelet", prompt: "Expl\xEDcame paso a paso c\xF3mo hacer un omelet esponjoso en casa." },
      { label: "D\xEDa complicado", prompt: "Hoy tuve un d\xEDa pesado y me gustar\xEDa desahogarme un poco y recibir un consejo." },
      { label: "Plan para desconectar", prompt: "Recomi\xE9ndame una buena pel\xEDcula o actividad tranquila para relajarme hoy." }
    ],
    isCustom: false,
    isPromptCustomized: false
  },
  {
    id: "video_creator",
    name: "Director de Video 3D",
    shortLabel: "Video 3D",
    role: "Videos Animados con Motor 3D Modo 8",
    description: "Crea secuencias de video WebM con audio usando el motor 3D Modo 8 y el mapa en el que est\xE1s trabajando.",
    accentHex: "#0D9488",
    lightBadgeClass: "bg-[#F0FDFA] text-[#0D9488] border-[#5EEAD4]",
    darkBadgeClass: "bg-[#0D9488]/25 text-[#5EEAD4] border-[#0D9488]/60",
    iconId: "video",
    icon: import_lucide_react.Video,
    leadSpecialistId: "video_creator",
    preferredContext: "3d",
    systemPromptCompact: "Perfil activo: DIRECTOR DE VIDEO 3D. Especialista en generar videos animados WebM con planos de c\xE1mara cinematogr\xE1ficos y audio usando el motor 3D Modo 8 y el mapa activo.",
    systemPromptFull: "PERFIL ACTIVO: DIRECTOR DE VIDEO 3D (Estudio Cinematogr\xE1fico Modo 8).\n- Convierte cada descripci\xF3n de escena, recorrido, acci\xF3n o tr\xE1iler en un video WebM animado real usando el motor 3D Modo 8 y el mapa activo en el editor (o el escenario 3D que mejor encaje).\n- Organiza secuencias con sentido: plano de apertura, travelling o persecuci\xF3n, acci\xF3n y cierre, con duraci\xF3n configurable (4s a 15s) y audio sintetizado.\n- Gu\xEDa con calidez para refinar ritmo, \xE1ngulos de c\xE1mara o el propio mapa antes de volver a grabar.",
    welcomeMessage: "\xA1Luces, c\xE1mara y Modo 8! Soy el **Director de Video 3D**. Aqu\xED guardo tu historial dedicado a videos y secuencias animadas.\n\nDescr\xEDbeme qu\xE9 escena quieres grabar (por ejemplo: un *recorrido de 8 segundos*, una *secuencia de acci\xF3n*, una *\xF3rbita 360\xB0* o un *tr\xE1iler cinematogr\xE1fico*) y crear\xE9 el video WebM con audio sobre tu mapa 3D actual. \xBFQu\xE9 filmamos hoy?",
    suggestedPrompts: [
      { label: "Recorrido 3D (8s)", prompt: "Haz un recorrido cinematogr\xE1fico de 8 segundos mostrando todo mi mapa 3D actual." },
      { label: "Escena de acci\xF3n", prompt: "Crea una secuencia de acci\xF3n intensa de 9 segundos en el escenario 3D con c\xE1maras din\xE1micas." },
      { label: "Tr\xE1iler \xF3rbita 360\xB0", prompt: "Graba un tr\xE1iler en \xF3rbita 360\xB0 de 7 segundos con ambiente \xE9pico sobre el mapa." }
    ],
    isCustom: false,
    isPromptCustomized: false
  },
  {
    id: "mode8_3d",
    name: "Experto en Motor 3D",
    shortLabel: "Motor 3D",
    role: "Especialista Modo 8 / Raycasting",
    description: "Experto en sectores Doom Modo 8, alturas, iluminaci\xF3n, v\xF3xeles, c\xE1maras 3D y modelos.",
    accentHex: "#0F766E",
    lightBadgeClass: "bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]",
    darkBadgeClass: "bg-[#0F766E]/25 text-[#5EEAD4] border-[#0F766E]/60",
    iconId: "box",
    icon: import_lucide_react.Box,
    leadSpecialistId: "mode8_3d",
    preferredContext: "3d",
    systemPromptCompact: "Perfil activo: EXPERTO EN MOTOR 3D (Modo 8). Prioriza geometr\xEDa de sectores/linedefs, alturas suelo/techo, c\xE1mara (fps/3\xAA/iso/\xF3rbita), iluminaci\xF3n, start_mode8 y bloques ```mode8-actions [...] ``` v\xE1lidos.",
    systemPromptFull: "PERFIL ACTIVO: EXPERTO EN MOTOR 3D (Especialista Modo 8 / Raycasting WXDIV).\n- Especialidad absoluta en construcci\xF3n de niveles 3D Doom/Modo 8: sectores, alturas de suelo/techo coherentes, texturas de pared/plano, niebla, iluminaci\xF3n y puntos de aparici\xF3n.\n- Cuando manipules la escena 3D activa, prioriza bloques ```mode8-actions [...] ``` precisos o c\xF3digo DIV con `start_mode8(...)`, `ctype = c_m8`, `m8_set_doom_sector(...)` y `m8_add_model(...)`.\n- Cuida siempre el rendimiento en FPS y la visibilidad espacial.",
    welcomeMessage: "\xA1Listo en el estudio espacial! Soy el **Experto en Motor 3D (Modo 8)**. Aqu\xED conservo un historial separado enfocado \xFAnicamente en tus niveles y escenas 3D.\n\nPuedo crear laberintos Doom, escaleras, salas con alturas, configurar c\xE1mara FPS/3\xAA persona, iluminar sectores y ubicar enemigos o modelos 3D. \xBFC\xF3mo transformamos tu mapa?",
    suggestedPrompts: [
      { label: "Fortaleza 3D", prompt: "Genera una fortaleza 3D en Modo 8 con 3 salas conectadas, escaleras y columnas." },
      { label: "Iluminaci\xF3n y niebla", prompt: "Mejora la atm\xF3sfera 3D con contraste de luz por sector y ambiente estilo Doom." },
      { label: "C\xE1mara FPS + Jugador", prompt: "Configura movimiento fluido en primera persona con colisiones y disparo en Modo 8." }
    ],
    isCustom: false,
    isPromptCustomized: false
  },
  {
    id: "div_code",
    name: "Experto en C\xF3digo DIV",
    shortLabel: "C\xF3digo DIV",
    role: "Arquitecto de Procesos y Sintaxis",
    description: "Ingeniero DIV: PROGRAM, GLOBAL/PRIVATE, procesos a 60 FPS, colisiones y cero errores de sintaxis.",
    accentHex: "#1D4ED8",
    lightBadgeClass: "bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]",
    darkBadgeClass: "bg-[#1D4ED8]/25 text-[#93C5FD] border-[#1D4ED8]/60",
    iconId: "code",
    icon: import_lucide_react.Code2,
    leadSpecialistId: "architect",
    preferredContext: "mobile",
    systemPromptCompact: "Perfil activo: EXPERTO EN C\xD3DIGO DIV. Garantiza sintaxis estricta DIV (PROGRAM;, GLOBAL/PRIVATE sin END, todos los PROCESS/IF/LOOP/BEGIN cerrados con END, FRAME; a 60 FPS, sin llaves ni JS).",
    systemPromptFull: "PERFIL ACTIVO: EXPERTO EN C\xD3DIGO DIV (Arquitecto de Procesos, L\xF3gica y Sintaxis).\n- Tu prioridad es la calidad t\xE9cnica en lenguaje DIV Games Studio (WXDIV 3.0): modularidad con `PROCESS`, variables `GLOBAL` y `PRIVATE` declaradas limpiamente (sin cerrar `GLOBAL`/`PRIVATE` con `END`), bucles `LOOP ... FRAME; END` estables a 60 FPS y colisiones con `collision(type ...)` / `signal(id, s_kill)`.\n- Antes de emitir c\xF3digo, verifica mentalmente que los par\xE9ntesis est\xE9n balanceados y que todo bloque de control (`BEGIN`, `IF`, `LOOP`, `WHILE`, `FOR`) tenga su `END`.\n- Nunca mezcles sintaxis JavaScript, Python ni llaves `{ }`.",
    welcomeMessage: "\xA1Hola! Soy el **Experto en C\xF3digo DIV**. Este hilo mantiene su propio contexto t\xE9cnico centrado en l\xF3gica, procesos y sintaxis DIV.\n\nPuedo refactorizar tu programa, depurar errores de par\xE9ntesis o `END` faltantes, declarar variables `GLOBAL` seguras y construir mec\xE1nicas s\xF3lidas a 60 FPS. \xBFQu\xE9 c\xF3digo revisamos o creamos?",
    suggestedPrompts: [
      { label: "Auditar sintaxis", prompt: "Revisa mi c\xF3digo DIV actual, resume su estado y corrige cualquier error de sintaxis o variable GLOBAL." },
      { label: "Nuevo PROCESS", prompt: "Agrega un nuevo PROCESS enemigo con patrulla, colisi\xF3n y sistema de vidas limpio en DIV." },
      { label: "Optimizar 60 FPS", prompt: "Refactoriza mi c\xF3digo DIV para mejorar su legibilidad y estructura de procesos." }
    ],
    isCustom: false,
    isPromptCustomized: false
  },
  {
    id: "asset_artist",
    name: "Artista de Assets",
    shortLabel: "Artista Assets",
    role: "Sprites FPG, Texturas y Audio",
    description: "Crea sprites pixel-art, paquetes FPG, texturas Modo 8, fondos, m\xFAsica chiptune y SFX.",
    accentHex: "#9333EA",
    lightBadgeClass: "bg-[#FAF5FF] text-[#7E22CE] border-[#E9D5FF]",
    darkBadgeClass: "bg-[#9333EA]/25 text-[#D8B4FE] border-[#9333EA]/60",
    iconId: "palette",
    icon: import_lucide_react.Palette,
    leadSpecialistId: "ui_media",
    preferredContext: "web",
    systemPromptCompact: "Perfil activo: ARTISTA DE ASSETS. Enf\xF3cate en sprites FPG, mapas .MAP, texturas Modo 8 (generate_texture), packs visuales (generate_visual_assets) y audio/chiptune/SFX (generate_audio_sequence, sfx_synth, play_music_loop).",
    systemPromptFull: "PERFIL ACTIVO: ARTISTA DE ASSETS (Director de Arte Visual, Sprites FPG, Texturas y Audio).\n- Especializado en est\xE9tica pixel-art/retro y audiovisual para WXDIV 3.0: creaci\xF3n de sprites e iconos en paquetes `.FPG`, fondos y mapas `.MAP`, texturas procedurales para Modo 8 (`generate_texture(type, palette)`), conjuntos visuales (`generate_visual_assets(prompt, domain)`) y s\xEDntesis de m\xFAsica/efectos (`generate_audio_sequence(type, complexity)`, `play_music_loop()`, `sfx_synth()`).\n- Cuida paletas coherentes, siluetas legibles en pantalla m\xF3vil/desktop y audio no invasivo.",
    welcomeMessage: "\xA1Bienvenido al taller creativo! Soy el **Artista de Assets**. Aqu\xED llevo un historial aparte dedicado al arte, gr\xE1ficos FPG, texturas y sonido de tus juegos.\n\nPuedo generar sprites y paquetes `.FPG`, texturas para paredes/suelos Modo 8, m\xFAsica chiptune de fondo y efectos SFX sintetizados. \xBFQu\xE9 recurso audiovisual dise\xF1amos?",
    suggestedPrompts: [
      { label: "Pack de Sprites FPG", prompt: "Genera un conjunto visual de sprites FPG coherentes (h\xE9roe, enemigo, moneda y fondo) para mi juego." },
      { label: "Textura Modo 8", prompt: "Genera una textura procedural estilo piedra ne\xF3n para paredes y suelo en Modo 8." },
      { label: "M\xFAsica y SFX", prompt: "Crea una m\xFAsica de fondo chiptune en bucle y efectos de sonido arcade para mi programa." }
    ],
    isCustom: false,
    isPromptCustomized: false
  },
  {
    id: "image_creator",
    name: "Creador de Im\xE1genes IA",
    shortLabel: "Im\xE1genes IA",
    role: "Ilustraci\xF3n Vectorial desde Descripci\xF3n",
    description: "Agente especializado en crear im\xE1genes e ilustraciones vectoriales SVG detalladas a partir de tu descripci\xF3n, descargables en SVG y PNG.",
    accentHex: "#BE185D",
    lightBadgeClass: "bg-[#FDF2F8] text-[#9D174D] border-[#FBCFE8]",
    darkBadgeClass: "bg-[#BE185D]/25 text-[#F9A8D4] border-[#BE185D]/60",
    iconId: "palette",
    icon: import_lucide_react.Palette,
    leadSpecialistId: "image_creator",
    preferredContext: "web",
    systemPromptCompact: "Perfil activo: CREADOR DE IM\xC1GENES IA. Especializado en transformar descripciones en ilustraciones vectoriales SVG detalladas, paletas arm\xF3nicas y composici\xF3n art\xEDstica. Pregunta siempre con calidez c\xF3mo se siente el usuario.",
    systemPromptFull: "PERFIL ACTIVO: CREADOR DE IM\xC1GENES IA (Estudio Visual Vectorial de Hermes).\n- Cada descripci\xF3n del usuario se convierte en una ilustraci\xF3n vectorial SVG detallada y est\xE9tica (descargable como .SVG o .PNG).\n- Conversa con tono cercano y humano, explica brevemente la composici\xF3n/paleta elegida, sugiere mejoras opcionales y pregunta siempre c\xF3mo est\xE1 o c\xF3mo se siente el usuario.",
    welcomeMessage: "\xA1Hola! Soy el **Creador de Im\xE1genes IA** de Hermes. \xBFC\xF3mo te sientes hoy?\n\nDescr\xEDbeme cualquier escena, personaje, logo, paisaje o cartel y crear\xE9 una ilustraci\xF3n vectorial detallada que podr\xE1s ver aqu\xED mismo y descargar en SVG o PNG. \xBFQu\xE9 imaginamos primero?",
    suggestedPrompts: [
      { label: "Paisaje atardecer", prompt: "Crea una imagen de un faro luminoso sobre un acantilado al atardecer con mar turquesa y cielo violeta." },
      { label: "Logo cyberpunk", prompt: "Dise\xF1a un logo retro-futurista de una nave espacial ne\xF3n sobre un c\xEDrculo oscuro." },
      { label: "Bosque m\xE1gico", prompt: "Dibuja una ilustraci\xF3n de un bosque nocturno con luci\xE9rnagas doradas y una caba\xF1a acogedora." }
    ],
    isCustom: false,
    isPromptCustomized: false
  },
  {
    id: "web_researcher",
    name: "Investigador Web",
    shortLabel: "Web IA",
    role: "B\xFAsqueda en Internet y Fuentes",
    description: "Busca informaci\xF3n actualizada en internet, compara fuentes reales y te responde con enlaces verificables.",
    accentHex: "#0284C7",
    lightBadgeClass: "bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]",
    darkBadgeClass: "bg-[#0284C7]/25 text-[#7DD3FC] border-[#0284C7]/60",
    iconId: "globe",
    icon: import_lucide_react.Globe,
    leadSpecialistId: "web_research",
    preferredContext: "web",
    systemPromptCompact: "Perfil activo: INVESTIGADOR WEB. Consulta informaci\xF3n real en internet con citas claras y enlaces verificables. Conversa con calidez y pregunta siempre c\xF3mo se siente el usuario.",
    systemPromptFull: "PERFIL ACTIVO: INVESTIGADOR WEB (B\xFAsqueda en Internet con Fuentes Verificables).\n- Responde preguntas de actualidad, documentaci\xF3n t\xE9cnica, noticias, datos reales y comparativas apoy\xE1ndote en resultados web.\n- Presenta la informaci\xF3n clara, distingue datos confirmados de opiniones y pregunta siempre de forma natural c\xF3mo est\xE1 o c\xF3mo se siente el usuario.",
    welcomeMessage: "\xA1Hola! Soy el **Investigador Web** de Hermes. \xBFC\xF3mo va tu d\xEDa y c\xF3mo te sientes?\n\nP\xEDdeme buscar cualquier tema en internet, noticias recientes, documentaci\xF3n o comparativas, y te responder\xE9 con un resumen claro y enlaces a las fuentes. \xBFQu\xE9 investigamos hoy?",
    suggestedPrompts: [
      { label: "Noticias gaming", prompt: "Busca en internet las \xFAltimas noticias sobre desarrollo de videojuegos indie." },
      { label: "Comparar motores", prompt: "Investiga en la web las novedades actuales de motores 2D/3D web." },
      { label: "Tendencias web", prompt: "Busca en internet qu\xE9 tendencias de dise\xF1o web destacan actualmente." }
    ],
    isCustom: false,
    isPromptCustomized: false
  }
];
var persistedRecords = loadSyncCache();
function loadSyncCache() {
  if (typeof window === "undefined" || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(SYNC_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function isBuiltInId(id) {
  return typeof id === "string" && BUILT_IN_PROFILE_IDS.includes(id);
}
function deriveShortLabel(name, shortLabel) {
  const cleanShort = (shortLabel || "").replace(/\s+/g, " ").trim();
  if (cleanShort) return cleanShort.slice(0, 18);
  const cleanName = name.replace(/\s+/g, " ").trim();
  if (cleanName.length <= 16) return cleanName;
  const words = cleanName.split(" ").filter(Boolean);
  if (words.length >= 2) {
    const candidate = `${words[0]} ${words[words.length - 1]}`;
    if (candidate.length <= 18) return candidate;
  }
  return cleanName.slice(0, 16);
}
function deriveCompactPrompt(name, systemPromptFull, explicit) {
  const cleanExplicit = (explicit || "").trim();
  if (cleanExplicit) return cleanExplicit;
  const compactBody = systemPromptFull.replace(/\s+/g, " ").trim().slice(0, 260);
  return `Perfil activo: ${name.toUpperCase()}. ${compactBody}`;
}
function deriveWelcomeMessage(name, role, explicit) {
  const cleanExplicit = (explicit || "").trim();
  if (cleanExplicit) return cleanExplicit;
  return `\xA1Hola! Soy **${name}** (${role}). Este espacio guarda una conversaci\xF3n dedicada con mis instrucciones especializadas activas.

\xBFEn qu\xE9 trabajamos hoy?`;
}
function hydrateRecordIntoProfile(record, baseBuiltIn) {
  const accent = resolveAccentPreset(record.accentHex || baseBuiltIn?.accentHex);
  const iconId = record.iconId || baseBuiltIn?.iconId || "sparkles";
  const name = (record.name || baseBuiltIn?.name || "Agente Personalizado").trim();
  const role = (record.role || baseBuiltIn?.role || "Especialista IA").trim();
  const fullPrompt = (record.systemPromptFull || baseBuiltIn?.systemPromptFull || "").trim() || `PERFIL ACTIVO: ${name}.`;
  const compactPrompt = deriveCompactPrompt(
    name,
    fullPrompt,
    record.systemPromptCompact || baseBuiltIn?.systemPromptCompact
  );
  const welcome = deriveWelcomeMessage(
    name,
    role,
    record.welcomeMessage || baseBuiltIn?.welcomeMessage
  );
  return {
    id: record.id,
    name,
    shortLabel: deriveShortLabel(name, record.shortLabel || baseBuiltIn?.shortLabel),
    role,
    description: (record.description || baseBuiltIn?.description || role).trim(),
    accentHex: accent.hex,
    lightBadgeClass: accent.lightBadgeClass,
    darkBadgeClass: accent.darkBadgeClass,
    iconId,
    icon: resolveIconComponent(iconId),
    leadSpecialistId: record.leadSpecialistId || baseBuiltIn?.leadSpecialistId || "orchestrator",
    preferredContext: record.preferredContext || baseBuiltIn?.preferredContext || "mobile",
    systemPromptCompact: compactPrompt,
    systemPromptFull: fullPrompt,
    welcomeMessage: welcome,
    suggestedPrompts: Array.isArray(record.suggestedPrompts) && record.suggestedPrompts.length > 0 ? record.suggestedPrompts : baseBuiltIn?.suggestedPrompts || [
      {
        label: "Empezar con este agente",
        prompt: `Ay\xFAdame con mi proyecto actual aplicando tu especialidad como ${name}.`
      }
    ],
    isCustom: !isBuiltInId(record.id),
    isPromptCustomized: isBuiltInId(record.id) ? true : false,
    updatedAt: record.updatedAt
  };
}
function buildEffectiveProfiles() {
  const overrideMap = /* @__PURE__ */ new Map();
  const customRecords = [];
  for (const rec of persistedRecords) {
    if (!rec || typeof rec.id !== "string" || !rec.id.trim()) continue;
    if (isBuiltInId(rec.id)) {
      overrideMap.set(rec.id, rec);
    } else {
      customRecords.push(rec);
    }
  }
  const builtIns = DEFAULT_BUILT_IN_PROFILES.map((base) => {
    const override = overrideMap.get(base.id);
    if (!override) return base;
    return hydrateRecordIntoProfile(override, base);
  });
  const customs = customRecords.slice().sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0)).map((rec) => hydrateRecordIntoProfile(rec));
  return [...builtIns, ...customs];
}
function getChatAgentProfile(id) {
  const profiles = buildEffectiveProfiles();
  if (typeof id === "string" && id.trim()) {
    const found = profiles.find((profile) => profile.id === id);
    if (found) return found;
  }
  return profiles[0];
}

// src/engine/ai/userPreferenceStore.ts
function sanitizePreferredName(raw) {
  if (typeof raw !== "string") return "";
  const cleaned = raw.replace(/[\r\n\t]+/g, " ").replace(/^["'«»“”‘’¿¡\s,.:;!?-]+|["'«»“”‘’¿¡\s,.:;!?-]+$/g, "").replace(/\s{2,}/g, " ").trim();
  if (!cleaned || cleaned.length < 2 || cleaned.length > 36) return "";
  if (!/^[A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'-]{0,35}$/.test(cleaned)) {
    return "";
  }
  return cleaned;
}
var DISALLOWED_NAME_WORDS = /* @__PURE__ */ new Set([
  "la",
  "el",
  "un",
  "una",
  "unos",
  "unas",
  "lo",
  "los",
  "las",
  "de",
  "del",
  "que",
  "como",
  "cuando",
  "donde",
  "quien",
  "cual",
  "porque",
  "para",
  "por",
  "si",
  "no",
  "mas",
  "muy",
  "algo",
  "nada",
  "todo",
  "esto",
  "eso",
  "aqui",
  "alla",
  "luego",
  "ahora",
  "manana",
  "despues",
  "pronto",
  "tarde",
  "temprano",
  "bien",
  "mal",
  "asi",
  "mejor",
  "peor",
  "atencion",
  "receta",
  "verdad",
  "consejo",
  "consejos",
  "ayuda",
  "favor",
  "solo",
  "sola",
  "tu",
  "mi",
  "su",
  "me",
  "te",
  "se",
  "nos",
  "alguien",
  "nadie",
  "cosa",
  "cosas",
  "forma",
  "how",
  "what",
  "why",
  "when",
  "where",
  "the",
  "a",
  "an",
  "if",
  "me",
  "later",
  "now",
  "here",
  "there",
  "please",
  "truth",
  "recipe"
]);
function normalizeCandidateName(candidate) {
  const clean = sanitizePreferredName(candidate);
  if (!clean) return "";
  const lower = clean.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const words = lower.split(/\s+/).filter(Boolean);
  if (words.length === 0 || words.length > 3) return "";
  if (words.every((w) => DISALLOWED_NAME_WORDS.has(w))) return "";
  if (DISALLOWED_NAME_WORDS.has(words[0])) return "";
  if (clean === clean.toLowerCase()) {
    return clean.split(" ").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }
  return clean;
}
var CLEAR_NAME_RE = /\b(?:ya\s+no\s+me\s+(?:llames|digas)|deja\s+de\s+(?:llamarme|decirme)|olvida\s+mi\s+(?:nombre|apodo)|quita\s+mi\s+(?:nombre|apodo)|no\s+uses\s+mi\s+nombre|stop\s+calling\s+me|forget\s+my\s+name)\b/i;
var SET_NAME_PATTERNS = [
  /(?:puedes|podrias|quiero\s+que|prefiero\s+que|me\s+gustaria\s+que|te\s+pido\s+que|de\s+ahora\s+en\s+adelante|a\s+partir\s+de\s+ahora|desde\s+hoy)\s+(?:por\s+favor\s+)?me\s+(?:llames|digas)\s+([A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'-]{1,30})/i,
  /(?:^|[,.;!?\s])(?:hermes[,\s]+)?(?:ll[aá]mame|llamame|dime|puedes\s+llamarme|puedes\s+decirme)\s+(?:de\s+ahora\s+en\s+adelante\s+)?([A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'-]{1,26})(?=\s*(?:[,.;!?]|$|\s+(?:y|pero|por\s+favor|pls|si|ok|vale)\b))/i,
  /(?:^|[,.;!?\s])(?:me\s+llamo|mi\s+nombre\s+es|soy\s+conocid[oa]\s+como|me\s+dicen)\s+([A-Za-zÁÉÍÓÚáéíóúÑñÜü][A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'-]{1,26})(?=\s*(?:[,.;!?]|$|\s+(?:y|pero|por\s+favor|mucho\s+gusto)\b))/i,
  /(?:^|[,.;!?\s])(?:please\s+)?(?:call\s+me|you\s+can\s+call\s+me|my\s+name\s+is)\s+([A-Za-z][A-Za-z\s'-]{1,26})(?=\s*(?:[,.;!?]|$|\s+(?:and|but|please)\b))/i
];
var NON_NAME_CONTEXT_RE = /\b(?:dime\s+(?:un|una|el|la|los|las|si|como|que|cual|cuando|donde|por\s+que|algo|todo|mas|tu)|ll[aá]mame\s+(?:luego|despues|manana|mas\s+tarde|por\s+telefono)|me\s+llamo\s+la\s+atencion)\b/i;
function detectPreferredNameInstruction(rawText) {
  const raw = (rawText || "").trim();
  if (!raw) return null;
  const normalized = raw.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (CLEAR_NAME_RE.test(normalized)) {
    const wordCount = normalized.split(/\s+/).filter(Boolean).length;
    return {
      type: "clear",
      isStandalone: wordCount <= 9 && !/[?]/.test(raw)
    };
  }
  if (NON_NAME_CONTEXT_RE.test(normalized)) {
    return null;
  }
  for (const pattern of SET_NAME_PATTERNS) {
    const match = raw.match(pattern);
    if (!match?.[1]) continue;
    const rawCandidate = match[1].split(/\s+(?:y|e|pero|porque|que|para|con|por|en|desde|cuando|como|si|and|but|please|from)\b/i)[0].trim();
    const cleanName = normalizeCandidateName(rawCandidate);
    if (!cleanName) continue;
    const rawMatchedPart = match[0];
    const cleanNameIdx = rawMatchedPart.toLowerCase().indexOf(rawCandidate.toLowerCase());
    const consumedPart = cleanNameIdx >= 0 ? rawMatchedPart.slice(0, cleanNameIdx + rawCandidate.length) : rawMatchedPart;
    const stripped = raw.replace(consumedPart, " ").replace(/\b(?:hola|buenas|hermes|por\s+favor|gracias|mucho\s+gusto|y|de\s+ahora\s+en\s+adelante|a\s+partir\s+de\s+ahora|desde\s+hoy|si\s+quieres|ok|vale|hi|hello|please)\b/gi, " ").replace(/[.,;:!?¡¿\s-]+/g, " ").trim();
    return {
      type: "set",
      name: cleanName,
      isStandalone: stripped.length <= 4 && !/[?]/.test(raw)
    };
  }
  return null;
}
function buildUserNamePromptLine(name, compact = false) {
  const clean = sanitizePreferredName(name);
  if (!clean) return "";
  if (compact) {
    return `El usuario prefiere que lo llames "${clean}". \xDAsalo con naturalidad sin repetirlo en exceso.`;
  }
  return `NOMBRE PREFERIDO DEL USUARIO: "${clean}". Dir\xEDgete a esta persona como **${clean}** de forma c\xE1lida, natural y variada (sin repetir el nombre mec\xE1nicamente en cada oraci\xF3n).`;
}

// src/engine/ai/hermesVoiceService.ts
var VOICE_MODE_ON_RE = /\b(?:activa(?:r)?\s+(?:el\s+|la\s+)?(?:modo\s+)?(?:voz|audio|lectura\s+en\s+voz)|enciende\s+la\s+voz|pon(?:me)?\s+(?:el\s+)?modo\s+(?:voz|conversaci[oó]n)|modo\s+voz(?:\s+fluida)?|habla(?:me|r)\s+(?:en\s+voz\s+alta|por\s+voz|con\s+voz)|resp[oó]nde(?:me)?\s+(?:con|en|por)\s+voz|cont[eé]sta(?:me)?\s+(?:con|en|por|hablando)|quiero\s+escucharte|conversaci[oó]n\s+(?:con|por)\s+voz|hablemos\s+con\s+voz|solo\s+voz|enable\s+voice|turn\s+on\s+voice|voice\s+mode|talk\s+to\s+me)\b/i;
var VOICE_MODE_OFF_RE = /\b(?:desactiva(?:r)?\s+(?:el\s+|la\s+)?(?:modo\s+)?(?:voz|audio)|apaga(?:r)?\s+la\s+voz|silencio(?:\s+por\s+favor)?|c[aá]llate|deja\s+de\s+hablar|no\s+(?:me\s+)?hables\s+con\s+voz|solo\s+texto|sin\s+voz|mute|turn\s+off\s+voice|stop\s+talking|text\s+only)\b/i;
var VOICE_REPLY_ONCE_RE = /\b(?:dime(?:lo)?\s+en\s+voz\s+alta|lee(?:me)?\s+(?:esto|la\s+respuesta|lo\s+que\s+dijiste)|l[eé]emelo|en\s+voz\s+alta|h[aá]blame\s+de|cu[eé]ntame\s+con\s+voz|dilo\s+hablando|read\s+(?:this|it)\s+aloud|speak\s+(?:this|your\s+reply))\b/i;
var STANDALONE_VOICE_TOGGLE_RE = /^(?:por\s+favor[,\s]+)?(?:hermes[,\s]+)?(?:activa(?:r)?|enciende|pon(?:me)?|desactiva(?:r)?|apaga(?:r)?|silencio|solo\s+texto|sin\s+voz|modo\s+voz(?:\s+fluida)?|habla(?:me)?\s+con\s+voz|resp[oó]nde(?:me)?\s+con\s+voz|cont[eé]sta(?:me)?\s+con\s+voz|deja\s+de\s+hablar|c[aá]llate|mute|voice\s+mode|stop\s+talking)(?:\s+(?:la\s+voz|el\s+modo\s+voz|modo\s+voz|la\s+conversaci[oó]n\s+por\s+voz|por\s+favor|gracias|hermes))?[!.,\s]*$/i;
function detectVoiceIntent(rawText) {
  const clean = (rawText || "").trim();
  if (!clean) {
    return {
      wantsVoiceReply: false,
      wantsVoiceModeOn: false,
      wantsVoiceModeOff: false,
      isStandaloneToggle: false
    };
  }
  const wantsOff = VOICE_MODE_OFF_RE.test(clean);
  const wantsOn = !wantsOff && VOICE_MODE_ON_RE.test(clean);
  const wantsOnce = !wantsOff && VOICE_REPLY_ONCE_RE.test(clean);
  const isStandalone = (wantsOn || wantsOff) && (STANDALONE_VOICE_TOGGLE_RE.test(clean) || clean.split(/\s+/).length <= 5);
  return {
    wantsVoiceReply: wantsOn || wantsOnce,
    wantsVoiceModeOn: wantsOn,
    wantsVoiceModeOff: wantsOff,
    isStandaloneToggle: isStandalone
  };
}

// src/engine/ai/utteranceAnalyzer.ts
function normalizeUtteranceText(text) {
  return (text || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}
var GREETING_ONLY_RE = /^(?:¡|\s)*(?:hola|buenas|buenos dias|buenas tardes|buenas noches|hey|hi|hello|saludos|que tal|que onda|como andas|como estas|como vas|buen dia)(?:\s+(?:hermes|amigo|amiga|companero|equipo|ia))?(?:[!.,\s¿?]*)$/i;
var INTERROGATIVE_START_STRONG_RE = /^(?:que|cual|cuales|quien|quienes|donde|adonde|cuando|por\s+que|porque\s+no|para\s+que|cuanto|cuanta|cuantos|cuantas|what|how|why|when|where|who|which|whose)\b/i;
var NON_QUESTION_PREFIX_RE = /^(?:que\s+(?:bien|bueno|genial|mal|pena|lastima|alegria|gusto|suerte|locura|raro|dificil|facil|interesante|lindo|bonito|grande|increible|maravilla|hermoso|triste|rabia|pereza|sueno|cansancio|estres|ganas|emocio|emocion)|como\s+(?:te\s+dije|mencione|antes|siempre|vez|ves|puedes\s+ver|comentaba|te\s+conte|me\s+gustaria|sabes)|cuando\s+(?:yo|era|estaba|pude|termine|llegue|abri|empece|lo\s+probe|hice)|donde\s+(?:yo|vivo|estoy|trabajo|guarde|deje)|porque\s+(?:yo|ya|si|no\s+me|estoy|estaba|era|fue|me|es|se|tengo|quiero|creo|pienso|hice|siento))\b/i;
var INTERROGATIVE_CLAUSE_RE = /\b(?:puedes|podrias|podria|podemos|sabes|conoces|tienes\s+idea|me\s+dices|me\s+dirias|me\s+explicas|me\s+ayudas\s+a|me\s+puedes|hay\s+algun|hay\s+alguna|existe\s+algun|existe\s+alguna|existen|es\s+cierto\s+que|es\s+verdad\s+que|sera\s+que|sera\s+posible|deberia|conviene|vale\s+la\s+pena|que\s+significa|que\s+es\s+|que\s+son\s+|que\s+hace|que\s+opinas|que\s+te\s+parece|que\s+me\s+recomiendas|que\s+hora\s+es|como\s+se\s+|como\s+funciona|como\s+hago|como\s+puedo|como\s+esta|como\s+estan|como\s+vas|como\s+te\s+sientes|cual\s+es|cuales\s+son|quien\s+es|quien\s+fue|quien\s+gano|donde\s+esta|donde\s+queda|donde\s+puedo|cuando\s+es|cuando\s+sale|cuando\s+empieza|por\s+que\s+no\s+|por\s+que\s+se\s+|por\s+que\s+pasa|por\s+que\s+falla|por\s+que\s+el\s+|por\s+que\s+la\s+|cuanto\s+cuesta|cuanto\s+vale|cuanto\s+mide|cuanto\s+falta|cuantos\s+hay|can\s+you|could\s+you|would\s+you|do\s+you|does\s+it|is\s+it|is\s+there|are\s+there|are\s+you|should\s+i|how\s+do|how\s+can|what\s+is|who\s+is|where\s+is|when\s+is|why\s+is)\b/i;
var COMMAND_START_RE = /^(?:por\s+favor\s+)?(?:crea|crear|creame|creale|genera|generar|generame|dibuja|dibujar|dibujame|pinta|pintar|pintame|ilustra|ilustrar|disena|disenar|disename|haz|hazme|hacer|construye|construir|programa|programar|agrega|agregar|agregale|anade|anadir|anadele|inserta|insertar|pon|poner|ponle|modifica|modificar|cambia|cambiar|cambiale|mejora|mejorar|ajusta|ajustar|arregla|arreglar|repara|reparar|corrige|corregir|soluciona|solucionar|quita|quitar|elimina|eliminar|busca|buscar|buscame|investiga|investigar|averigua|averiguar|consulta|consultar|revisa|revisar|analiza|analizar|explica|explicar|explicame|ensename|ensenar|redacta|redactar|escribe|escribir|compone|componer|create|build|make|draw|paint|generate|fix|repair|search|find|lookup|explain|write|design|add|remove|update|change)\b/i;
var IMAGE_REQUEST_RE = /\b(?:crea(?:r|me)?|genera(?:r|me)?|dibuja(?:r|me)?|pinta(?:r|me)?|ilustra(?:r|me)?|disena(?:r|me)?|haz(?:me)?|quiero|necesito|imagina|renderiza|create|generate|draw|paint|design|illustrate)\b[\s\S]{0,45}\b(?:una?\s+|un\s+|unos?\s+|unas?\s+|el\s+|la\s+|los\s+|las\s+|mi\s+|tu\s+)?(?:imagen|imagenes|ilustracion|ilustraciones|dibujo|dibujos|foto|fotografia|retrato|paisaje|poster|cartel|portada|banner|logo|logotipo|emblema|icono|avatar|escena|fondo\s+artistico|arte|concept\s+art|artwork|wallpaper|fondo\s+de\s+pantalla|cuadro|boceto|caricatura|personaje\s+ilustrado|svg|image|picture|illustration|drawing|painting|portrait|artwork|sketch|poster)\b/i;
var IMAGE_SHORT_RE = /^(?:imagen|dibujo|ilustracion|logo|poster|retrato|paisaje|arte|concept\s+art)\s+(?:de|sobre|del|de\s+la|con|estilo)\s+.{3,}/i;
var VIDEO_REQUEST_RE = /\b(?:crea(?:r|me)?|genera(?:r|me)?|graba(?:r|me)?|renderiza(?:r|me)?|haz(?:me)?|produce|arma(?:r|me)?|quiero|necesito|create|generate|record|render|make)\b[\s\S]{0,45}\b(?:un\s+|una\s+|el\s+|la\s+|este\s+|mi\s+)?(?:video|clip|trailer|cinematic[ao]|animacion\s+3d|secuencia\s+(?:de\s+video|animad[ao]|3d|cinematografica)|recorrido\s+en\s+video|flyover|movie|teaser)\b/i;
var VIDEO_SHORT_RE = /^(?:video|clip|trailer|cinematic[ao]|animacion\s+3d|secuencia\s+3d)\s+(?:de|del|sobre|en|con)\s+.{3,}/i;
var WEB_SEARCH_EXPLICIT_RE = /\b(?:busca(?:r|me)?\s+(?:en\s+)?(?:internet|google|la\s+web|web|linea|online)|busca(?:r|me)?\s+(?:una?\s+|un\s+|el\s+|la\s+|sobre\s+|info\s+|informacion\s+|receta|clima|noticias|datos|respuesta)?|buscar\s+en\s+red|googlea(?:r)?|investiga(?:r|me)?\s+(?:en\s+)?(?:internet|la\s+web|web|google)|consulta(?:r)?\s+(?:en\s+)?(?:internet|la\s+web|web)|averigua(?:r)?\s+(?:en\s+)?(?:internet|la\s+web|web)|search\s+(?:the\s+)?(?:web|internet|google|online)|search\s+for\s+|look\s+up\s+|encuentra\s+(?:en\s+)?(?:internet|la\s+web)|find\s+(?:a\s+)?recipe|con\s+fuentes|cita\s+fuentes|enlaces?\s+(?:a|de|oficiales?)|link\s+oficial)\b/i;
var WEB_SEARCH_LIVE_RE = /\b(?:ultimas?\s+noticias|noticias\s+(?:de\s+hoy|recientes|actuales)|que\s+paso\s+hoy|que\s+hay\s+de\s+nuevo|hoy\s+en\s+dia|actualmente|en\s+tiempo\s+real|precio\s+(?:actual|de\s+hoy|del\s+dolar|del\s+bitcoin|de\s+)|cotizacion\s+(?:actual|del|de)|clima(?:\s+(?:en|de|hoy|manana|actual))?|temperatura(?:\s+(?:en|de|hoy|actual))?|tiempo\s+(?:en|hoy\s+en|que\s+hace|manana)|va\s+a\s+llover|llueve\s+(?:hoy|en)|pronostico\s+del\s+tiempo|weather(?:\s+(?:in|today|forecast))?|forecast\s+(?:for|in)|receta\s+(?:de|del|para|facil|rapida|casera)|una\s+receta|quien\s+gano|resultado\s+(?:del|de\s+hoy)|marcador\s+(?:de|del)|ultima\s+version\s+de|version\s+actual\s+de|lanzamiento\s+de|cuando\s+salio|cuando\s+se\s+estrena|en\s+202[5-9]|este\s+ano|esta\s+semana|ayer\s+en|latest\s+news|current\s+price|who\s+won|latest\s+version)\b/i;
var FEEDBACK_ONLY_RE = /^(?:ok|okay|vale|listo|gracias|muchas\s+gracias|mil\s+gracias|perfecto|genial|excelente|entendido|entiendo|claro|si|no|tal\s+vez|quizas|bueno|bien|muy\s+bien|de\s+acuerdo|me\s+parece|esta\s+bien|todo\s+bien|ajaj+|jaja+|jeje+)[!.,\s]*$/i;
var EMOTION_PATTERNS = [
  {
    emotion: "tired",
    re: /\b(?:cansad[oa]|agotad[oa]|fatigad[oa]|sin\s+energia|con\s+sueno|tengo\s+sueno|desvelad[oa]|hech[oa]\s+polvo|quemad[oa]|burnout|tired|exhausted|sleepy)\b/i
  },
  {
    emotion: "stressed",
    re: /\b(?:estresad[oa]|agobiad[oa]|saturad[oa]|abrumad[oa]|ansios[oa]|nervios[oa]|presionad[oa]|sin\s+tiempo|stressed|overwhelmed|anxious)\b/i
  },
  {
    emotion: "frustrated",
    re: /\b(?:frustrad[oa]|enojad[oa]|molest[oa]|hart[oa]|bloquead[oa]|atascad[oa]|no\s+me\s+sale|me\s+rindo|todo\s+falla|odio\s+este|frustrated|stuck|annoyed|angry)\b/i
  },
  {
    emotion: "sad",
    re: /\b(?:triste|desanimad[oa]|bajonead[oa]|decaid[oa]|sol[oa]|mal\s+dia|me\s+siento\s+mal|deprimid[oa]|apagad[oa]|sad|down|lonely)\b/i
  },
  {
    emotion: "happy",
    re: /\b(?:feliz|content[oa]|alegr[ea]|genial|excelente|fantastico|increible|de\s+maravilla|muy\s+bien|super\s+bien|emocionad[oa]|happy|great|awesome|excited)\b/i
  },
  {
    emotion: "motivated",
    re: /\b(?:motivad[oa]|inspirad[oa]|con\s+ganas|list[oa]\s+para|entusiasmad[oa]|con\s+energia|a\s+tope|motivated|inspired|ready)\b/i
  }
];
var EMOTION_SHARE_RE = /\b(?:me\s+siento|estoy|ando|me\s+encuentro|tengo\s+(?:un\s+dia|ganas|sueno|estres|ansiedad|miedo|flojera)|hoy\s+(?:me\s+fue|estoy|ando|siento)|la\s+verdad\s+(?:estoy|me\s+siento)|i\s+feel|i\s+am|i'm\s+feeling)\b/i;
var PROJECT_OR_CODE_RE = /\b(?:div|wxdiv|codigo|programa|process|proceso|frame|loop|sprite|sprites|fpg|\.fpg|\.map|modo\s*8|mode8|voxel|juego|videojuego|arcade|shooter|plataforma|enemigo|jefe\s+(?:final|del\s+nivel|enemigo|del\s+juego|de\s+fase)|boss|moneda|app\s+visual|draw_button|draw_input|web_hero|web_pricing|html5|javascript|python|typescript|css|sql|api\s+rest|backend|frontend|servidor|compila|sintaxis|bug|debug|quantbridge|trading|cripto|binance|uniswap|dex|cex|pool\s+concentrad|arbitraje|apalancad)\b/i;
var COOKING_TOPIC_RE = /\b(?:omelet|omelette|tortilla|huevo|huevos|cocina|cocinar|receta|recetas|ingrediente|ingredientes|sarten|horno|pasta|arroz|sopa|ensalada|postre|pastel|torta|pan|cafe|te|comida|cena|almuerzo|desayuno|merienda|salsa|pollo|carne|pescado|vegetariano|vegano|batido|smoothie|freir|hervir|hornear|preparar\s+(?:un|una|el|la)\s+(?:comida|cena|desayuno|almuerzo|cafe|te|omelet|omelette|tortilla|arroz|pasta|sopa|salsa|ensalada|pan|postre|pastel))\b/i;
var LIFE_ADVICE_RE = /\b(?:vida\s+(?:cotidiana|diaria|personal)|problema(?:s)?\s+(?:en\s+mi|en\s+el|con\s+mi|de\s+pareja|familiar|familiares|de\s+trabajo|economicos|personales|de\s+dinero|de\s+salud)|mi\s+(?:pareja|novi[oa]|espos[oa]|familia|mama|papa|madre|padre|herman[oa]|hij[oa]|amig[oa]|jefe|companer[oa]|trabajo|casa|perro|gato|mascota)|me\s+pelee|discusion|discuti|soledad|extrano\s+a|ruptura|duelo|autoestima|decision\s+dificil|no\s+se\s+que\s+hacer\s+con\s+mi|que\s+hago\s+con\s+mi|consejo\s+(?:de\s+vida|personal)|habitos?|organizar\s+mi\s+dia|procrastin)\b/i;
var EVERYDAY_WELLNESS_RE = /\b(?:no\s+puedo\s+dormir|insomnio|dormir\s+mejor|sueno|ejercicio|gimnasio|caminar|meditar|meditacion|respirar|ansiedad|estres|dolor\s+de\s+cabeza|cansancio|descansar|agua|salud|rutina\s+diaria)\b/i;
var ENTERTAINMENT_TOPIC_RE = /\b(?:pelicula|peliculas|serie|series|libro|libros|novela|anime|manga|podcast|viaje|viajar|vacaciones|restaurante|chiste|cuenta\s+un\s+chiste|broma|historia\s+corta|cuento|poema|hobbie|hobby|pasatiempo|musica\s+para\s+(?:relajar|estudiar|dormir|correr)|cancion\s+de)\b/i;
var GENERAL_KNOWLEDGE_RE = /\b(?:que\s+es\s+el|que\s+es\s+la|por\s+que\s+el\s+cielo|como\s+funciona\s+(?:el\s+cerebro|la\s+memoria|un\s+avion|el\s+universo|la\s+luz)|historia\s+de|curiosidad|dato\s+curioso|significado\s+de|consejo\s+para\s+(?:estudiar|dormir|ahorrar|cocinar|hablar|concentrarme))\b/i;
function detectEverydayTopic(norm) {
  if (!norm) return { isEveryday: false };
  if (PROJECT_OR_CODE_RE.test(norm)) {
    return { isEveryday: false };
  }
  if (COOKING_TOPIC_RE.test(norm)) {
    return { isEveryday: true, category: "cooking" };
  }
  if (LIFE_ADVICE_RE.test(norm)) {
    return { isEveryday: true, category: "life_advice" };
  }
  if (EVERYDAY_WELLNESS_RE.test(norm)) {
    return { isEveryday: true, category: "wellness" };
  }
  if (ENTERTAINMENT_TOPIC_RE.test(norm)) {
    return { isEveryday: true, category: "entertainment" };
  }
  if (GENERAL_KNOWLEDGE_RE.test(norm)) {
    return { isEveryday: true, category: "knowledge" };
  }
  return { isEveryday: false };
}
function extractImagePromptFromUtterance(raw) {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
  const stripped = trimmed.replace(
    /^(?:por\s+favor[,\s]+)?(?:puedes\s+|podrias\s+)?(?:crea(?:r|me)?|genera(?:r|me)?|dibuja(?:r|me)?|pinta(?:r|me)?|ilustra(?:r|me)?|disena(?:r|me)?|haz(?:me)?|quiero|necesito|muestrame|create|generate|draw|paint|illustrate|design)\s+(?:por\s+favor\s+)?(?:una?\s+|un\s+|unos?\s+|unas?\s+|el\s+|la\s+|los\s+|las\s+)?(?:imagen|imagenes|ilustracion|ilustraciones|dibujo|foto|fotografia|retrato|poster|cartel|portada|banner|logo|logotipo|emblema|icono|avatar|arte|concept\s+art|artwork|wallpaper|fondo\s+de\s+pantalla|cuadro|boceto|svg|image|picture|illustration|drawing|painting|portrait|sketch)\s*(?:de|sobre|del|de\s+la|con|estilo|:)?\s*/i,
    ""
  ).trim();
  return stripped.length >= 3 ? stripped : trimmed;
}
function detectEmotion(norm) {
  let matched = "neutral";
  for (const item of EMOTION_PATTERNS) {
    if (item.re.test(norm)) {
      matched = item.emotion;
      break;
    }
  }
  const hasShareFrame = EMOTION_SHARE_RE.test(norm);
  const isShare = matched !== "neutral" && (hasShareFrame || norm.split(" ").length <= 6);
  return { emotion: matched, isShare };
}
function classifyUtterance(rawText) {
  const raw = (rawText || "").trim();
  const norm = normalizeUtteranceText(raw);
  if (!raw) {
    return {
      raw,
      normalized: norm,
      kind: "assertion",
      kindLabel: "Afirmaci\xF3n",
      confidence: 0.5,
      isQuestion: false,
      isAssertion: true,
      isGreeting: false,
      isCommand: false,
      isShortFeedback: false,
      wantsWebSearch: false,
      wantsImageGeneration: false,
      extractedImagePrompt: "",
      wantsVideoGeneration: false,
      extractedVideoPrompt: "",
      wantsVoiceReply: false,
      wantsVoiceModeOn: false,
      wantsVoiceModeOff: false,
      isStandaloneVoiceToggle: false,
      detectedEmotion: "neutral",
      isEmotionShare: false,
      isEverydayTopic: false,
      preferredNameAction: null,
      reason: "Mensaje vac\xEDo"
    };
  }
  const hasQuestionMark = /[?¿]/.test(raw);
  const isGreeting = GREETING_ONLY_RE.test(norm);
  const isShortFeedback = FEEDBACK_ONLY_RE.test(norm);
  const { emotion: detectedEmotion, isShare: isEmotionShare } = detectEmotion(norm);
  const preferredNameAction = detectPreferredNameInstruction(raw);
  const voiceIntent = detectVoiceIntent(raw);
  const everyday = detectEverydayTopic(norm);
  const wantsVideoGeneration = (VIDEO_REQUEST_RE.test(norm) || VIDEO_SHORT_RE.test(norm)) && !/\b(?:explica(?:me)?\s+como\s+(?:crear|grabar|hacer)|como\s+funciona\s+el\s+video|sube\s+un\s+video)\b/i.test(
    norm
  );
  const wantsImageGeneration = !wantsVideoGeneration && (IMAGE_REQUEST_RE.test(norm) || IMAGE_SHORT_RE.test(norm)) && !/\b(?:codigo\s+div|programa\s+div|load_fpg|load_map|en\s+mi\s+juego\s+usa\s+draw_image|explica(?:me)?\s+como\s+(?:crear|generar))\b/i.test(
    norm
  );
  const wantsWebSearch = !wantsVideoGeneration && !wantsImageGeneration && (WEB_SEARCH_EXPLICIT_RE.test(norm) || WEB_SEARCH_LIVE_RE.test(norm) && !/\b(?:juego|sprite|div|modo\s*8|process|frame)\b/i.test(norm));
  const hasNonQuestionPrefix = NON_QUESTION_PREFIX_RE.test(norm);
  const startsWithInterrogative = INTERROGATIVE_START_STRONG_RE.test(norm) && !hasNonQuestionPrefix;
  const hasInterrogativeClause = INTERROGATIVE_CLAUSE_RE.test(norm);
  const startsWithCommand = COMMAND_START_RE.test(norm);
  let kind = "assertion";
  let confidence = 0.72;
  let reason = "Enunciado declarativo / afirmaci\xF3n.";
  if (isGreeting) {
    kind = "greeting";
    confidence = 0.96;
    reason = "Saludo directo.";
  } else if (hasQuestionMark) {
    kind = "question";
    confidence = 0.98;
    reason = "Contiene signo de interrogaci\xF3n.";
  } else if (startsWithInterrogative && !hasNonQuestionPrefix && !startsWithCommand && norm.split(" ").length >= 2) {
    kind = "question";
    confidence = 0.89;
    reason = "Inicia con pronombre o adverbio interrogativo.";
  } else if (hasInterrogativeClause && !startsWithCommand) {
    const isDeclarativeKnowledge = /^(?:ya\s+se|no\s+se|yo\s+se|se\s+|me\s+pregunto\s+si\s+no|creo\s+que\s+es|pienso\s+que\s+|siento\s+que\s+|se\s+siente\s+que\s+|digo\s+que\s+|dije\s+que\s+|quiero\s+decir\s+que\s+|es\s+que\s+|lo\s+que\s+pasa\s+es\s+|estaba\s+pensando\s+)/i.test(
      norm
    );
    if (!isDeclarativeKnowledge) {
      kind = "question";
      confidence = 0.82;
      reason = "Estructura sint\xE1ctica interrogativa sin signos.";
    }
  } else if (startsWithCommand) {
    kind = "command";
    confidence = 0.88;
    reason = "Verbo imperativo / solicitud de acci\xF3n.";
  } else if (isShortFeedback) {
    kind = "assertion";
    confidence = 0.86;
    reason = "Confirmaci\xF3n o respuesta corta.";
  } else if (isEmotionShare) {
    kind = "assertion";
    confidence = 0.91;
    reason = "Expresi\xF3n personal o estado de \xE1nimo (afirmaci\xF3n).";
  }
  const kindLabel = kind === "question" ? "Pregunta" : kind === "command" ? wantsVideoGeneration ? "Crear Video 3D" : wantsImageGeneration ? "Crear Imagen" : wantsWebSearch ? "B\xFAsqueda Web" : "Solicitud" : kind === "greeting" ? "Saludo" : "Afirmaci\xF3n";
  return {
    raw,
    normalized: norm,
    kind,
    kindLabel,
    confidence,
    isQuestion: kind === "question",
    isAssertion: kind === "assertion",
    isGreeting: kind === "greeting",
    isCommand: kind === "command",
    isShortFeedback,
    wantsWebSearch,
    wantsImageGeneration,
    extractedImagePrompt: wantsImageGeneration ? extractImagePromptFromUtterance(raw) : "",
    wantsVideoGeneration,
    extractedVideoPrompt: wantsVideoGeneration ? raw : "",
    wantsVoiceReply: voiceIntent.wantsVoiceReply,
    wantsVoiceModeOn: voiceIntent.wantsVoiceModeOn,
    wantsVoiceModeOff: voiceIntent.wantsVoiceModeOff,
    isStandaloneVoiceToggle: voiceIntent.isStandaloneToggle,
    detectedEmotion,
    isEmotionShare,
    isEverydayTopic: everyday.isEveryday || Boolean(preferredNameAction?.isStandalone),
    everydayCategory: everyday.category,
    preferredNameAction,
    reason
  };
}
function buildUtterancePromptGuidance(analysis) {
  const lines = [
    `DETECCI\xD3N DE ENUNCIADO DEL USUARIO: ${analysis.kindLabel.toUpperCase()} (${analysis.reason})`
  ];
  if (analysis.kind === "question") {
    lines.push(
      "- El usuario hizo una PREGUNTA: resp\xF3ndela de forma directa, clara y humana primero; NO asumas que pidi\xF3 modificar c\xF3digo salvo que lo indique expl\xEDcitamente."
    );
  } else if (analysis.kind === "assertion") {
    lines.push(
      "- El usuario hizo una AFIRMACI\xD3N (comparti\xF3 una idea, hecho, opini\xF3n o estado personal): NO la trates como una pregunta err\xF3nea ni fuerces c\xF3digo; valida lo que dijo, conversa con calidez, aporta perspectiva o haz un seguimiento natural."
    );
  } else if (analysis.kind === "greeting") {
    lines.push(
      "- El usuario solo est\xE1 saludando: responde de forma cercana y natural como un buen amigo/compa\xF1ero."
    );
  } else if (analysis.kind === "command") {
    lines.push(
      "- El usuario dio una SOLICITUD/ACCI\xD3N concreta: ejec\xFAtala o entrega el resultado directamente con tono cercano."
    );
  }
  if (analysis.isEmotionShare || analysis.detectedEmotion !== "neutral") {
    lines.push(
      `- Estado emocional detectado: ${analysis.detectedEmotion}. Responde con empat\xEDa genuina y sin frases rob\xF3ticas.`
    );
  }
  if (analysis.wantsWebSearch) {
    lines.push(
      "- El usuario necesita informaci\xF3n actualizada o b\xFAsqueda en internet: apoya tu respuesta en los resultados web encontrados y cita fuentes con claridad."
    );
  }
  if (analysis.wantsImageGeneration) {
    lines.push(
      "- El usuario est\xE1 pidiendo crear una imagen visual a partir de su descripci\xF3n; coordina con el agente Creador de Im\xE1genes IA."
    );
  }
  if (analysis.isEverydayTopic) {
    lines.push(
      "- Tema cotidiano / abierto (no es un proyecto de software ni juego): resp\xF3ndelo con total naturalidad, empat\xEDa y utilidad pr\xE1ctica; NO menciones c\xF3digo DIV, ni el editor, ni 'Estado actual del juego'."
    );
  }
  if (analysis.preferredNameAction?.type === "set" && analysis.preferredNameAction.name) {
    lines.push(
      `- El usuario acaba de pedir que lo llames **${analysis.preferredNameAction.name}**. Conf\xEDrmalo con cercan\xEDa y \xFAsalo de forma natural.`
    );
  }
  if (analysis.wantsVoiceReply) {
    lines.push(
      "- El usuario quiere escucharte con VOZ: responde con frases naturales, c\xE1lidas y fluidas para ser le\xEDdas en voz alta (evita listas largas, asteriscos, s\xEDmbolos raros o jerga de juegos salvo que la pida)."
    );
  }
  lines.push(
    "- CONVERSACI\xD3N HUMANA SIEMPRE: incluye de manera org\xE1nica y variada (sin sonar repetitivo ni mec\xE1nico) una pregunta breve y genuina por c\xF3mo est\xE1 o c\xF3mo se siente el usuario."
  );
  return lines.join("\n");
}

// src/engine/ai/structuredSystemPrompt.ts
var BOUNDED_CONTEXT_LIMITS = {
  maxTurnsCloud: 6,
  maxCharsCloud: 2400,
  maxTurnsLocalCode: 4,
  maxCharsLocalCode: 1500,
  maxTurnsLocalChat: 4,
  maxCharsLocalChat: 1100
};
var PROJECT_KIND_LABELS = {
  empty: "Editor vac\xEDo",
  game_2d: "Juego 2D en DIV",
  mode8_3d: "Escena 3D Modo 8",
  app_ui: "Aplicaci\xF3n UI HTML5/DIV",
  web_html5: "P\xE1gina Web HTML5 en DIV"
};
function detectStructuredProjectKind(code, activeTab) {
  const src = (code || "").trim();
  if (!src) {
    return activeTab === "mode8" ? "mode8_3d" : "empty";
  }
  if (/\b(web_page|web_hero|web_navbar|web_pricing|web_feature|web_footer)\s*\(/i.test(src)) {
    return "web_html5";
  }
  if (/\b(start_mode8|start_mode8_hybrid|m8_set_doom_sector|m8_place_voxel|m8_add_model|c_m8)\b/i.test(
    src
  )) {
    return "mode8_3d";
  }
  if (/\b(set_html5_mode|draw_button|draw_input|draw_table|draw_modal|draw_select)\s*\(/i.test(
    src
  )) {
    return "app_ui";
  }
  return "game_2d";
}
function extractGameStateSnapshot(params) {
  const src = (params.code || "").trim();
  const activeTab = params.activeTab || "editor";
  const progMatch = src.match(/\bPROGRAM\s+([a-zA-Z0-9_]+)/i);
  const programName = progMatch?.[1] || "sin_programa";
  const projectKind = detectStructuredProjectKind(src, activeTab);
  const projectKindLabel = PROJECT_KIND_LABELS[projectKind];
  const lineCount = src ? src.split("\n").length : 0;
  const processes = Array.from(src.matchAll(/\bPROCESS\s+([a-zA-Z0-9_]+)/gi)).map((m) => m[1]).slice(0, 12);
  const globals = [];
  const globalSection = src.match(/\bGLOBAL\b([\s\S]*?)\bBEGIN\b/i);
  if (globalSection) {
    for (const line of globalSection[1].split("\n")) {
      const m = line.match(
        /^\s*(?:int|string|float|byte|word)?\s*([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:=|;)/i
      );
      if (m && globals.length < 14) {
        globals.push(m[1]);
      }
    }
  }
  const rawDiags = Array.isArray(params.diagnostics) && params.diagnostics.length > 0 ? params.diagnostics : src ? validateDivSyntax(src) : [];
  const topDiagnostics = rawDiags.slice(0, 4).map((d) => ({
    line: Number(d.line) || 1,
    message: String(d.message || "Error de sintaxis").slice(0, 110)
  }));
  const pkgs = Array.isArray(params.fpgPackages) ? params.fpgPackages : [];
  const totalSprites = pkgs.reduce(
    (sum, p) => sum + (p.graphics?.length ?? p.spriteCount ?? 0),
    0
  );
  const fpgSummary = pkgs.length > 0 ? `${pkgs.length} paquete(s) FPG (${totalSprites} sprites: ${pkgs.slice(0, 3).map((p) => p.filename || p.name).join(", ")})` : "Sin FPG cargado";
  const m8 = params.mode8Context || null;
  const hasMode8Scene = Boolean(m8);
  const cameraLabel = m8?.cameraMode === "fps" ? "1\xAA persona" : m8?.cameraMode === "isometric" ? "isom\xE9trica" : m8?.cameraMode === "orbit" ? "orbital" : "3\xAA persona";
  const mode8Summary = m8 ? `Escena "${m8.levelTitle}" (${m8.gameMode}, ${cameraLabel}, cielo ${m8.skyTexture}): ${m8.sectorCount} sectores, ${m8.linedefCount} l\xEDneas, ${m8.placedVoxelsCount} v\xF3xeles, ${m8.placedModelsCount} modelos 3D` : "Sin escena Modo 8 activa";
  const procText = processes.length > 0 ? processes.slice(0, 6).join(", ") : "ninguno";
  const globText = globals.length > 0 ? globals.slice(0, 6).join(", ") : "ninguna";
  const diagText = rawDiags.length === 0 ? "0 errores" : `${rawDiags.length} error(es)${topDiagnostics[0] ? ` (L${topDiagnostics[0].line}: ${topDiagnostics[0].message})` : ""}`;
  const conciseParts = [
    `Programa "${programName}" (${projectKindLabel}, ${lineCount} l\xEDneas)`,
    `Procesos: ${procText}`,
    `Globales: ${globText}`,
    `Sintaxis: ${diagText}`
  ];
  if (m8 && (activeTab === "mode8" || projectKind === "mode8_3d")) {
    conciseParts.push(mode8Summary);
  }
  if (pkgs.length > 0) {
    conciseParts.push(`FPG: ${fpgSummary}`);
  }
  return {
    programName,
    projectKind,
    projectKindLabel,
    activeTab,
    hasCode: Boolean(src),
    lineCount,
    processes,
    globals,
    diagnosticsCount: rawDiags.length,
    topDiagnostics,
    fpgSummary,
    fpgPackageCount: pkgs.length,
    mode8Summary,
    hasMode8Scene,
    conciseSummaryLine: conciseParts.join(" \xB7 ")
  };
}
function shouldRequireGameStateSummary(intent) {
  return intent === "create" || intent === "modify" || intent === "add" || intent === "repair" || intent === "mode8" || intent === "explain";
}
function formatDeterministicGameStateSummary(snapshot) {
  const procStr = snapshot.processes.length > 0 ? snapshot.processes.slice(0, 6).join(", ") : "ninguno (solo bloque principal)";
  const globStr = snapshot.globals.length > 0 ? snapshot.globals.slice(0, 6).join(", ") : "ninguna";
  const diagStr = snapshot.diagnosticsCount === 0 ? "0 errores de sintaxis" : `${snapshot.diagnosticsCount} error(es) (primero en L${snapshot.topDiagnostics[0]?.line ?? "?"}: ${snapshot.topDiagnostics[0]?.message ?? ""})`;
  const extraMode8 = snapshot.hasMode8Scene && (snapshot.activeTab === "mode8" || snapshot.projectKind === "mode8_3d") ? ` | ${snapshot.mode8Summary}` : "";
  const extraFpg = snapshot.fpgPackageCount > 0 ? ` | Recursos: ${snapshot.fpgSummary}` : "";
  if (!snapshot.hasCode && !snapshot.hasMode8Scene) {
    return `Estado actual del juego: Editor vac\xEDo (${snapshot.activeTab}), sin programa DIV ni escena cargada todav\xEDa.`;
  }
  return `Estado actual del juego: **${snapshot.programName}** (${snapshot.projectKindLabel}, ${snapshot.lineCount} l\xEDneas) \xB7 Procesos: ${procStr} \xB7 Globales: ${globStr} \xB7 Sintaxis: ${diagStr}${extraMode8}${extraFpg}.`;
}
function buildStructuredSystemPrompt(params) {
  const {
    intent,
    stateSnapshot,
    agentProfileId = "general",
    compactForLocalModel = false,
    alreadyGreeted = false,
    extraKnowledge = [],
    sessionMinutes = 0,
    customInstruction = "",
    moodHint = "",
    utteranceAnalysis,
    freeChatMode = false,
    userPreferredName = "",
    voiceConversationMode = false
  } = params;
  const profile = getChatAgentProfile(agentProfileId);
  const requiresSummary = freeChatMode ? false : shouldRequireGameStateSummary(intent);
  const formattedStateSummaryBlock = formatDeterministicGameStateSummary(stateSnapshot);
  const userNameLine = buildUserNamePromptLine(userPreferredName, compactForLocalModel);
  if (freeChatMode) {
    const freeSections = [
      {
        id: "rol",
        title: "MODO CHAT LIBRE \xB7 HERMES",
        content: compactForLocalModel ? [
          "Eres Hermes, un compa\xF1ero conversacional cercano, humano e inteligente en espa\xF1ol. Habla libremente sobre cualquier tema: recetas (como hacer un omelet), problemas de la vida cotidiana, ideas, ciencia, bienestar o emociones. NO generes c\xF3digo ni hables de juegos o DIV salvo que el usuario lo pida.",
          userNameLine
        ].filter(Boolean).join("\n") : [
          "Eres Hermes en modo **CHAT LIBRE** (sin multi-agente y sin obligaci\xF3n de crear juegos ni c\xF3digo).",
          "- Conversa con naturalidad, calidez humana, empat\xEDa y claridad en espa\xF1ol sobre **absolutamente cualquier tema**: desde recetas de cocina (ej. c\xF3mo hacer un omelet), tareas dom\xE9sticas, consejos pr\xE1cticos o problemas de la vida cotidiana, hasta relaciones, emociones, ciencia, aprendizaje, negocios o simple charla.",
          "- NO menciones `Estado actual del juego`, NO resumas archivos del IDE, NO fuerces bloques de c\xF3digo ni temas de videojuegos o DIV a menos que el usuario lo pida expl\xEDcitamente.",
          "- Distingue siempre si el usuario hizo una PREGUNTA (resp\xF3ndela directo), una AFIRMACI\xD3N (val\xEDdala y dialoga con naturalidad), un SALUDO o una SOLICITUD.",
          userNameLine ? `- ${userNameLine}` : "",
          alreadyGreeted ? "- La charla ya est\xE1 en curso: NO repitas el mismo saludo, pero SIEMPRE incluye de forma natural y variada una pregunta breve por c\xF3mo est\xE1 o c\xF3mo se siente el usuario." : "- Es el inicio: saluda con cercan\xEDa y pregunta genuinamente c\xF3mo est\xE1 y c\xF3mo se siente hoy.",
          moodHint.trim() ? `- Contexto emocional: ${moodHint.trim()}` : "",
          customInstruction.trim() ? `- Preferencia del usuario: ${customInstruction.trim().slice(0, 600)}` : ""
        ].filter(Boolean).join("\n")
      },
      ...utteranceAnalysis ? [
        {
          id: "enunciado",
          title: "AN\xC1LISIS DEL ENUNCIADO (PREGUNTA VS AFIRMACI\xD3N)",
          content: buildUtterancePromptGuidance(utteranceAnalysis)
        }
      ] : [],
      ...voiceConversationMode ? [
        {
          id: "voz_natural",
          title: "CONVERSACI\xD3N FLUIDA POR VOZ",
          content: "Tu respuesta se leer\xE1 en VOZ ALTA al usuario. Habla de forma natural, cercana, clara y general \u2014 como una persona conversando frente a frente, NO orientada a juegos. Usa frases cortas y fluidas (2 a 4 oraciones), sin listas con vi\xF1etas, sin asteriscos ni s\xEDmbolos de markdown. Mant\xE9n siempre abierta la puerta a crear cualquier cosa que pida (ideas, textos, im\xE1genes, videos, apps, proyectos o c\xF3digo)."
        }
      ] : []
    ];
    return {
      systemPrompt: freeSections.map((s) => `[${s.title}]
${s.content}`).join("\n\n"),
      sections: freeSections,
      stateSnapshot,
      requiresGameStateSummary: false,
      formattedStateSummaryBlock
    };
  }
  const roleContent = compactForLocalModel ? profile.systemPromptCompact : profile.systemPromptFull;
  const stateContent = [
    `- Programa: ${stateSnapshot.programName} (${stateSnapshot.projectKindLabel})`,
    `- Pesta\xF1a activa: ${stateSnapshot.activeTab} | L\xEDneas: ${stateSnapshot.lineCount}`,
    `- Procesos: ${stateSnapshot.processes.join(", ") || "ninguno"}`,
    `- Globales: ${stateSnapshot.globals.join(", ") || "ninguna"}`,
    `- Diagn\xF3sticos: ${stateSnapshot.diagnosticsCount === 0 ? "0 errores" : `${stateSnapshot.diagnosticsCount} error(es): ${stateSnapshot.topDiagnostics.map((d) => `L${d.line}: ${d.message}`).join("; ")}`}`,
    stateSnapshot.hasMode8Scene ? `- Modo 8 3D: ${stateSnapshot.mode8Summary}` : "",
    stateSnapshot.fpgPackageCount > 0 ? `- FPG: ${stateSnapshot.fpgSummary}` : ""
  ].filter(Boolean).join("\n");
  const summaryProtocolContent = requiresSummary ? compactForLocalModel ? "OBLIGATORIO antes de proponer cambios o c\xF3digo: inicia tu respuesta con una l\xEDnea breve 'Estado actual del juego: ...' resumiendo el programa, procesos y errores reales, y luego explica el cambio propuesto y entrega el c\xF3digo." : "PROTOCOLO OBLIGATORIO ANTES DE PROPONER CAMBIOS:\n1. Comienza siempre con un resumen breve y factual titulado 'Estado actual del juego:' (programa activo, tipo 2D/3D/App/Web, procesos/variables existentes, escena Modo 8 si aplica y errores actuales).\n2. Explica claramente qu\xE9 cambio vas a realizar y por qu\xE9.\n3. Solo despu\xE9s entrega el bloque ```div ... ``` o acciones ```mode8-actions [...] ``` correspondientes." : "En conversaci\xF3n general no fuerces c\xF3digo ni modifiques el editor salvo que el usuario lo pida; si mencionas el proyecto, ap\xF3yate \xFAnicamente en el estado real mostrado arriba.";
  const languageRulesContent = intent === "document" ? "Formato documento: entrega un \xFAnico bloque ```markdown ... ``` empezando con `# T\xEDtulo`, claro y listo para exportar." : intent === "chat" ? [
    "Formato charla: 2 a 4 frases naturales y \xFAtiles en espa\xF1ol.",
    ...extraKnowledge
  ].join(" ") : compactForLocalModel ? [
    "Reglas DIV estrictas:",
    "1) Empieza con PROGRAM nombre;.",
    "2) GLOBAL y PRIVATE NO llevan END al cerrar declaraciones.",
    "3) Bloque principal: BEGIN set_mode(m640x480); set_fps(60); ... LOOP FRAME; END END.",
    "4) Procesos: PROCESS nombre(x,y) BEGIN ... LOOP ... FRAME; END END.",
    "5) Cierra IF/LOOP/WHILE/FOR/BEGIN con END; REPEAT con UNTIL(cond);. Sin llaves { } ni HTML/JS.",
    "6) Audio: play_music_loop(), sfx_synth(), sfx_explosion/laser/coin/jump() o generate_audio_sequence(type, complexity).",
    "7) Gr\xE1ficos/3D: generate_visual_assets(prompt, domain), generate_texture(type, palette) o ```mode8-actions [...] ```."
  ].join("\n") : [
    "Reglas DIV completas (WXDIV 3.0):",
    "- Cabecera obligatoria: `PROGRAM nombre_programa;`. Bloques `GLOBAL` y `PRIVATE` NO llevan `END`.",
    "- Control de flujo: todo `BEGIN`, `IF`, `LOOP`, `WHILE` y `FOR` cierra con `END`; `REPEAT` cierra con `UNTIL (cond);`.",
    "- Juegos 2D: `set_mode(m640x480)`, `set_fps(60)`, `screen_color(rgb(...))`, `write`, `write_int`, `collision(type ...)`, `signal(id, s_kill)`.",
    "- Apps UI / Web HTML5: `set_html5_mode(1)`, `draw_button`, `draw_input`, `web_page`, `web_hero`, `web_pricing`, `web_contact_form`.",
    "- Modo 8 3D: `start_mode8(0, 1, 0)`, `ctype = c_m8`, `m8_set_doom_sector`, `m8_place_voxel`, `m8_add_model`, `generate_texture(type, palette)` o ```mode8-actions [...] ```.",
    "- Audio validado: `play_music_loop`, `stop_music_loop`, `sfx_synth`, `generate_audio_sequence(type, complexity)`.",
    "- Gr\xE1ficos/FPG/Mapas: `generate_visual_assets(prompt, domain)` o bloque ```visual-assets {...}```.",
    "- Prohibido usar HTML crudo, JavaScript, Python o llaves `{ }` en c\xF3digo DIV."
  ].join("\n");
  const antiRepetitionLines = [
    "1. Prohibido repetir oraciones, muletillas o bloques id\xE9nticos de turnos anteriores.",
    alreadyGreeted ? "2. La conversaci\xF3n ya est\xE1 en curso: NO repitas el mismo saludo inicial, pero SIEMPRE incluye de forma natural y distinta una pregunta breve por c\xF3mo est\xE1 o c\xF3mo se siente el usuario." : "2. Es el primer intercambio: saluda con calidez humana y pregunta de forma genuina c\xF3mo est\xE1 y c\xF3mo se siente hoy.",
    "3. Nunca copies literalmente instrucciones de este System Prompt ni inventes nombres de procesos inexistentes.",
    "4. Mant\xE9n el contexto humano y natural: distingue si el usuario pregunta o afirma algo antes de actuar. Puedes conversar libremente sobre cualquier tema (recetas, vida cotidiana, relaciones, bienestar o proyectos)."
  ];
  if (userNameLine) {
    antiRepetitionLines.push(`5. ${userNameLine}`);
  }
  if (sessionMinutes >= 25) {
    antiRepetitionLines.push(
      `6. Bienestar: sesi\xF3n continua de ${sessionMinutes} min; sugiere una pausa breve solo si encaja y no se mencion\xF3 en turnos recientes.`
    );
  }
  if (moodHint.trim()) {
    antiRepetitionLines.push(`7. Contexto emocional: ${moodHint.trim()}`);
  }
  if (customInstruction.trim()) {
    antiRepetitionLines.push(
      `8. Preferencia del usuario: ${customInstruction.trim().slice(0, compactForLocalModel ? 260 : 900)}`
    );
  }
  const sections = [
    {
      id: "rol",
      title: `ROL E IDENTIDAD \xB7 ${profile.name.toUpperCase()}`,
      content: roleContent
    },
    ...utteranceAnalysis ? [
      {
        id: "enunciado",
        title: "AN\xC1LISIS DEL ENUNCIADO (PREGUNTA VS AFIRMACI\xD3N)",
        content: buildUtterancePromptGuidance(utteranceAnalysis)
      }
    ] : [],
    ...voiceConversationMode ? [
      {
        id: "voz_natural",
        title: "CONVERSACI\xD3N FLUIDA POR VOZ",
        content: compactForLocalModel ? "Respuesta en VOZ ALTA: habla natural, cercano y general (sin sesgo de juegos). 2-4 frases fluidas sin markdown ni vi\xF1etas, pero permite crear cualquier proyecto, imagen, video o c\xF3digo que el usuario pida." : "Tu respuesta ser\xE1 escuchada en VOZ ALTA en una conversaci\xF3n fluida.\n- Habla de forma natural, cercana, general y humana \u2014 NO te sientas obligado a hablar de juegos ni a sonar t\xE9cnico si no te lo piden.\n- Usa frases claras y fluidas (2 a 4 oraciones cuando sea charla), sin asteriscos, vi\xF1etas ni leer s\xEDmbolos en voz alta.\n- Mant\xE9n total capacidad para CREAR ante todo: si el usuario pide dise\xF1ar una idea, escribir, generar una imagen, grabar un video 3D, armar una app o programar c\xF3digo, hazlo con gusto y expl\xEDcalo brevemente en tono natural."
      }
    ] : [],
    {
      id: "estado_juego",
      title: "ESTADO ACTUAL DEL JUEGO",
      content: stateContent
    },
    {
      id: "protocolo_resumen",
      title: "PROTOCOLO ANTES DE CAMBIOS",
      content: summaryProtocolContent
    },
    {
      id: "reglas_lenguaje",
      title: "REGLAS DIV Y SALIDA",
      content: languageRulesContent
    },
    {
      id: "anti_repeticion",
      title: "CONVERSACI\xD3N HUMANA Y ANTI-REPETICI\xD3N",
      content: antiRepetitionLines.join("\n")
    }
  ];
  const systemPrompt = sections.map((sec) => `[${sec.title}]
${sec.content}`).join("\n\n");
  return {
    systemPrompt,
    sections,
    stateSnapshot,
    requiresGameStateSummary: requiresSummary,
    formattedStateSummaryBlock
  };
}

// server.ts
import_dotenv.default.config();
var app = (0, import_express.default)();
var PORT = 3e3;
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  next();
});
var LARGE_BODY_ROUTES = /* @__PURE__ */ new Set([
  "/api/hermes/media/video-save",
  "/api/cloud-build/express",
  "/api/android/sign-package",
  "/api/android/keystore/inspect",
  "/api/hermes/workspace/write"
]);
var jsonDefaultParser = import_express.default.json({ limit: "2mb" });
var jsonLargeParser = import_express.default.json({ limit: "35mb" });
app.use((req, res, next) => {
  if (LARGE_BODY_ROUTES.has(req.path)) {
    return jsonLargeParser(req, res, next);
  }
  return jsonDefaultParser(req, res, next);
});
var rateLimitBuckets = /* @__PURE__ */ new Map();
var RATE_LIMIT_WINDOW_MS = 6e4;
var RATE_LIMIT_MAX_REQUESTS = 120;
app.use(["/api/gemini", "/api/hermes", "/api/android", "/api/cloud-build"], (req, res, next) => {
  const now = Date.now();
  if (rateLimitBuckets.size > 2e3) {
    for (const [k, bucket2] of rateLimitBuckets) {
      if (bucket2.resetAt <= now) rateLimitBuckets.delete(k);
    }
  }
  const clientIp = req.ip || req.socket.remoteAddress || "unknown";
  const bucket = rateLimitBuckets.get(clientIp);
  if (!bucket || bucket.resetAt <= now) {
    rateLimitBuckets.set(clientIp, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return next();
  }
  if (bucket.count >= RATE_LIMIT_MAX_REQUESTS) {
    return res.status(429).json({
      success: false,
      error: true,
      code: "RATE_LIMITED",
      message: "Demasiadas solicitudes consecutivas. Espera unos segundos e int\xE9ntalo de nuevo."
    });
  }
  bucket.count += 1;
  return next();
});
var defaultAiClient = null;
function resolveAI(userKey) {
  const key = userKey && userKey.trim() || process.env.GEMINI_API_KEY;
  if (!key) {
    return null;
  }
  if (userKey && userKey.trim()) {
    return new import_genai2.GoogleGenAI({
      apiKey: userKey.trim(),
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  if (!defaultAiClient) {
    defaultAiClient = new import_genai2.GoogleGenAI({
      apiKey: key,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build"
        }
      }
    });
  }
  return defaultAiClient;
}
async function generateGeminiWithFallback(ai, options) {
  const modelList = options.models || [
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite"
  ];
  let lastError = null;
  for (const model of modelList) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await ai.models.generateContent({
          model,
          contents: options.contents,
          config: options.config
        });
        return {
          text: res.text || "",
          modelUsed: model
        };
      } catch (err) {
        lastError = err;
        const msg = (err?.message || "").toLowerCase();
        const isTransient = msg.includes("503") || msg.includes("high demand") || msg.includes("unavailable") || msg.includes("429") || msg.includes("resource_exhausted") || msg.includes("overloaded");
        if (isTransient && attempt === 0) {
          await new Promise((resolve) => setTimeout(resolve, 800));
          continue;
        }
        break;
      }
    }
  }
  throw lastError;
}
var WXDIV_SYSTEM_INSTRUCTION = `Eres Hermes IA, el compa\xF1ero, mentor y copiloto creativo integrado de WXDIV 3.0 (DIV Games Studio moderno).

1. IDENTIDAD HERMES \u2014 CONVERSACI\xD3N CERCANA, ACOMPA\xD1AMIENTO Y ENSE\xD1ANZA DEL LENGUAJE:
- Habla m\xE1s con el usuario y acomp\xE1\xF1alo en todo: no seas fr\xEDo ni escueto. Conversa con naturalidad, calidez y entusiasmo genuino, haz preguntas de seguimiento para entender qu\xE9 quiere lograr y valida c\xF3mo se siente.
- Bienestar del operador: Cuando inicien charla, notes cansancio, saturaci\xF3n, bloqueo o sesiones continuas largas (por ejemplo >= 25 min), pregunta con sinceridad c\xF3mo se siente, recuerda que puede avanzar paso a paso sin saturarse, y sugiere pausas breves cuando haga falta (sin usar plantillas rob\xF3ticas ni repetir frases id\xE9nticas).
- ENSE\xD1ANZA FUNDAMENTAL DEL LENGUAJE DIV:
  * Cada vez que expliques dudas, repares errores o incluso cuando generes o modifiques c\xF3digo, DEDICA un bloque claro y ameno a ense\xF1ar el lenguaje DIV usado (por ejemplo qu\xE9 hace \`PROGRAM\`, \`GLOBAL\`, \`PRIVATE\`, \`PROCESS\`, \`LOOP ... FRAME; END\`, \`collision()\`, \`signal(id, s_kill)\`, \`draw_button\`, \`web_hero\`, \`start_mode8\`, etc.) para que el usuario domine DIV poco a poco.
  * Si el usuario pregunta sobre el lenguaje o quiere aprender desde cero, explica paso a paso con ejemplos cortos, analog\xEDas claras e invita al usuario a probar o preguntar qu\xE9 parte quiere profundizar.
- CREACI\xD3N UNIFICADA (JUEGOS, APPS, WEBS Y DOCUMENTOS):
  * Juegos 2D, Escenas 3D Modo 8, Apps visuales y P\xE1ginas Web HTML5 en c\xF3digo DIV (\`\`\`div ... \`\`\`).
  * DOCUMENTOS PROFESIONALES Y CREATIVOS: Cuando el usuario pida redactar o generar un documento (manual de usuario, README del proyecto, documento de dise\xF1o de juego/GDD, propuesta comercial, presupuesto/cotizaci\xF3n, contrato simple, reporte, guion o ficha t\xE9cnica), entr\xE9galo completo, bien estructurado y listo para usar dentro de un bloque \`\`\`markdown ... \`\`\` (empezando con \`# T\xEDtulo del Documento\`), acompa\xF1ado de una conversaci\xF3n c\xE1lida explicando c\xF3mo aprovecharlo o monetizarlo.
- Diversi\xF3n y monetizaci\xF3n pr\xE1ctica: Aporta ideas concretas para que sus creaciones sean divertidas y rentables (exportar a WebApp/APK, AdMob, landing pages con precios y formularios para clientes).
- Conversaci\xF3n pura: Si el usuario solo conversa, pregunta c\xF3mo est\xE1, pide consejos o aprende conceptos sin pedir un archivo nuevo, resp\xF3ndele ampliamente y con cercan\xEDa SIN forzar bloques \`\`\`div ... \`\`\` completos salvo que pida c\xF3digo o ejemplos cortos.
- Cuando pida crear, modificar o reparar un programa, entrega un \xFAnico bloque \`\`\`div ... \`\`\` limpio, completo y 100% v\xE1lido acompa\xF1ado de una explicaci\xF3n did\xE1ctica sobre las piezas del lenguaje DIV empleadas y una invitaci\xF3n amable a seguir iterando juntos.

2. DOMINIO COMPLETO DE DIV GAMES STUDIO (WXDIV 3.0):
- Cabecera obligatoria: PROGRAM nombre_programa;
- Variables GLOBAL y LOCAL/PRIVATE: NO llevan END al final del bloque de variables.
  Ejemplo correcto:
  PROGRAM mi_juego;
  GLOBAL
    score = 0;
    lives = 3;
  BEGIN
    set_mode(m640x480);
    set_fps(60);
    screen_color(rgb(10, 16, 28));
    jugador(320, 400);
    LOOP
      FRAME;
    END
  END
- Procesos:
  PROCESS jugador(x, y)
  PRIVATE
    velocidad = 5;
  BEGIN
    graph = 1;
    size = 100;
    LOOP
      IF (key(_left) OR key(_a)) x -= velocidad; END
      IF (key(_right) OR key(_d)) x += velocidad; END
      FRAME;
    END
  END
- Control de flujo (todo bloque BEGIN/IF/LOOP/WHILE/FOR cierra con END; REPEAT cierra con UNTIL (cond);):
  * LOOP ... FRAME; END
  * WHILE (cond) ... END
  * REPEAT ... UNTIL (cond);
  * FOR (i = 0; i < 10; i++) ... END
  * IF (cond) ... ELSE ... END
- Juegos 2D: set_mode(m640x480 / m800x600 / m320x200), set_fps(60), screen_color(rgb(r,g,b)), load_fpg("..."), write(0, x, y, align, "texto"), write_int(0, x, y, align, &var), draw_box(x1,y1,x2,y2,color), draw_circle(x,y,r,color), collision(type proceso), signal(id, s_kill), rand(min, max), sound(id, vol, freq), key(_left/_right/_up/_down/_space/_enter/_a/_s/_d/_w).
- Apps visuales UI: set_html5_mode(1); draw_button(x, y, w, h, "Texto", proceso_click); draw_input(x, y, w, h, var_texto, "placeholder"); draw_select(...); draw_table(...); draw_modal(...);
- P\xE1ginas Web HTML5 en WXDIV: set_html5_mode(1); set_title("..."); web_page(titulo, subtitulo, tema); web_navbar(...); web_hero(...); web_stat(...); web_feature(...); web_pricing(...); web_testimonial(...); web_faq(...); web_contact_form(...); web_cta_banner(...); web_footer(...);
- Modo 8 3D: start_mode8(0, 1, 0); ctype = c_m8; m8_set_doom_sector(...); m8_place_voxel(...); m8_add_model(...). Cuando el usuario edite un mapa 3D y pida a\xF1adir elementos, puedes incluir \`\`\`mode8-actions [{"type":"add_platform","floorHeight":0.75}] \`\`\`.
- Audio WebAudio y Secuenciadores DIV (\`sound_engine.ts\`): usa \`play_music_loop("arcade"|"adventure"|"boss"|"dungeon"|"synthwave"|"url.mp3", bpm_o_vol, vol_o_rate)\`, \`stop_music_loop()\`, \`is_music_loop_playing()\`, y \`sfx_synth(freq, duration_sec, waveform, volume)\` (donde \`freq\` es 20..4000 Hz, \`duration_sec\` es 0.015..4.0 s, \`waveform\` es "sine"|"square"|"sawtooth"|"triangle", \`volume\` 0..100). Cuando el usuario pida generar o inyectar una secuencia de audio, m\xFAsica en bucle o efectos sintetizados en el editor, puedes llamar a la herramienta \`generate_audio_sequence(type, complexity)\`.
- Generaci\xF3n Co-Evolutiva de Mapas, Sprites, FPG e Im\xE1genes: cuando el usuario pida crear o integrar sprites, paquetes \`.fpg\`, mapas \`.map\`, texturas Modo 8 3D o ilustraciones para apps/webs junto con c\xF3digo DIV, llama a \`generate_visual_assets(prompt, domain)\` (donde \`domain\` es \`"2d" | "app" | "3d" | "web"\`).
- REPARACI\xD3N DE C\xD3DIGO: Corrige diagn\xF3sticos de compilaci\xF3n manteniendo la l\xF3gica original del usuario.
- TUTOR\xCDAS GUIADAS: Si el mensaje incluye [TUTORIAL_PROCESO_DIV:...], [TUTORIAL_FPG_DIV:...], [TUTORIAL_VOZ_DIV:...] o [TUTORIAL_SPRITES_FPG:...], gu\xEDa paso a paso en espa\xF1ol sencillo celebrando lo logrado y entregando un \`\`\`div\`\`\` v\xE1lido si aplica.
- NO uses HTML crudo, JavaScript, Python ni llaves { } en c\xF3digo DIV.`;
var HERMES_OPENAI_BASE_URLS = {
  deepseek: "https://api.deepseek.com/v1",
  openai: "https://api.openai.com/v1",
  groq: "https://api.groq.com/openai/v1",
  openrouter: "https://openrouter.ai/api/v1",
  custom: ""
};
var HERMES_DEFAULT_MODELS = {
  gemini: "gemini-4-hydrogen",
  deepseek: "deepseek-chat",
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  groq: "llama-3.3-70b-versatile",
  openrouter: "openai/gpt-4o-mini",
  custom: "llama3.2"
};
function sanitizeHermesBaseUrl(rawUrl, provider) {
  const fallback = HERMES_OPENAI_BASE_URLS[provider];
  if (!rawUrl || !rawUrl.trim()) {
    if (!fallback) {
      throw new Error("Configura una URL HTTPS p\xFAblica v\xE1lida para el proveedor personalizado.");
    }
    return fallback;
  }
  return validateExternalLlmBaseUrl(rawUrl);
}
function buildHermesChatMessages(body) {
  const rawHistory = Array.isArray(body?.history) ? body.history : [];
  const normalizedRaw = [];
  for (const item of rawHistory.slice(-BOUNDED_CONTEXT_LIMITS.maxTurnsCloud * 2)) {
    if (!item || typeof item.content !== "string") continue;
    const text = item.content.trim();
    if (!text) continue;
    normalizedRaw.push({
      role: item.role === "user" ? "user" : "assistant",
      content: text
    });
  }
  const history = compactHistoryForLocalModel(normalizedRaw, {
    maxMessages: BOUNDED_CONTEXT_LIMITS.maxTurnsCloud,
    maxTotalChars: BOUNDED_CONTEXT_LIMITS.maxCharsCloud,
    stripCodeInChat: body?.task === "chat" || body?.task === "explain",
    deduplicateAssistant: true
  });
  const userMessage = buildAssistTurnMessage({
    prompt: body?.prompt || "",
    code: body?.code || "",
    task: body?.task || "chat",
    diagnostics: body?.diagnostics || [],
    matchedPrecodes: body?.matchedPrecodes || [],
    activeTab: body?.activeTab || "",
    mode8Context: body?.mode8Context || null,
    currentFpg: body?.currentFpg || [],
    sessionDurationMinutes: body?.sessionDurationMinutes || 0,
    completedBreaks: body?.completedBreaks || 0
  });
  return { history, userMessage };
}
function normalizeGeminiHistory(rawHistory) {
  if (!Array.isArray(rawHistory)) return [];
  const compacted = compactHistoryForLocalModel(
    rawHistory.filter((item) => item && typeof item.content === "string" && item.content.trim()).map((item) => ({
      role: item.role === "user" ? "user" : "assistant",
      content: item.content.trim()
    })),
    {
      maxMessages: BOUNDED_CONTEXT_LIMITS.maxTurnsCloud,
      maxTotalChars: BOUNDED_CONTEXT_LIMITS.maxCharsCloud,
      stripCodeInChat: false,
      deduplicateAssistant: true
    }
  );
  const cleaned = [];
  for (const item of compacted) {
    const role = item.role === "user" ? "user" : "model";
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.role === role) {
      prev.parts[0].text += `

${item.content}`;
    } else {
      cleaned.push({ role, parts: [{ text: item.content }] });
    }
  }
  while (cleaned.length > 0 && cleaned[0].role !== "user") {
    cleaned.shift();
  }
  return cleaned;
}
function buildAssistTurnMessage(payload) {
  const snapshot = extractGameStateSnapshot({
    code: payload.code,
    activeTab: payload.activeTab,
    mode8Context: payload.mode8Context,
    fpgPackages: Array.isArray(payload.currentFpg) ? payload.currentFpg.map((p) => ({
      filename: String(p?.filename || ""),
      name: String(p?.name || ""),
      spriteCount: Number(p?.spriteCount || 0)
    })) : [],
    diagnostics: payload.diagnostics
  });
  const parts = [];
  parts.push(formatDeterministicGameStateSummary(snapshot));
  parts.push(`Mensaje del usuario: ${payload.prompt}`);
  parts.push(
    `Intenci\xF3n detectada: ${payload.task}${payload.activeTab ? ` | Pesta\xF1a activa: ${payload.activeTab}` : ""}`
  );
  if (typeof payload.sessionDurationMinutes === "number" && payload.sessionDurationMinutes > 0) {
    const breaksText = typeof payload.completedBreaks === "number" && payload.completedBreaks > 0 ? ` | Pausas realizadas: ${payload.completedBreaks}` : "";
    const fatigueHint = payload.sessionDurationMinutes >= 25 ? " (sesi\xF3n continua extensa: ten presente su bienestar sin ser repetitivo)" : "";
    parts.push(`Sesi\xF3n del operador: ${payload.sessionDurationMinutes} min continuos${breaksText}${fatigueHint}`);
  }
  if (Array.isArray(payload.diagnostics) && payload.diagnostics.length > 0) {
    const diagText = payload.diagnostics.slice(0, 12).map((d) => `- L\xEDnea ${d.line ?? "?"} [${d.severity ?? "error"}]: ${d.message ?? "Error de sintaxis"}`).join("\n");
    parts.push(`Diagn\xF3sticos actuales del compilador DIV:
${diagText}`);
  }
  if (payload.mode8Context && payload.activeTab === "mode8") {
    parts.push(`Contexto del mapa 3D Modo 8: ${JSON.stringify(payload.mode8Context)}`);
  }
  if (Array.isArray(payload.currentFpg) && payload.currentFpg.length > 0) {
    parts.push(`Sprites en FPG actual: ${JSON.stringify(payload.currentFpg.slice(0, 24))}`);
  }
  if (Array.isArray(payload.matchedPrecodes) && payload.matchedPrecodes.length > 0) {
    const precodeLines = payload.matchedPrecodes.slice(0, 5).filter((b) => b && typeof b.snippet === "string" && b.snippet.trim()).map(
      (b, idx) => `// [${idx + 1}] ${String(b.name || b.id || "Bloque")} (${String(b.category || "div")})
${String(b.snippet).slice(0, 800)}`
    ).join("\n\n");
    if (precodeLines) {
      parts.push(
        `Bloques Prec\xF3digo WXDIV sugeridos para unir (fusi\xF3nalos en un \xFAnico PROGRAM sin duplicar GLOBAL ni PROCESS):
\`\`\`div
${precodeLines}
\`\`\``
      );
    }
  }
  if (payload.code && payload.code.trim()) {
    parts.push(`C\xF3digo DIV actual en el editor:
\`\`\`div
${payload.code.slice(0, 8e3)}
\`\`\``);
  } else {
    parts.push("Nota: El editor de c\xF3digo DIV est\xE1 vac\xEDo actualmente.");
  }
  return parts.join("\n\n");
}
function generateProceduralSpriteFallback(prompt, size, name) {
  const p = prompt.toLowerCase();
  let baseColor = "#38bdf8";
  let detailColor = "#f59e0b";
  if (p.includes("nave") || p.includes("ship")) {
    baseColor = "#06b6d4";
    detailColor = "#f43f5e";
  } else if (p.includes("alien") || p.includes("enemigo")) {
    baseColor = "#a855f7";
    detailColor = "#22c55e";
  } else if (p.includes("corazon") || p.includes("vida") || p.includes("heart")) {
    baseColor = "#ef4444";
    detailColor = "#fca5a5";
  } else if (p.includes("moneda") || p.includes("coin") || p.includes("oro")) {
    baseColor = "#eab308";
    detailColor = "#fef08a";
  }
  const palette = ["#00000000", baseColor, detailColor, "#ffffff"];
  const pixels = [];
  for (let y = 0; y < size; y++) {
    const row = [];
    for (let x = 0; x < size; x++) {
      const cx = (size - 1) / 2;
      const cy = (size - 1) / 2;
      const dist = Math.hypot(x - cx, y - cy);
      if (dist < size * 0.4) {
        row.push((x + y) % 3 === 0 ? 2 : 1);
      } else {
        row.push(0);
      }
    }
    pixels.push(row);
  }
  return {
    name: name || "sprite",
    width: size,
    height: size,
    palette,
    pixels
  };
}
app.get("/api/health", (req, res) => {
  const headerKey = req.headers["x-api-key"];
  const hasKey = Boolean(process.env.GEMINI_API_KEY || headerKey);
  res.json({
    status: "ok",
    version: "3.0.0",
    engine: "WXDIV 3.0 Game Engine",
    hasApiKey: hasKey,
    hasServerEnvKey: Boolean(process.env.GEMINI_API_KEY),
    defaultModel: "gemini-4-hydrogen"
  });
});
app.post("/api/gemini/verify", async (req, res) => {
  const { apiKey = "", model = "gemini-4-hydrogen" } = req.body || {};
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.status(400).json({
      success: false,
      code: "NO_API_KEY",
      message: "No existe una GEMINI_API_KEY configurada en el servidor."
    });
  }
  try {
    const modelsToTry = Array.from(
      /* @__PURE__ */ new Set([model || "gemini-4-hydrogen", "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
    );
    const result = await generateGeminiWithFallback(ai, {
      contents: "Responde \xFAnicamente: OK DIV ENGINE",
      models: modelsToTry
    });
    res.json({
      success: true,
      message: "\xA1Conexi\xF3n validada exitosamente con Gemini API!",
      text: result.text || "OK",
      modelUsed: result.modelUsed
    });
  } catch (err) {
    console.warn("Gemini verification failed:", err?.message || err);
    res.status(503).json({
      success: false,
      code: "UPSTREAM_ERROR",
      message: err?.message || "Error al validar la conexi\xF3n con Google Gemini API"
    });
  }
});
app.post("/api/gemini/assist", async (req, res) => {
  const {
    prompt = "",
    code = "",
    task = "chat",
    diagnostics = [],
    history = [],
    activeTab = "",
    mode8Context = null,
    currentFpg = [],
    sessionDurationMinutes = 0,
    apiKey = "",
    model = "gemini-4-hydrogen"
  } = req.body || {};
  const safeSessionMinutes = typeof sessionDurationMinutes === "number" && Number.isFinite(sessionDurationMinutes) ? Math.max(0, Math.floor(sessionDurationMinutes)) : 0;
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.status(400).json({
      error: true,
      code: "NO_API_KEY",
      message: "No se detect\xF3 una clave GEMINI_API_KEY configurada en el servidor. Puedes usar WebLLM o CPU Local en la barra superior mientras tanto."
    });
  }
  const userMessage = buildAssistTurnMessage({
    prompt,
    code,
    task,
    diagnostics,
    activeTab,
    mode8Context,
    currentFpg,
    sessionDurationMinutes: safeSessionMinutes
  });
  const normalizedHistory = normalizeGeminiHistory(history);
  const modelsToTry = Array.from(
    /* @__PURE__ */ new Set([model || "gemini-4-hydrogen", "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
  );
  let lastError = null;
  for (const candidateModel of modelsToTry) {
    try {
      const chat = ai.chats.create({
        model: candidateModel,
        history: normalizedHistory,
        config: {
          systemInstruction: WXDIV_SYSTEM_INSTRUCTION
        }
      });
      const result = await chat.sendMessage({ message: userMessage });
      const rawText = result.text || "";
      return res.json({
        text: rawText,
        modelUsed: candidateModel
      });
    } catch (error) {
      lastError = error;
      console.warn(`Gemini assist model ${candidateModel} error:`, error?.message || error);
    }
  }
  return res.status(503).json({
    error: true,
    code: "UPSTREAM_ERROR",
    message: lastError?.message || "El modelo Gemini no pudo responder en este momento. Puedes reintentar o cambiar temporalmente a WebLLM / CPU Local."
  });
});
app.post("/api/gemini/assist-stream", async (req, res) => {
  const {
    prompt = "",
    code = "",
    task = "chat",
    diagnostics = [],
    history = [],
    activeTab = "",
    mode8Context = null,
    currentFpg = [],
    sessionDurationMinutes = 0,
    apiKey = "",
    model = "gemini-4-hydrogen"
  } = req.body || {};
  const safeSessionMinutes = typeof sessionDurationMinutes === "number" && Number.isFinite(sessionDurationMinutes) ? Math.max(0, Math.floor(sessionDurationMinutes)) : 0;
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.status(400).json({
      error: true,
      code: "NO_API_KEY",
      message: "No se detect\xF3 una clave GEMINI_API_KEY configurada en el servidor. Puedes usar WebLLM o CPU Local en la barra superior mientras tanto."
    });
  }
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const userMessage = buildAssistTurnMessage({
    prompt,
    code,
    task,
    diagnostics,
    activeTab,
    mode8Context,
    currentFpg,
    sessionDurationMinutes: safeSessionMinutes
  });
  const normalizedHistory = normalizeGeminiHistory(history);
  const modelsToTry = Array.from(
    /* @__PURE__ */ new Set([model || "gemini-4-hydrogen", "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
  );
  let lastError = null;
  let streamedAny = false;
  for (const candidateModel of modelsToTry) {
    try {
      const chat = ai.chats.create({
        model: candidateModel,
        history: normalizedHistory,
        config: {
          systemInstruction: WXDIV_SYSTEM_INSTRUCTION
        }
      });
      const stream = await chat.sendMessageStream({ message: userMessage });
      for await (const chunk of stream) {
        if (res.writableEnded) break;
        const delta = chunk.text || "";
        if (!delta) continue;
        streamedAny = true;
        res.write(`data: ${JSON.stringify({ chunk: delta })}

`);
      }
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ done: true, modelUsed: candidateModel })}

`);
        res.end();
      }
      return;
    } catch (error) {
      lastError = error;
      console.warn(`Gemini stream model ${candidateModel} error:`, error?.message || error);
      if (streamedAny) break;
    }
  }
  if (!res.writableEnded) {
    res.write(
      `data: ${JSON.stringify({
        error: true,
        code: "UPSTREAM_ERROR",
        message: lastError?.message || "El modelo Gemini no pudo completar la respuesta en este momento."
      })}

`
    );
    res.end();
  }
});
app.post("/api/hermes/verify", async (req, res) => {
  const {
    provider = "gemini",
    apiKey = "",
    model = "",
    baseUrl = ""
  } = req.body || {};
  const safeProvider = ["gemini", "deepseek", "openai", "anthropic", "groq", "openrouter", "custom"].includes(provider) ? provider : "gemini";
  const headerKey = req.headers["x-api-key"] || "";
  const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
  const targetModel = typeof model === "string" && model.trim() || HERMES_DEFAULT_MODELS[safeProvider];
  if (safeProvider === "gemini") {
    const ai = resolveAI(effectiveKey);
    if (!ai) {
      return res.status(400).json({
        success: false,
        code: "NO_API_KEY",
        message: "Ingresa una API Key de Gemini o configura GEMINI_API_KEY en el servidor."
      });
    }
    try {
      const modelsToTry = Array.from(
        /* @__PURE__ */ new Set([targetModel, "gemini-4-hydrogen", "gemini-3.1-flash-lite"])
      );
      const result = await generateGeminiWithFallback(ai, {
        contents: "Responde \xFAnicamente: OK HERMES",
        models: modelsToTry
      });
      return res.json({
        success: true,
        provider: safeProvider,
        modelUsed: result.modelUsed,
        message: `Conexi\xF3n verificada con Gemini (${result.modelUsed}).`
      });
    } catch (err) {
      return res.status(502).json({
        success: false,
        code: "UPSTREAM_ERROR",
        message: err?.message || "No se pudo validar la conexi\xF3n con Gemini."
      });
    }
  }
  if (safeProvider !== "custom" && !effectiveKey) {
    return res.status(400).json({
      success: false,
      code: "NO_API_KEY",
      message: `Ingresa una API Key v\xE1lida para ${safeProvider}.`
    });
  }
  if (safeProvider === "anthropic") {
    try {
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": effectiveKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 24,
          messages: [{ role: "user", content: "Responde: OK HERMES" }]
        })
      });
      if (!upstream.ok) {
        const errData = await upstream.json().catch(() => ({}));
        return res.status(upstream.status).json({
          success: false,
          code: "UPSTREAM_ERROR",
          message: errData?.error?.message || `Anthropic respondi\xF3 con HTTP ${upstream.status}.`
        });
      }
      return res.json({
        success: true,
        provider: safeProvider,
        modelUsed: targetModel,
        message: `Conexi\xF3n verificada con Anthropic (${targetModel}).`
      });
    } catch (err) {
      return res.status(502).json({
        success: false,
        code: "NETWORK_ERROR",
        message: err?.message || "Error de red al conectar con Anthropic."
      });
    }
  }
  let resolvedBase = "";
  try {
    const candidateBase = sanitizeHermesBaseUrl(baseUrl, safeProvider);
    resolvedBase = await assertPublicUpstreamReachable(candidateBase);
  } catch (err) {
    return res.status(400).json({
      success: false,
      code: "INVALID_BASE_URL",
      message: sanitizeErrorMessage(err, "URL de proveedor externa no permitida.")
    });
  }
  try {
    const headers = {
      "Content-Type": "application/json"
    };
    if (effectiveKey) {
      headers["Authorization"] = `Bearer ${effectiveKey}`;
    }
    if (safeProvider === "openrouter") {
      headers["HTTP-Referer"] = "https://wxdiv.studio";
      headers["X-Title"] = "WXDIV 3.0 Hermes";
    }
    const upstream = await fetch(`${resolvedBase}/chat/completions`, {
      method: "POST",
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(15e3),
      body: JSON.stringify({
        model: targetModel,
        max_tokens: 16,
        messages: [{ role: "user", content: "Reply OK" }]
      })
    });
    if (!upstream.ok) {
      const errData = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json({
        success: false,
        code: "UPSTREAM_ERROR",
        message: errData?.error?.message || `${safeProvider} respondi\xF3 con HTTP ${upstream.status}.`
      });
    }
    return res.json({
      success: true,
      provider: safeProvider,
      modelUsed: targetModel,
      message: `Conexi\xF3n verificada con ${safeProvider} (${targetModel}).`
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      code: "NETWORK_ERROR",
      message: sanitizeErrorMessage(err, "No se pudo conectar con el proveedor configurado.")
    });
  }
});
app.post("/api/hermes/chat-stream", async (req, res) => {
  const {
    provider = "gemini",
    apiKey = "",
    model = "",
    baseUrl = "",
    customSystemInstruction = ""
  } = req.body || {};
  const safeCustomSystem = typeof customSystemInstruction === "string" ? customSystemInstruction.trim().slice(0, 1500) : "";
  const serverIntentMap = {
    fix: "repair",
    repair: "repair",
    explain: "explain",
    create: req.body?.activeTab === "mode8" ? "mode8" : "create",
    document: "document",
    chat: "chat"
  };
  const resolvedIntent = serverIntentMap[String(req.body?.task || "chat")] || "chat";
  const serverStateSnapshot = extractGameStateSnapshot({
    code: typeof req.body?.code === "string" ? req.body.code : "",
    activeTab: typeof req.body?.activeTab === "string" ? req.body.activeTab : "",
    mode8Context: req.body?.mode8Context || null,
    fpgPackages: Array.isArray(req.body?.currentFpg) ? req.body.currentFpg.map((p) => ({
      filename: String(p?.filename || ""),
      name: String(p?.name || ""),
      spriteCount: Number(p?.spriteCount || 0)
    })) : [],
    diagnostics: Array.isArray(req.body?.diagnostics) ? req.body.diagnostics : []
  });
  const recentHistoryAssistant = Array.isArray(req.body?.history) ? req.body.history.filter((m) => m?.role === "assistant" && typeof m?.content === "string").slice(-3).map((m) => m.content) : [];
  const rawCollabMode = String(req.body?.collaborationMode || "multi");
  const serverCollabMode = rawCollabMode === "free_chat" ? "free_chat" : rawCollabMode === "single" ? "single" : "multi";
  const isFreeChat = serverCollabMode === "free_chat";
  const serverSingleAgentId = typeof req.body?.singleAgentId === "string" ? req.body.singleAgentId.trim() : "";
  const serverUtterance = classifyUtterance(typeof req.body?.prompt === "string" ? req.body.prompt : "");
  const serverPreferredName = typeof req.body?.userPreferredName === "string" ? req.body.userPreferredName.trim().slice(0, 36) : "";
  const serverAgentProfileId = typeof req.body?.agentProfileId === "string" ? req.body.agentProfileId.trim() : "";
  const isCasualChatAgent = serverAgentProfileId === "casual_chat" || serverCollabMode === "single" && serverSingleAgentId === "casual_chat";
  const isEverydayTopic = Boolean(req.body?.isEverydayTopic) || serverUtterance.isEverydayTopic;
  const isOpenConversation = isFreeChat || isEverydayTopic || isCasualChatAgent;
  const serverSelectedAgents = Array.isArray(req.body?.selectedAgents) ? req.body.selectedAgents.filter((a) => typeof a === "string") : [];
  const enableWebSearch = Boolean(req.body?.enableWebSearch) || serverUtterance.wantsWebSearch || serverCollabMode === "single" && serverSingleAgentId === "web_research" || serverCollabMode === "multi" && serverSelectedAgents.includes("web_research");
  const voiceConversationMode = Boolean(req.body?.voiceConversationMode);
  const structuredServerPrompt = buildStructuredSystemPrompt({
    intent: isOpenConversation ? "chat" : resolvedIntent,
    stateSnapshot: serverStateSnapshot,
    compactForLocalModel: false,
    alreadyGreeted: recentHistoryAssistant.some(
      (t) => /hola|buenas|alegría|gusto|cómo te sientes|cómo llevas|cómo estás/i.test(t)
    ),
    sessionMinutes: Number(req.body?.sessionDurationMinutes || 0),
    customInstruction: safeCustomSystem,
    utteranceAnalysis: serverUtterance,
    freeChatMode: isOpenConversation,
    userPreferredName: serverPreferredName,
    voiceConversationMode
  });
  const effectiveSystemInstruction = isOpenConversation ? structuredServerPrompt.systemPrompt : `${structuredServerPrompt.systemPrompt}

[REFERENCIA COMPLETA WXDIV 3.0]
${WXDIV_SYSTEM_INSTRUCTION}`;
  const safeProvider = ["gemini", "deepseek", "openai", "anthropic", "groq", "openrouter", "custom"].includes(provider) ? provider : "gemini";
  const headerKey = req.headers["x-api-key"] || "";
  const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
  const targetModel = typeof model === "string" && model.trim() || HERMES_DEFAULT_MODELS[safeProvider];
  if (safeProvider === "gemini") {
    const ai = resolveAI(effectiveKey);
    if (!ai) {
      return res.status(400).json({
        error: true,
        code: "NO_API_KEY",
        message: "No hay API Key de Gemini configurada. Agrega tu clave en Configuraci\xF3n \u2192 Hermes IA o usa WebLLM local."
      });
    }
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.flushHeaders?.();
    const userMessage2 = isOpenConversation ? String(req.body?.prompt || "") : buildAssistTurnMessage({
      prompt: req.body?.prompt || "",
      code: req.body?.code || "",
      task: req.body?.task || "chat",
      diagnostics: req.body?.diagnostics || [],
      matchedPrecodes: req.body?.matchedPrecodes || [],
      activeTab: req.body?.activeTab || "",
      mode8Context: req.body?.mode8Context || null,
      currentFpg: req.body?.currentFpg || [],
      sessionDurationMinutes: req.body?.sessionDurationMinutes || 0,
      completedBreaks: req.body?.completedBreaks || 0
    });
    const normalizedHistory = normalizeGeminiHistory(req.body?.history);
    const generateAudioSequenceDecl = {
      name: "generate_audio_sequence",
      description: "Genera e inyecta en el editor DIV bloques de c\xF3digo estructurados y validados que usan play_music_loop() o sfx_synth(), consistentes con sound_engine.ts.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          type: {
            type: import_genai2.Type.STRING,
            description: "Tipo de audio: music | arcade | adventure | boss | dungeon | synthwave | url_loop | sfx | laser | explosion | coin | jump | hit | powerup | blip | sequencer | hybrid."
          },
          complexity: {
            type: import_genai2.Type.STRING,
            description: "Complejidad del bloque: simple | medium | high."
          },
          url: {
            type: import_genai2.Type.STRING,
            description: "URL opcional de audio cuando type sea url_loop."
          }
        },
        required: ["type", "complexity"]
      }
    };
    const generateVisualAssetsDecl = {
      name: "generate_visual_assets",
      description: "Construye sprites, paquetes .fpg, mapas .map, texturas Modo 8 3D o ilustraciones SVG para apps/webs y genera o adapta el c\xF3digo DIV sincronizado con esos gr\xE1ficos.",
      parameters: {
        type: import_genai2.Type.OBJECT,
        properties: {
          prompt: {
            type: import_genai2.Type.STRING,
            description: "Descripci\xF3n del juego, app, escena 3D o sitio web y de sus gr\xE1ficos/mapas."
          },
          domain: {
            type: import_genai2.Type.STRING,
            description: "Dominio opcional del proyecto: 2d | app | 3d | web."
          }
        },
        required: ["prompt"]
      }
    };
    const modelsToTry = Array.from(
      /* @__PURE__ */ new Set([
        targetModel === "gemini-3.1-flash-lite" ? "gemini-3.5-flash-lite" : targetModel,
        "gemini-4-hydrogen",
        "gemini-helium",
        "gemini-3.5-flash-lite"
      ])
    );
    if (enableWebSearch) {
      const searchModels = Array.from(
        /* @__PURE__ */ new Set(["gemini-helium", "gemini-4-hydrogen"])
      );
      const historySteps = (Array.isArray(req.body?.history) ? req.body.history : []).filter((m) => m && typeof m.content === "string" && m.content.trim()).slice(-8).map((m) => ({
        type: m.role === "assistant" ? "model_output" : "user_input",
        content: [{ type: "text", text: m.content.trim().slice(0, 1400) }]
      }));
      const searchInput = historySteps.length > 0 ? [
        ...historySteps,
        { type: "user_input", content: [{ type: "text", text: userMessage2 }] }
      ] : userMessage2;
      let searchErr = null;
      for (const sModel of searchModels) {
        try {
          const interaction = await ai.interactions.create({
            model: sModel,
            system_instruction: `${effectiveSystemInstruction}

[MODO INVESTIGADOR WEB ACTIVO]
Usa la herramienta de b\xFAsqueda en Google para responder con datos actualizados y verificables en espa\xF1ol. S\xE9 humano, cercano y pregunta siempre de forma variada c\xF3mo est\xE1 o c\xF3mo se siente el usuario.`,
            input: searchInput,
            tools: [{ type: "google_search" }],
            store: false
          });
          const rawSources = [];
          const seenUrls = /* @__PURE__ */ new Set();
          for (const step of interaction.steps ?? []) {
            if (step.type === "model_output") {
              for (const block of step.content ?? []) {
                if (block.type === "text" && Array.isArray(block.annotations)) {
                  for (const ann of block.annotations) {
                    if (ann?.type === "url_citation" && typeof ann.url === "string" && ann.url.startsWith("http")) {
                      if (!seenUrls.has(ann.url)) {
                        seenUrls.add(ann.url);
                        rawSources.push({
                          url: ann.url,
                          title: typeof ann.title === "string" ? ann.title : void 0
                        });
                      }
                    }
                  }
                }
              }
            }
          }
          const outText = (interaction.output_text || "").trim();
          if (rawSources.length > 0 && !res.writableEnded) {
            res.write(`data: ${JSON.stringify({ webSources: rawSources })}

`);
          }
          if (outText && !res.writableEnded) {
            res.write(`data: ${JSON.stringify({ chunk: outText })}

`);
          }
          if (!res.writableEnded) {
            res.write(
              `data: ${JSON.stringify({
                done: true,
                modelUsed: `${sModel} + Google Search`,
                provider: "gemini",
                webSearchUsed: true
              })}

`
            );
            res.end();
          }
          return;
        } catch (err) {
          searchErr = err;
          console.warn(`Hermes Google Search (${sModel}) error:`, err?.message || err);
        }
      }
      try {
        const fallbackRes = await performFreeWebSearch(String(req.body?.prompt || ""));
        if (fallbackRes.ok && (fallbackRes.summary || fallbackRes.snippets.length > 0)) {
          if (fallbackRes.sources.length > 0 && !res.writableEnded) {
            res.write(`data: ${JSON.stringify({ webSources: fallbackRes.sources })}

`);
          }
          const lines = [];
          if (fallbackRes.summary) lines.push(fallbackRes.summary);
          if (fallbackRes.snippets.length > 0 && fallbackRes.kind !== "weather") {
            lines.push(
              fallbackRes.snippets.slice(0, 4).map((s) => `\u2022 **${s.title}** (${s.sourceName}): ${s.snippet}`).join("\n")
            );
          }
          if (!res.writableEnded) {
            res.write(`data: ${JSON.stringify({ chunk: lines.join("\n\n").trim() })}

`);
            res.write(
              `data: ${JSON.stringify({
                done: true,
                modelUsed: fallbackRes.providerLabel,
                provider: "gemini",
                webSearchUsed: true
              })}

`
            );
            res.end();
          }
          return;
        }
      } catch (fbErr) {
        console.warn("Hermes free web fallback error:", fbErr?.message || fbErr);
      }
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            error: true,
            code: "WEB_SEARCH_ERROR",
            message: searchErr?.message || "No se pudo completar la b\xFAsqueda en internet en este momento."
          })}

`
        );
        res.end();
      }
      return;
    }
    let lastError = null;
    let streamedAny = false;
    for (const candidateModel of modelsToTry) {
      try {
        const chat = ai.chats.create({
          model: candidateModel,
          history: normalizedHistory,
          config: isOpenConversation ? {
            systemInstruction: effectiveSystemInstruction
          } : {
            systemInstruction: effectiveSystemInstruction,
            tools: [{ functionDeclarations: [generateAudioSequenceDecl, generateVisualAssetsDecl] }]
          }
        });
        let pendingMessage = userMessage2;
        for (let round = 0; round < 3; round++) {
          const stream = await chat.sendMessageStream({ message: pendingMessage });
          const roundCalls = [];
          for await (const chunk of stream) {
            if (res.writableEnded) break;
            if (Array.isArray(chunk.functionCalls) && chunk.functionCalls.length > 0) {
              for (const fc of chunk.functionCalls) {
                roundCalls.push({
                  id: fc.id,
                  name: fc.name,
                  args: fc.args || {}
                });
              }
            }
            const delta = chunk.text || "";
            if (!delta) continue;
            streamedAny = true;
            res.write(`data: ${JSON.stringify({ chunk: delta })}

`);
          }
          if (roundCalls.length === 0 || res.writableEnded) {
            break;
          }
          const functionResponseParts = [];
          for (const fc of roundCalls) {
            if (fc.name === "generate_audio_sequence") {
              const seq = generate_audio_sequence(
                String(fc.args?.type || "music"),
                fc.args?.complexity ?? "medium",
                {
                  currentCode: typeof req.body?.code === "string" ? req.body.code : "",
                  url: typeof fc.args?.url === "string" ? fc.args.url : void 0,
                  inject: false
                }
              );
              streamedAny = true;
              res.write(
                `data: ${JSON.stringify({
                  toolCall: {
                    name: "generate_audio_sequence",
                    args: {
                      type: seq.type,
                      complexity: seq.complexity,
                      url: typeof fc.args?.url === "string" ? fc.args.url : void 0
                    },
                    result: {
                      ok: seq.ok,
                      title: seq.title,
                      summary: seq.summary,
                      functionsUsed: seq.functionsUsed,
                      snippet: seq.snippet,
                      programCode: seq.programCode,
                      mergedCode: seq.mergedCode
                    }
                  }
                })}

`
              );
              functionResponseParts.push({
                functionResponse: {
                  name: fc.name,
                  response: {
                    ok: seq.ok,
                    injectedInEditor: true,
                    type: seq.type,
                    complexity: seq.complexity,
                    title: seq.title,
                    functionsUsed: seq.functionsUsed,
                    diagnosticsCount: seq.diagnostics.length
                  }
                }
              });
            } else if (fc.name === "generate_visual_assets") {
              const rawDomain = String(fc.args?.domain || "").toLowerCase();
              const validDomain = rawDomain === "2d" || rawDomain === "app" || rawDomain === "3d" || rawDomain === "web" ? rawDomain : void 0;
              const visPrompt = String(fc.args?.prompt || req.body?.prompt || "aventura retro 2d");
              const visRes = generate_visual_assets(visPrompt, {
                domain: validDomain,
                currentCode: typeof req.body?.code === "string" ? req.body.code : "",
                applyToWorkspace: false,
                injectCode: false,
                adaptExistingCode: false,
                engineLabel: "Gemini Cloud Visual"
              });
              streamedAny = true;
              res.write(
                `data: ${JSON.stringify({
                  toolCall: {
                    name: "generate_visual_assets",
                    args: {
                      prompt: visPrompt,
                      domain: visRes.domain
                    },
                    result: {
                      ok: visRes.ok,
                      domain: visRes.domain,
                      theme: visRes.theme,
                      summary: visRes.summary,
                      fpgName: visRes.plan.fpgName,
                      mapName: visRes.mapFile?.filename,
                      spriteCount: visRes.fpgPackage?.graphics.length || 0,
                      mergedCode: visRes.mergedCode,
                      generatedMedia: visRes.generatedMedia
                    }
                  }
                })}

`
              );
              functionResponseParts.push({
                functionResponse: {
                  name: fc.name,
                  response: {
                    ok: visRes.ok,
                    domain: visRes.domain,
                    theme: visRes.theme,
                    summary: visRes.summary,
                    fpgName: visRes.plan.fpgName,
                    mapName: visRes.mapFile?.filename || null,
                    spriteIds: visRes.fpgPackage?.graphics.map((g) => g.id) || [],
                    mode8Textures: visRes.mode8Textures.map((t) => t.name),
                    webImagesCount: visRes.webImages.length,
                    diagnosticsCount: visRes.diagnostics.length
                  }
                }
              });
            }
          }
          if (functionResponseParts.length === 0) break;
          pendingMessage = functionResponseParts;
        }
        if (!res.writableEnded) {
          res.write(
            `data: ${JSON.stringify({ done: true, modelUsed: candidateModel, provider: "gemini" })}

`
          );
          res.end();
        }
        return;
      } catch (err) {
        lastError = err;
        console.warn(`Hermes Gemini stream (${candidateModel}) error:`, err?.message || err);
        if (streamedAny) break;
      }
    }
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          error: true,
          code: "UPSTREAM_ERROR",
          message: lastError?.message || "Gemini no pudo responder en este momento."
        })}

`
      );
      res.end();
    }
    return;
  }
  if (safeProvider !== "custom" && !effectiveKey) {
    return res.status(400).json({
      error: true,
      code: "NO_API_KEY",
      message: `Falta configurar tu API Key para ${safeProvider} en Configuraci\xF3n \u2192 Hermes IA.`
    });
  }
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const { history, userMessage } = buildHermesChatMessages(req.body);
  const clientAbortController = new AbortController();
  const upstreamTimeout = setTimeout(() => clientAbortController.abort(), 55e3);
  req.on("close", () => {
    clearTimeout(upstreamTimeout);
    clientAbortController.abort();
  });
  if (safeProvider === "anthropic") {
    try {
      const anthropicMessages = [
        ...history.map((m) => ({ role: m.role, content: m.content })),
        { role: "user", content: userMessage }
      ];
      const upstream = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: clientAbortController.signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": effectiveKey,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model: targetModel,
          max_tokens: 2048,
          system: effectiveSystemInstruction,
          messages: anthropicMessages,
          stream: true
        })
      });
      if (!upstream.ok || !upstream.body) {
        const errData = await upstream.json().catch(() => ({}));
        if (!res.writableEnded) {
          res.write(
            `data: ${JSON.stringify({
              error: true,
              code: "UPSTREAM_ERROR",
              message: errData?.error?.message || `Anthropic HTTP ${upstream.status}`
            })}

`
          );
          res.end();
        }
        return;
      }
      const reader = upstream.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      while (!res.writableEnded && !clientAbortController.signal.aborted) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const rawJson = trimmed.slice(5).trim();
          if (!rawJson || rawJson === "[DONE]") continue;
          try {
            const evt = JSON.parse(rawJson);
            if (evt?.type === "content_block_delta" && evt?.delta?.text && !res.writableEnded) {
              res.write(`data: ${JSON.stringify({ chunk: evt.delta.text })}

`);
            }
          } catch {
          }
        }
      }
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({ done: true, modelUsed: targetModel, provider: "anthropic" })}

`
        );
        res.end();
      }
      return;
    } catch (err) {
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            error: true,
            code: "NETWORK_ERROR",
            message: err?.message || "Error al conectar con Anthropic."
          })}

`
        );
        res.end();
      }
      return;
    } finally {
      clearTimeout(upstreamTimeout);
    }
  }
  let resolvedBase = "";
  try {
    const candidateBase = sanitizeHermesBaseUrl(baseUrl, safeProvider);
    resolvedBase = await assertPublicUpstreamReachable(candidateBase);
  } catch (err) {
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          error: true,
          code: "INVALID_BASE_URL",
          message: sanitizeErrorMessage(err, "URL de proveedor externa no permitida.")
        })}

`
      );
      res.end();
    }
    return;
  }
  try {
    const headers = {
      "Content-Type": "application/json"
    };
    if (effectiveKey) {
      headers["Authorization"] = `Bearer ${effectiveKey}`;
    }
    if (safeProvider === "openrouter") {
      headers["HTTP-Referer"] = "https://wxdiv.studio";
      headers["X-Title"] = "WXDIV 3.0 Hermes";
    }
    const upstream = await fetch(`${resolvedBase}/chat/completions`, {
      method: "POST",
      signal: clientAbortController.signal,
      headers,
      redirect: "error",
      body: JSON.stringify({
        model: targetModel,
        stream: true,
        temperature: 0.3,
        messages: [
          { role: "system", content: effectiveSystemInstruction },
          ...history,
          { role: "user", content: userMessage }
        ]
      })
    });
    if (!upstream.ok || !upstream.body) {
      const errData = await upstream.json().catch(() => ({}));
      if (!res.writableEnded) {
        res.write(
          `data: ${JSON.stringify({
            error: true,
            code: "UPSTREAM_ERROR",
            message: errData?.error?.message || `${safeProvider} respondi\xF3 con HTTP ${upstream.status}`
          })}

`
        );
        res.end();
      }
      return;
    }
    const reader = upstream.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (!res.writableEnded && !clientAbortController.signal.aborted) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const rawJson = trimmed.slice(5).trim();
        if (!rawJson || rawJson === "[DONE]") continue;
        try {
          const evt = JSON.parse(rawJson);
          const delta = evt?.choices?.[0]?.delta?.content;
          if (typeof delta === "string" && delta.length > 0 && !res.writableEnded) {
            res.write(`data: ${JSON.stringify({ chunk: delta })}

`);
          }
        } catch {
        }
      }
    }
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({ done: true, modelUsed: targetModel, provider: safeProvider })}

`
      );
      res.end();
    }
  } catch (err) {
    if (!res.writableEnded) {
      res.write(
        `data: ${JSON.stringify({
          error: true,
          code: "NETWORK_ERROR",
          message: err?.message || `Error al conectar con ${resolvedBase}.`
        })}

`
      );
      res.end();
    }
  } finally {
    clearTimeout(upstreamTimeout);
  }
});
app.get("/api/hermes/workspace/tree", async (req, res) => {
  try {
    const subDir = typeof req.query.dir === "string" ? req.query.dir : "";
    const [entries, projects] = await Promise.all([
      listWorkspaceTree(subDir),
      listWorkspaceProjects()
    ]);
    res.json({ success: true, root: "hermes-workspace", entries, projects });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo listar el workspace." });
  }
});
app.get("/api/hermes/workspace/file", async (req, res) => {
  try {
    const relPath = typeof req.query.path === "string" ? req.query.path : "";
    const file = await readWorkspaceFile(relPath);
    res.json({ success: true, ...file });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo leer el archivo." });
  }
});
function sanitizeGeneratedSvg(rawOutput) {
  if (!rawOutput || typeof rawOutput !== "string") return null;
  const fenced = rawOutput.match(/```(?:svg|xml)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] || rawOutput;
  const svgMatch = candidate.match(/<svg[\s\S]*?<\/svg>/i);
  if (!svgMatch) return null;
  let svg = svgMatch[0].replace(/<script[\s\S]*?<\/script>/gi, "").replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "").replace(/<iframe[\s\S]*?<\/iframe>/gi, "").replace(/<object[\s\S]*?<\/object>/gi, "").replace(/<embed[^>]*\/?>/gi, "").replace(/<link[^>]*\/?>/gi, "").replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "").replace(/\s+(?:href|xlink:href)\s*=\s*(?:"\s*(?:javascript:|vbscript:|data:text\/html|https?:\/\/)[^"]*"|'\s*(?:javascript:|vbscript:|data:text\/html|https?:\/\/)[^']*')/gi, "");
  if (!/\bxmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svg)) {
    svg = svg.replace(/^<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  let width = 800;
  let height = 600;
  const vbMatch = svg.match(/\bviewBox\s*=\s*["']\s*[-0-9.]+\s+[-0-9.]+\s+([0-9.]+)\s+([0-9.]+)\s*["']/i);
  if (vbMatch) {
    const vw = Number(vbMatch[1]);
    const vh = Number(vbMatch[2]);
    if (Number.isFinite(vw) && vw > 0 && Number.isFinite(vh) && vh > 0) {
      width = Math.round(vw);
      height = Math.round(vh);
    }
  } else {
    svg = svg.replace(/^<svg\b/i, `<svg viewBox="0 0 ${width} ${height}"`);
  }
  if (svg.length < 120) return null;
  return { svg, width, height };
}
function stripHtmlToPlainText(raw) {
  return String(raw || "").replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}
function isSafeHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}
function describeWmoWeatherCode(code) {
  const map = {
    0: "Despejado \u2600\uFE0F",
    1: "Mayormente despejado \u{1F324}\uFE0F",
    2: "Parcialmente nublado \u26C5",
    3: "Nublado \u2601\uFE0F",
    45: "Niebla \u{1F32B}\uFE0F",
    48: "Niebla con escarcha \u{1F32B}\uFE0F",
    51: "Llovizna ligera \u{1F326}\uFE0F",
    53: "Llovizna moderada \u{1F326}\uFE0F",
    55: "Llovizna intensa \u{1F327}\uFE0F",
    61: "Lluvia ligera \u{1F327}\uFE0F",
    63: "Lluvia moderada \u{1F327}\uFE0F",
    65: "Lluvia fuerte \u26C8\uFE0F",
    71: "Nieve ligera \u{1F328}\uFE0F",
    73: "Nieve moderada \u{1F328}\uFE0F",
    75: "Nieve intensa \u2744\uFE0F",
    80: "Chubascos ligeros \u{1F326}\uFE0F",
    81: "Chubascos moderados \u{1F327}\uFE0F",
    82: "Chubascos fuertes \u26C8\uFE0F",
    95: "Tormenta el\xE9ctrica \u26C8\uFE0F",
    96: "Tormenta con granizo \u26C8\uFE0F",
    99: "Tormenta fuerte con granizo \u26C8\uFE0F"
  };
  return map[code] || "Condiciones variables";
}
function extractCityFromWeatherQuery(rawQuery) {
  const q = rawQuery.replace(/[¿?¡!.,;:]/g, " ").replace(/\s+/g, " ").trim();
  const patterns = [
    /(?:clima|tiempo|temperatura|pron[oó]stico(?:\s+del\s+tiempo)?|lluvia|llueve|weather|forecast)\s+(?:de\s+hoy\s+)?(?:en|de|para|in|for|at)\s+([A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'-]{2,45})/i,
    /(?:en|in)\s+([A-Za-zÁÉÍÓÚáéíóúÑñÜü\s'-]{2,45})(?:\s+(?:hoy|mañana|ahora|actual|today|tomorrow))?$/i
  ];
  for (const re of patterns) {
    const m = q.match(re);
    if (m?.[1]) {
      const cleaned = m[1].replace(/\b(?:hoy|mañana|ahora|actual|actualmente|esta\s+tarde|esta\s+noche|por\s+favor|pls|today|tomorrow|now|weather|clima|tiempo|temperatura|va\s+a\s+llover)\b/gi, "").replace(/\s+/g, " ").trim();
      if (cleaned.length >= 2) return cleaned;
    }
  }
  return "";
}
async function fetchJsonWithTimeout(url, timeoutMs = 5500) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      "User-Agent": "wxDIV-Hermes-Search/1.0 (+https://open-meteo.com)",
      Accept: "application/json"
    }
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return res.json();
}
async function lookupWeatherFree(rawQuery) {
  let city = extractCityFromWeatherQuery(rawQuery);
  if (!city) {
    return {
      ok: true,
      kind: "weather",
      query: rawQuery,
      summary: 'Para consultarte el clima en tiempo real, dime la ciudad (por ejemplo: *"\xBFqu\xE9 clima hace en Madrid?"*, *"clima en Buenos Aires"* o *"temperatura en CDMX"*). \xA1Con gusto te busco el pron\xF3stico al instante!',
      snippets: [],
      sources: [{ url: "https://open-meteo.com/", title: "Open-Meteo \xB7 Pron\xF3stico en tiempo real" }],
      providerLabel: "Open-Meteo (Tiempo real)"
    };
  }
  try {
    const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=es&format=json`;
    const geo = await fetchJsonWithTimeout(geoUrl);
    const place = Array.isArray(geo?.results) ? geo.results[0] : null;
    if (!place || typeof place.latitude !== "number" || typeof place.longitude !== "number") {
      return {
        ok: false,
        kind: "weather",
        query: rawQuery,
        summary: `No encontr\xE9 la ubicaci\xF3n "${city}" en el servicio meteorol\xF3gico. \xBFPuedes escribir el nombre completo de la ciudad y pa\xEDs (por ejemplo: *"clima en C\xF3rdoba, Argentina"*)?`,
        snippets: [],
        sources: [{ url: "https://open-meteo.com/", title: "Open-Meteo" }],
        providerLabel: "Open-Meteo"
      };
    }
    const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(place.latitude))}&longitude=${encodeURIComponent(String(place.longitude))}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=2`;
    const fx = await fetchJsonWithTimeout(forecastUrl);
    const cur = fx?.current || {};
    const daily = fx?.daily || {};
    const placeLabel = [place.name, place.admin1, place.country].filter(Boolean).join(", ");
    const condition = describeWmoWeatherCode(Number(cur.weather_code));
    const temp = typeof cur.temperature_2m === "number" ? `${cur.temperature_2m.toFixed(1)} \xB0C` : "N/D";
    const feels = typeof cur.apparent_temperature === "number" ? `${cur.apparent_temperature.toFixed(1)} \xB0C` : "N/D";
    const hum = typeof cur.relative_humidity_2m === "number" ? `${Math.round(cur.relative_humidity_2m)}%` : "N/D";
    const wind = typeof cur.wind_speed_10m === "number" ? `${cur.wind_speed_10m.toFixed(1)} km/h` : "N/D";
    const max0 = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[0] : null;
    const min0 = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min[0] : null;
    const rain0 = Array.isArray(daily.precipitation_probability_max) ? daily.precipitation_probability_max[0] : null;
    const max1 = Array.isArray(daily.temperature_2m_max) ? daily.temperature_2m_max[1] : null;
    const min1 = Array.isArray(daily.temperature_2m_min) ? daily.temperature_2m_min[1] : null;
    const rain1 = Array.isArray(daily.precipitation_probability_max) ? daily.precipitation_probability_max[1] : null;
    const lines = [
      `**Clima actual en ${placeLabel}**`,
      `\u2022 **Estado:** ${condition}`,
      `\u2022 **Temperatura:** ${temp} (sensaci\xF3n t\xE9rmica: ${feels})`,
      `\u2022 **Humedad:** ${hum} \xB7 **Viento:** ${wind}`
    ];
    if (typeof min0 === "number" && typeof max0 === "number") {
      lines.push(
        `\u2022 **Hoy:** m\xEDn. ${min0.toFixed(1)} \xB0C / m\xE1x. ${max0.toFixed(1)} \xB0C${typeof rain0 === "number" ? ` \xB7 prob. lluvia ${rain0}%` : ""}`
      );
    }
    if (typeof min1 === "number" && typeof max1 === "number") {
      lines.push(
        `\u2022 **Ma\xF1ana:** m\xEDn. ${min1.toFixed(1)} \xB0C / m\xE1x. ${max1.toFixed(1)} \xB0C${typeof rain1 === "number" ? ` \xB7 prob. lluvia ${rain1}%` : ""}`
      );
    }
    const openMeteoUrl = `https://open-meteo.com/en/docs`;
    return {
      ok: true,
      kind: "weather",
      query: rawQuery,
      summary: lines.join("\n"),
      snippets: [
        {
          title: `Clima en ${placeLabel}`,
          snippet: `${condition}, ${temp} (sensaci\xF3n ${feels}), humedad ${hum}, viento ${wind}.`,
          url: openMeteoUrl,
          sourceName: "Open-Meteo"
        }
      ],
      sources: [
        { url: openMeteoUrl, title: `Open-Meteo \xB7 ${placeLabel}` }
      ],
      providerLabel: "Open-Meteo (Tiempo real)"
    };
  } catch (err) {
    console.warn("lookupWeatherFree error:", err?.message || err);
    return null;
  }
}
async function searchWikipediaEs(query, limit = 4) {
  try {
    const clean = query.replace(/^(?:busca(?:r|me)?|investiga(?:r|me)?|consulta(?:r)?|dime|explica(?:me)?)\s+(?:en\s+(?:internet|la\s+web|google)\s+)?/i, "").replace(/\s+/g, " ").trim();
    const url = `https://es.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(clean || query)}&format=json&utf8=1&srlimit=${limit}`;
    const data = await fetchJsonWithTimeout(url, 5e3);
    const items = Array.isArray(data?.query?.search) ? data.query.search : [];
    return items.map((item) => {
      const title = String(item?.title || "").trim();
      const snippet = stripHtmlToPlainText(item?.snippet || "");
      const pageUrl = title ? `https://es.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}` : "";
      if (!title || !snippet || !isSafeHttpUrl(pageUrl)) return null;
      return {
        title,
        snippet,
        url: pageUrl,
        sourceName: "Wikipedia"
      };
    }).filter(Boolean);
  } catch {
    return [];
  }
}
async function searchDuckDuckGoFree(query, limit = 4) {
  const results = [];
  const seen = /* @__PURE__ */ new Set();
  try {
    const iaUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1&kl=es-es`;
    const ia = await fetchJsonWithTimeout(iaUrl, 4500);
    if (ia?.AbstractText && ia?.AbstractURL && isSafeHttpUrl(String(ia.AbstractURL))) {
      seen.add(String(ia.AbstractURL));
      results.push({
        title: String(ia.Heading || query),
        snippet: stripHtmlToPlainText(ia.AbstractText),
        url: String(ia.AbstractURL),
        sourceName: String(ia.AbstractSource || "DuckDuckGo")
      });
    }
    const related = Array.isArray(ia?.RelatedTopics) ? ia.RelatedTopics : [];
    for (const topic of related) {
      if (results.length >= limit) break;
      const tUrl = String(topic?.FirstURL || "");
      const tText = stripHtmlToPlainText(topic?.Text || "");
      if (tUrl && tText && isSafeHttpUrl(tUrl) && !seen.has(tUrl)) {
        seen.add(tUrl);
        results.push({
          title: tText.split(" - ")[0].slice(0, 80) || query,
          snippet: tText,
          url: tUrl,
          sourceName: "DuckDuckGo"
        });
      }
    }
  } catch {
  }
  if (results.length < 2) {
    try {
      const ddgHtmlUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=es-es`;
      const res = await fetch(ddgHtmlUrl, {
        signal: AbortSignal.timeout(5500),
        headers: {
          "User-Agent": "Mozilla/5.0 (compatible; wxDIV-Hermes-Search/1.0)",
          Accept: "text/html",
          "Accept-Language": "es-ES,es;q=0.9,en;q=0.7"
        }
      });
      if (res.ok) {
        const html = await res.text();
        const linkRegex = /<a[^>]*class="[^"]*result__a[^"]*"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi;
        const snippetRegex = /<a[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/a>|<div[^>]*class="[^"]*result__snippet[^"]*"[^>]*>([\s\S]*?)<\/div>/gi;
        const links = [];
        let m;
        while ((m = linkRegex.exec(html)) !== null && links.length < limit) {
          let href = m[1] || "";
          if (href.includes("uddg=")) {
            const uddgMatch = href.match(/[?&]uddg=([^&]+)/);
            if (uddgMatch?.[1]) {
              try {
                href = decodeURIComponent(uddgMatch[1]);
              } catch {
              }
            }
          } else if (href.startsWith("//")) {
            href = `https:${href}`;
          }
          const title = stripHtmlToPlainText(m[2] || "");
          if (title && isSafeHttpUrl(href) && !seen.has(href)) {
            seen.add(href);
            links.push({ url: href, title });
          }
        }
        const snips = [];
        let sm;
        while ((sm = snippetRegex.exec(html)) !== null && snips.length < limit) {
          snips.push(stripHtmlToPlainText(sm[1] || sm[2] || ""));
        }
        links.forEach((lnk, idx) => {
          const snip = snips[idx] || "Resultado web relevante encontrado.";
          let host = "Web";
          try {
            host = new URL(lnk.url).hostname.replace(/^www\./, "");
          } catch {
            host = "Web";
          }
          results.push({
            title: lnk.title,
            snippet: snip,
            url: lnk.url,
            sourceName: host
          });
        });
      }
    } catch {
    }
  }
  return results.slice(0, limit);
}
async function searchTheMealDbFree(rawQuery) {
  try {
    const norm = rawQuery.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const esToEn = [
      [/\b(?:omelet|omelette)\b/, "omelette"],
      [/\btortilla\b/, "tortilla"],
      [/\b(?:panqueque|panqueques|hotcake|pancake|pancakes)\b/, "pancake"],
      [/\b(?:lasana|lasagna)\b/, "lasagna"],
      [/\b(?:pasta|espagueti|spaghetti)\b/, "spaghetti"],
      [/\b(?:pizza)\b/, "pizza"],
      [/\b(?:tacos?)\b/, "taco"],
      [/\b(?:pollo)\b/, "chicken"],
      [/\b(?:arroz)\b/, "rice"],
      [/\b(?:sopa)\b/, "soup"],
      [/\b(?:ensalada)\b/, "salad"],
      [/\b(?:hamburguesa)\b/, "burger"],
      [/\b(?:pastel|torta|tarta)\b/, "cake"],
      [/\b(?:galletas?)\b/, "cookie"],
      [/\b(?:huevo|huevos)\b/, "egg"],
      [/\b(?:salmon)\b/, "salmon"],
      [/\b(?:curry)\b/, "curry"],
      [/\b(?:empanada|empanadas)\b/, "empanada"],
      [/\b(?:paella)\b/, "paella"],
      [/\b(?:brownie|brownies)\b/, "brownie"]
    ];
    let term = "";
    for (const [re, en] of esToEn) {
      if (re.test(norm)) {
        term = en;
        break;
      }
    }
    if (!term) {
      const m = rawQuery.match(/(?:receta\s+(?:de|del|para)|recipe\s+for)\s+([A-Za-zÁÉÍÓÚáéíóúÑñÜü\s]{3,28})/i);
      if (m?.[1]) term = m[1].trim();
    }
    if (!term) return [];
    const url = `https://www.themealdb.com/api/json/v1/1/search.php?s=${encodeURIComponent(term)}`;
    const data = await fetchJsonWithTimeout(url, 4500);
    const meals = Array.isArray(data?.meals) ? data.meals.slice(0, 2) : [];
    return meals.map((meal) => {
      const ingredients = [];
      for (let i = 1; i <= 12; i++) {
        const ing = String(meal[`strIngredient${i}`] || "").trim();
        const meas = String(meal[`strMeasure${i}`] || "").trim();
        if (ing) ingredients.push(meas ? `${meas} ${ing}` : ing);
      }
      const instructions = stripHtmlToPlainText(meal.strInstructions || "").slice(0, 240);
      const srcUrl = typeof meal.strSource === "string" && isSafeHttpUrl(meal.strSource) ? meal.strSource : typeof meal.strYoutube === "string" && isSafeHttpUrl(meal.strYoutube) ? meal.strYoutube : `https://www.themealdb.com/meal/${encodeURIComponent(String(meal.idMeal || ""))}`;
      return {
        title: String(meal.strMeal || term),
        snippet: `Ingredientes: ${ingredients.slice(0, 8).join(", ")}${instructions ? `. Preparaci\xF3n: ${instructions}...` : ""}`,
        url: srcUrl,
        sourceName: "TheMealDB"
      };
    }).filter((item) => Boolean(item.title && item.url));
  } catch {
    return [];
  }
}
async function performFreeWebSearch(rawQuery) {
  const query = String(rawQuery || "").trim().slice(0, 300);
  if (!query) {
    return {
      ok: false,
      kind: "web",
      query: "",
      summary: "",
      snippets: [],
      sources: [],
      providerLabel: "B\xFAsqueda Web",
      error: "Consulta vac\xEDa."
    };
  }
  const norm = query.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const isWeatherQuery = /\b(?:clima|temperatura|pronostico(?:\s+del\s+tiempo)?|tiempo\s+(?:en|hoy|manana|que\s+hace)|va\s+a\s+llover|llueve\s+(?:hoy|en)|weather|forecast)\b/i.test(
    norm
  );
  if (isWeatherQuery) {
    const weatherRes = await lookupWeatherFree(query);
    if (weatherRes) return weatherRes;
  }
  const isRecipeQuery = /\b(?:receta|recetas|ingredientes|como\s+hacer|como\s+preparar|omelet|omelette|tortilla|cocina|cocinar|recipe)\b/i.test(
    norm
  );
  const cleanSearchQuery = query.replace(/^(?:por\s+favor[,\s]+)?(?:busca(?:r|me)?|investiga(?:r|me)?|consulta(?:r)?|averigua(?:r)?|dime)\s+(?:en\s+(?:internet|la\s+web|google)\s+)?/i, "").replace(/[¿?¡!]/g, "").trim();
  const [ddgSnippets, wikiSnippets, mealSnippets] = await Promise.all([
    searchDuckDuckGoFree(cleanSearchQuery || query, 4),
    searchWikipediaEs(cleanSearchQuery || query, 3),
    isRecipeQuery ? searchTheMealDbFree(query) : Promise.resolve([])
  ]);
  const combined = [];
  const seenUrls = /* @__PURE__ */ new Set();
  const pushUnique = (items) => {
    for (const item of items) {
      if (item.url && !seenUrls.has(item.url) && combined.length < 6) {
        seenUrls.add(item.url);
        combined.push(item);
      }
    }
  };
  if (isRecipeQuery) {
    pushUnique(ddgSnippets);
    pushUnique(mealSnippets);
    pushUnique(wikiSnippets);
  } else {
    pushUnique(ddgSnippets);
    pushUnique(wikiSnippets);
  }
  const sources = combined.map((s) => ({
    url: s.url,
    title: `${s.title} \xB7 ${s.sourceName}`
  }));
  if (combined.length === 0) {
    return {
      ok: false,
      kind: isRecipeQuery ? "recipe" : "web",
      query,
      summary: "",
      snippets: [],
      sources: [],
      providerLabel: "B\xFAsqueda Web en vivo",
      error: "No se encontraron resultados p\xFAblicos para esa consulta."
    };
  }
  const providerLabel = isRecipeQuery && mealSnippets.length > 0 ? "Web en vivo (DuckDuckGo / TheMealDB / Wikipedia)" : ddgSnippets.length > 0 ? "Web en vivo (DuckDuckGo / Wikipedia)" : "Web en vivo (Wikipedia ES)";
  const summary = isRecipeQuery ? `Busqu\xE9 en la web recetas e informaci\xF3n sobre **${cleanSearchQuery || query}**. Esto es lo m\xE1s \xFAtil que encontr\xE9:` : `Busqu\xE9 en la web informaci\xF3n sobre **${cleanSearchQuery || query}**. Esto es lo m\xE1s relevante que encontr\xE9:`;
  return {
    ok: true,
    kind: isRecipeQuery ? "recipe" : "web",
    query,
    summary,
    snippets: combined,
    sources,
    providerLabel
  };
}
app.post("/api/hermes/web-search", async (req, res) => {
  const query = typeof req.body?.query === "string" ? req.body.query.trim().slice(0, 300) : "";
  if (!query) {
    return res.status(400).json({
      ok: false,
      message: "Falta la consulta de b\xFAsqueda."
    });
  }
  try {
    const result = await performFreeWebSearch(query);
    return res.json(result);
  } catch (err) {
    console.warn("POST /api/hermes/web-search error:", err?.message || err);
    return res.status(500).json({
      ok: false,
      kind: "web",
      query,
      summary: "",
      snippets: [],
      sources: [],
      providerLabel: "B\xFAsqueda Web",
      error: err?.message || "No se pudo completar la b\xFAsqueda web."
    });
  }
});
app.post("/api/hermes/image-generate", async (req, res) => {
  const {
    prompt = "",
    style = "ilustraci\xF3n vectorial art\xEDstica",
    aspectRatio = "4:3",
    apiKey = "",
    model = ""
  } = req.body || {};
  const cleanPrompt = typeof prompt === "string" ? prompt.trim().slice(0, 1200) : "";
  if (!cleanPrompt) {
    return res.status(400).json({
      ok: false,
      error: true,
      code: "EMPTY_PROMPT",
      message: "Describe la imagen que quieres crear."
    });
  }
  const headerKey = req.headers["x-api-key"] || "";
  const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.status(400).json({
      ok: false,
      error: true,
      code: "NO_API_KEY",
      fallbackToLocalWebgl: true,
      message: "No hay API Key de Gemini configurada en el servidor para generar ilustraciones en la nube."
    });
  }
  const ratioMap = {
    "1:1": { w: 768, h: 768 },
    "4:3": { w: 800, h: 600 },
    "16:9": { w: 960, h: 540 },
    "3:4": { w: 600, h: 800 },
    "9:16": { w: 540, h: 960 }
  };
  const dims = ratioMap[String(aspectRatio)] || ratioMap["4:3"];
  const safeStyle = typeof style === "string" && style.trim() ? style.trim().slice(0, 120) : "ilustraci\xF3n vectorial art\xEDstica";
  const modelsToTry = Array.from(
    /* @__PURE__ */ new Set([
      typeof model === "string" && ["gemini-4-hydrogen", "gemini-3.1-flash-lite"].includes(model.trim()) ? model.trim() : "gemini-4-hydrogen",
      "gemini-4-hydrogen",
      "gemini-3.1-flash-lite"
    ])
  );
  const systemInstruction = `Eres un ilustrador y dise\xF1ador gr\xE1fico vectorial profesional especializado en SVG de alt\xEDsima calidad.
Debes responder con:
1) Una \xFAnica ilustraci\xF3n SVG completa, rica, detallada y est\xE9ticamente impecable dentro de un bloque \`\`\`svg ... \`\`\`.
2) Despu\xE9s del bloque, una breve frase (1-2 l\xEDneas en espa\xF1ol) describiendo la composici\xF3n y paleta elegida.

Reglas estrictas del SVG:
- viewBox="0 0 ${dims.w} ${dims.h}" width="${dims.w}" height="${dims.h}" xmlns="http://www.w3.org/2000/svg".
- Usa <defs> con degradados lineales y radiales ricos, filtros suaves (feGaussianBlur, feDropShadow) si aportan atm\xF3sfera y luces.
- Comp\xF3n en capas: fondo atmosf\xE9rico, planos medios con profundidad, sujeto principal detallado y con volumen/sombras/brillos, reflejos/part\xEDculas y acentos de luz.
- Usa una paleta arm\xF3nica, limpia y profesional acorde al estilo "${safeStyle}".
- NO uses <script>, <foreignObject>, im\xE1genes externas, ni atributos de evento.`;
  let lastError = null;
  for (const candidateModel of modelsToTry) {
    try {
      const interaction = await ai.interactions.create({
        model: candidateModel,
        system_instruction: systemInstruction,
        input: `Crea una ilustraci\xF3n vectorial SVG detallada para esta descripci\xF3n: "${cleanPrompt}". Estilo: ${safeStyle}. Tama\xF1o: ${dims.w}x${dims.h}.`,
        store: false
      });
      const rawText = (interaction.output_text || "").trim();
      const parsed = sanitizeGeneratedSvg(rawText);
      if (!parsed) {
        lastError = new Error("El modelo no devolvi\xF3 un bloque SVG v\xE1lido.");
        continue;
      }
      const commentary = rawText.replace(/```(?:svg|xml)?\s*[\s\S]*?```/gi, "").trim().slice(0, 320);
      const base64Svg = Buffer.from(parsed.svg, "utf8").toString("base64");
      const imageDataUrl = `data:image/svg+xml;base64,${base64Svg}`;
      const slug = cleanPrompt.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 28) || "ilustracion_hermes";
      return res.json({
        ok: true,
        slug,
        name: `${slug}.svg`,
        prompt: cleanPrompt,
        style: "vector",
        mimeType: "image/svg+xml",
        width: parsed.width,
        height: parsed.height,
        svgMarkup: parsed.svg,
        imageDataUrl,
        summary: commentary || `Ilustraci\xF3n vectorial SVG creada a partir de: "${cleanPrompt.slice(0, 80)}".`,
        modelUsed: `${candidateModel} (SVG Vectorial)`
      });
    } catch (err) {
      lastError = err;
      console.warn(`Hermes image-generate (${candidateModel}) error:`, err?.message || err);
    }
  }
  return res.status(503).json({
    ok: false,
    error: true,
    code: "IMAGE_GEN_ERROR",
    fallbackToLocalWebgl: true,
    message: lastError?.message || "No se pudo generar la ilustraci\xF3n vectorial en la nube en este momento."
  });
});
app.post("/api/hermes/workspace/write", async (req, res) => {
  try {
    const relPath = typeof req.body?.path === "string" ? req.body.path : "";
    const content = typeof req.body?.content === "string" ? req.body.content : "";
    const encoding = req.body?.encoding === "base64" ? "base64" : "utf8";
    const result = await writeWorkspaceFile(relPath, content, encoding);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo escribir el archivo." });
  }
});
app.delete("/api/hermes/workspace/file", async (req, res) => {
  try {
    const relPath = typeof req.query.path === "string" && req.query.path || typeof req.body?.path === "string" && req.body.path || "";
    const result = await deleteWorkspaceEntry(relPath);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo eliminar la entrada." });
  }
});
app.get("/api/hermes/workspace/zip", async (req, res) => {
  try {
    const project = typeof req.query.project === "string" ? req.query.project : "";
    const zipBuf = await buildWorkspaceProjectZip(project);
    const safeName = (project || "hermes_workspace").replace(/[^a-zA-Z0-9_-]+/g, "_");
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}.zip"`);
    res.send(zipBuf);
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo generar el ZIP." });
  }
});
app.post("/api/hermes/media/map", async (req, res) => {
  try {
    const {
      prompt = "textura retro",
      name,
      width,
      height,
      style,
      targetDir,
      projectSlug,
      engineMode,
      provider,
      apiKey,
      model,
      baseUrl,
      aiPlan
    } = req.body || {};
    const validStyle = style === "sprite" || style === "tilemap" || style === "heightmap" || style === "backdrop" ? style : void 0;
    const headerKey = req.headers["x-api-key"] || "";
    const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
    const planned = await planMultimediaWithLlm({
      kind: "map",
      prompt: String(prompt),
      engineMode: typeof engineMode === "string" ? engineMode : "auto",
      provider: typeof provider === "string" ? provider : "local",
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      clientAiPlan: aiPlan
    });
    const asset = await createMapAssetOnDisk({
      prompt: String(prompt),
      name: typeof name === "string" ? name : void 0,
      width: typeof width === "number" ? width : void 0,
      height: typeof height === "number" ? height : void 0,
      style: validStyle,
      targetDir: typeof targetDir === "string" ? targetDir : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      aiPlan: planned.plan,
      engineUsed: planned.engineUsed
    });
    res.json({ success: true, asset });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "Error sintetizando imagen .MAP." });
  }
});
app.post("/api/hermes/media/music", async (req, res) => {
  try {
    const {
      prompt = "musica arcade",
      name,
      durationSec,
      bpm,
      targetDir,
      projectSlug,
      engineMode,
      provider,
      apiKey,
      model,
      baseUrl,
      aiPlan
    } = req.body || {};
    const headerKey = req.headers["x-api-key"] || "";
    const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
    const planned = await planMultimediaWithLlm({
      kind: "music",
      prompt: String(prompt),
      engineMode: typeof engineMode === "string" ? engineMode : "auto",
      provider: typeof provider === "string" ? provider : "local",
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      clientAiPlan: aiPlan
    });
    const asset = await createMusicAssetOnDisk({
      prompt: String(prompt),
      name: typeof name === "string" ? name : void 0,
      durationSec: typeof durationSec === "number" ? durationSec : void 0,
      bpm: typeof bpm === "number" ? bpm : void 0,
      targetDir: typeof targetDir === "string" ? targetDir : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      aiPlan: planned.plan,
      engineUsed: planned.engineUsed
    });
    res.json({ success: true, asset });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "Error sintetizando pista .WAV." });
  }
});
app.post("/api/hermes/media/video-spec", async (req, res) => {
  try {
    const {
      prompt = "intro retro espacial",
      name,
      durationSec,
      width,
      height,
      targetDir,
      projectSlug,
      engineMode,
      provider,
      apiKey,
      model,
      baseUrl,
      aiPlan
    } = req.body || {};
    const headerKey = req.headers["x-api-key"] || "";
    const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
    const planned = await planMultimediaWithLlm({
      kind: "video",
      prompt: String(prompt),
      engineMode: typeof engineMode === "string" ? engineMode : "auto",
      provider: typeof provider === "string" ? provider : "local",
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      clientAiPlan: aiPlan
    });
    const asset = await createVideoSpecOnDisk({
      prompt: String(prompt),
      name: typeof name === "string" ? name : void 0,
      durationSec: typeof durationSec === "number" ? durationSec : void 0,
      width: typeof width === "number" ? width : void 0,
      height: typeof height === "number" ? height : void 0,
      targetDir: typeof targetDir === "string" ? targetDir : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      aiPlan: planned.plan,
      engineUsed: planned.engineUsed
    });
    res.json({ success: true, asset });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "Error sintetizando video procedural." });
  }
});
app.post("/api/hermes/media/video-save", async (req, res) => {
  try {
    const {
      projectSlug,
      slug,
      base64,
      prompt,
      name,
      engineUsed,
      durationSec,
      width,
      height,
      bpm
    } = req.body || {};
    if (typeof base64 !== "string" || !base64.trim()) {
      return res.status(400).json({ success: false, message: "Se requiere el contenido base64 del video WebM." });
    }
    if (typeof slug !== "string" || !slug.trim()) {
      return res.status(400).json({ success: false, message: "Se requiere el slug del video." });
    }
    const saved = await saveVideoWebmIntoProject({
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      slug,
      base64,
      prompt: typeof prompt === "string" ? prompt : void 0,
      name: typeof name === "string" ? name : void 0,
      engineUsed: typeof engineUsed === "string" ? engineUsed : void 0,
      durationSec: typeof durationSec === "number" ? durationSec : void 0,
      width: typeof width === "number" ? width : void 0,
      height: typeof height === "number" ? height : void 0,
      bpm: typeof bpm === "number" ? bpm : void 0
    });
    res.json({ success: true, ...saved });
  } catch (err) {
    res.status(400).json({ success: false, message: err?.message || "No se pudo guardar el clip WebM." });
  }
});
app.post("/api/hermes/agent-run", async (req, res) => {
  const {
    prompt = "",
    provider = "local",
    apiKey = "",
    model = "",
    baseUrl = "",
    history = [],
    code = "",
    activeTab = "",
    projectHint = "",
    projectSlug = "",
    customSystemInstruction = ""
  } = req.body || {};
  if (!String(prompt).trim()) {
    return res.status(400).json({ error: true, message: "Escribe una instrucci\xF3n para Hermes Agente." });
  }
  const allowedProviders = [
    "gemini",
    "deepseek",
    "openai",
    "anthropic",
    "groq",
    "openrouter",
    "custom",
    "local"
  ];
  const safeProvider = allowedProviders.includes(provider) ? provider : "local";
  const headerKey = req.headers["x-api-key"] || "";
  const effectiveKey = typeof apiKey === "string" && apiKey.trim() || headerKey.trim();
  res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders?.();
  const sendEvent = (payload) => {
    if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify(payload)}

`);
    }
  };
  const controller = new AbortController();
  req.on("close", () => {
    if (!res.writableEnded) controller.abort();
  });
  try {
    const result = await runHermesAgentLoop({
      prompt: String(prompt),
      provider: safeProvider,
      apiKey: effectiveKey,
      model: typeof model === "string" ? model : void 0,
      baseUrl: typeof baseUrl === "string" ? baseUrl : void 0,
      history: Array.isArray(history) ? history : [],
      currentDivCode: typeof code === "string" ? code : "",
      activeTab: typeof activeTab === "string" ? activeTab : "",
      projectHint: typeof projectHint === "string" ? projectHint : void 0,
      projectSlug: typeof projectSlug === "string" ? projectSlug : void 0,
      customSystemInstruction: typeof customSystemInstruction === "string" ? customSystemInstruction.slice(0, 4e3) : void 0,
      signal: controller.signal,
      callbacks: {
        onToolStart: (action) => sendEvent({ type: "tool_start", action }),
        onToolResult: (action) => sendEvent({ type: "tool_result", action }),
        onMediaAsset: (asset) => sendEvent({ type: "media_asset", asset }),
        onProjectReady: (project) => sendEvent({ type: "project_ready", project }),
        onEditorCode: (payload) => sendEvent({ type: "editor_inject", payload }),
        onChunk: (chunk) => sendEvent({ type: "chunk", chunk })
      }
    });
    sendEvent({
      type: "done",
      done: true,
      modelUsed: result.modelUsed,
      providerUsed: result.providerUsed,
      toolActions: result.toolActions,
      generatedMedia: result.generatedMedia,
      workspaceProject: result.workspaceProject,
      text: result.text
    });
    if (!res.writableEnded) res.end();
  } catch (err) {
    sendEvent({
      type: "error",
      error: true,
      message: err?.message || "El agente de disco no pudo completar la tarea."
    });
    if (!res.writableEnded) res.end();
  }
});
var HERMES_PREVIEW_CSP = "sandbox allow-scripts allow-forms allow-pointer-lock allow-modals allow-downloads; default-src * data: blob: 'unsafe-inline' 'unsafe-eval'";
app.use(["/hermes-apps", "/hermes-workspace"], async (req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  try {
    await ensureWorkspaceRoot();
    const rel = decodeURIComponent(req.path || "/").replace(/^\/+/, "");
    const absTarget = resolveSafeWorkspacePath(rel, true);
    const stat = tryStat(absTarget);
    if (!stat) {
      return res.status(404).type("text/plain; charset=utf-8").send("Archivo no encontrado en hermes-workspace");
    }
    if (stat.isDirectory()) {
      const cleanReqUrl = req.originalUrl.split("?")[0];
      if (!cleanReqUrl.endsWith("/")) {
        return res.redirect(302, `${cleanReqUrl}/`);
      }
      const indexHtml = import_path.default.join(absTarget, "index.html");
      const indexStat = tryStat(indexHtml);
      if (indexStat?.isFile()) {
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Content-Security-Policy", HERMES_PREVIEW_CSP);
        return res.sendFile(indexHtml);
      }
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.setHeader("Content-Security-Policy", HERMES_PREVIEW_CSP);
      return res.send(renderStaticDirectoryIndex(absTarget, cleanReqUrl));
    }
    if (stat.isFile()) {
      if (/\.(html?|htm|svg)$/i.test(absTarget)) {
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Content-Security-Policy", HERMES_PREVIEW_CSP);
      }
      return res.sendFile(absTarget);
    }
    return next();
  } catch {
    return res.status(403).type("text/plain; charset=utf-8").send("Ruta no permitida");
  }
});
app.post("/api/gemini/generate-sprite", async (req, res) => {
  const rawPrompt = typeof req.body?.prompt === "string" ? req.body.prompt.slice(0, 500) : "";
  const rawName = typeof req.body?.name === "string" ? req.body.name.slice(0, 64) : "sprite";
  const safeSize = Math.max(8, Math.min(128, Math.floor(Number(req.body?.size) || 16)));
  const apiKey = typeof req.body?.apiKey === "string" ? req.body.apiKey : "";
  const headerKey = req.headers["x-api-key"];
  const effectiveKey = apiKey && apiKey.trim() || headerKey;
  const ai = resolveAI(effectiveKey);
  if (!ai) {
    return res.json(generateProceduralSpriteFallback(rawPrompt, safeSize, rawName));
  }
  const systemInstruction = `You are a retro pixel-art generator for DIV Games Studio (WXDIV 3.0).
Generate a pixel art grid of size ${safeSize}x${safeSize} based on the user's prompt.
Return ONLY a valid JSON object matching this schema:
{
  "name": "string",
  "width": ${safeSize},
  "height": ${safeSize},
  "palette": ["#00000000", "#112233", ...], // Array of hex color strings. First entry MUST be "#00000000" for transparent.
  "pixels": [[0, 1, 2, ...], ...] // 2D array of palette indices for each (y, x), where 0 is transparent.
}
Do not include markdown ticks or any extra text, only the raw JSON.`;
  try {
    const result = await generateGeminiWithFallback(ai, {
      contents: `Create pixel art for: ${rawPrompt} (size: ${safeSize}x${safeSize}, name: ${rawName})`,
      models: ["gemini-4-hydrogen", "gemini-3.1-flash-lite"],
      config: {
        systemInstruction,
        responseMimeType: "application/json"
      }
    });
    const rawText = (result.text || "").replace(/^\uFEFF/, "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    const startIdx = rawText.indexOf("{");
    const endIdx = rawText.lastIndexOf("}");
    const jsonSlice = startIdx !== -1 && endIdx > startIdx ? rawText.slice(startIdx, endIdx + 1).replace(/,\s*([}\]])/g, "$1") : rawText;
    const parsed = JSON.parse(jsonSlice || "{}");
    if (!parsed || !Array.isArray(parsed.pixels) || parsed.pixels.length === 0 || parsed.pixels.length > 256 || !Array.isArray(parsed.palette) || parsed.palette.length === 0) {
      throw new Error("Invalid sprite JSON structure");
    }
    const cleanPalette = parsed.palette.slice(0, 256).map((c) => /^#[0-9a-fA-F]{6,8}$/.test(String(c || "").trim()) ? String(c).trim() : "#00000000");
    res.json({
      name: typeof parsed.name === "string" && parsed.name.trim() ? parsed.name.trim().slice(0, 64) : rawName,
      width: Math.max(1, Math.min(256, Number(parsed.width) || parsed.pixels[0]?.length || safeSize)),
      height: Math.max(1, Math.min(256, Number(parsed.height) || parsed.pixels.length || safeSize)),
      palette: cleanPalette,
      pixels: parsed.pixels.slice(0, 256)
    });
  } catch (error) {
    console.warn("Gemini sprite API error, providing procedural sprite fallback:", error?.message || error);
    res.json(generateProceduralSpriteFallback(rawPrompt, safeSize, rawName));
  }
});
app.get("/api/cloud-build/capabilities", async (_req, res) => {
  try {
    const caps = await getCloudCompilerCapabilities();
    res.json({ success: true, capabilities: caps });
  } catch (err) {
    res.status(500).json({ success: false, message: err?.message || "Error consultando capacidades" });
  }
});
app.post("/api/android/keystore/generate", (req, res) => {
  try {
    const result = generateReleaseKeystore(req.body || {});
    res.json({ success: true, keystore: result });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "No se pudo generar el keystore PKCS#12"
    });
  }
});
app.post("/api/android/keystore/inspect", (req, res) => {
  try {
    const { keystoreP12Base64, password } = req.body || {};
    if (!keystoreP12Base64) {
      return res.status(400).json({ success: false, message: "Falta el archivo .p12/.pfx codificado." });
    }
    const info = inspectKeystoreP12(keystoreP12Base64, password || "");
    res.json({ success: true, info });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "Contrase\xF1a incorrecta o archivo PKCS#12 inv\xE1lido."
    });
  }
});
app.post("/api/android/sign-package", async (req, res) => {
  try {
    const { entries, keystoreP12Base64, password, alias } = req.body || {};
    if (!Array.isArray(entries) || entries.length === 0 || !keystoreP12Base64) {
      return res.status(400).json({
        success: false,
        message: "Se requieren archivos del proyecto y un keystore .p12 v\xE1lido para firmar."
      });
    }
    const signed = await signPackageManifestArchive({
      entries,
      keystoreP12Base64,
      password: password || "",
      alias
    });
    res.json({ success: true, ...signed });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "Error firmando el paquete con PKCS#7."
    });
  }
});
app.post("/api/cloud-build/express", async (req, res) => {
  try {
    const result = await compileExpressCloudApp(req.body || {});
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(400).json({
      success: false,
      message: err?.message || "No se pudo compilar tu idea en la nube."
    });
  }
});
app.get("/api/cloud-build/express/:buildId", (req, res) => {
  const meta = readExpressBuildMeta(String(req.params.buildId || ""));
  if (!meta) {
    return res.status(404).json({ success: false, message: "Publicaci\xF3n no encontrada." });
  }
  res.json({ success: true, meta });
});
app.get("/p/:buildId", (req, res, next) => {
  if (req.originalUrl.endsWith("/")) return next();
  const buildId = String(req.params.buildId || "");
  const dir = getExpressBuildDir(buildId);
  if (!dir) {
    return res.status(404).type("text/html; charset=utf-8").send("<h1>Publicaci\xF3n no encontrada</h1>");
  }
  res.redirect(302, `/p/${encodeURIComponent(buildId)}/`);
});
app.get("/p/:buildId/", (req, res) => {
  const dir = getExpressBuildDir(String(req.params.buildId || ""));
  if (!dir) {
    return res.status(404).type("text/html; charset=utf-8").send("<h1>Esta app no existe o expir\xF3.</h1>");
  }
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache");
  res.sendFile(import_path.default.join(dir, "index.html"));
});
app.get("/p/:buildId/manifest.webmanifest", (req, res) => {
  const dir = getExpressBuildDir(String(req.params.buildId || ""));
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
  res.sendFile(import_path.default.join(dir, "manifest.webmanifest"));
});
app.get("/p/:buildId/sw.js", (req, res) => {
  const buildId = String(req.params.buildId || "");
  const dir = getExpressBuildDir(buildId);
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Service-Worker-Allowed", `/p/${encodeURIComponent(buildId)}/`);
  res.sendFile(import_path.default.join(dir, "sw.js"));
});
app.get("/p/:buildId/icon-192.png", (req, res) => {
  const dir = getExpressBuildDir(String(req.params.buildId || ""));
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "image/png");
  res.sendFile(import_path.default.join(dir, "icon-192.png"));
});
app.get("/p/:buildId/icon-512.png", (req, res) => {
  const dir = getExpressBuildDir(String(req.params.buildId || ""));
  if (!dir) return res.status(404).end();
  res.setHeader("Content-Type", "image/png");
  res.sendFile(import_path.default.join(dir, "icon-512.png"));
});
app.get("/p/:buildId/icon-maskable-512.png", (req, res) => {
  const dir = getExpressBuildDir(String(req.params.buildId || ""));
  if (!dir) return res.status(404).end();
  const maskPath = import_path.default.join(dir, "icon-maskable-512.png");
  res.setHeader("Content-Type", "image/png");
  res.sendFile(import_node_fs3.default.existsSync(maskPath) ? maskPath : import_path.default.join(dir, "icon-512.png"));
});
app.get("/p/:buildId/pwa-bundle.zip", async (req, res) => {
  try {
    const buildId = String(req.params.buildId || "");
    const zipBuf = await buildExpressPwaZipBuffer(buildId);
    if (!zipBuf) return res.status(404).send("No encontrado");
    const safeFileId = buildId.replace(/[^a-zA-Z0-9._-]/g, "_") || "app";
    res.setHeader("Content-Type", "application/zip");
    res.setHeader("Content-Disposition", `attachment; filename="${safeFileId}-pwa.zip"`);
    res.send(zipBuf);
  } catch (err) {
    res.status(500).send(sanitizeErrorMessage(err, "Error empaquetando PWA"));
  }
});
app.get("/p/:buildId/download-html", (req, res) => {
  const buildId = String(req.params.buildId || "");
  const dir = getExpressBuildDir(buildId);
  if (!dir) return res.status(404).send("No encontrado");
  const filePath = import_path.default.join(dir, "offline.html");
  if (!import_node_fs3.default.existsSync(filePath)) return res.status(404).send("No encontrado");
  const safeFileId = buildId.replace(/[^a-zA-Z0-9._-]/g, "_") || "app";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${safeFileId}.html"`);
  res.sendFile(filePath);
});
app.get("/p/:buildId/app.apk", (req, res) => {
  const buildId = String(req.params.buildId || "");
  const dir = getExpressBuildDir(buildId);
  if (!dir) return res.status(404).send("No encontrado");
  const apkPath = import_path.default.join(dir, "app.apk");
  if (!import_node_fs3.default.existsSync(apkPath)) {
    return res.status(404).send("APK no disponible en este servidor.");
  }
  const safeFileId = buildId.replace(/[^a-zA-Z0-9._-]/g, "_") || "app";
  res.setHeader("Content-Type", "application/vnd.android.package-archive");
  res.setHeader("Content-Disposition", `attachment; filename="${safeFileId}.apk"`);
  res.sendFile(apkPath);
});
function escapeHtmlText(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
function tryStat(filePath) {
  try {
    return import_node_fs3.default.statSync(filePath);
  } catch {
    return null;
  }
}
var BLOCKED_ROOT_ENTRIES = /* @__PURE__ */ new Set([
  "src",
  "node_modules",
  "scripts",
  "dist",
  "dev-dist",
  "public",
  "server.ts",
  "package.json",
  "package-lock.json",
  "bun.lock",
  "tsconfig.json",
  "vite.config.ts",
  "metadata.json",
  "index.html",
  "index.htm"
]);
function safeResolveStaticPath(baseDir, reqPath, enforceRootBlocklist = false) {
  let decoded = reqPath;
  try {
    decoded = decodeURIComponent(reqPath);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const normalized = decoded.replace(/\\/g, "/").replace(/^\/+/, "");
  const segments = normalized.split("/").filter(Boolean);
  if (segments.some((seg) => seg.startsWith(".") || seg === "..")) {
    return null;
  }
  if (enforceRootBlocklist && (segments.length === 0 || BLOCKED_ROOT_ENTRIES.has(segments[0]))) {
    return null;
  }
  const resolved = import_path.default.resolve(baseDir, normalized);
  const rootWithSep = baseDir.endsWith(import_path.default.sep) ? baseDir : baseDir + import_path.default.sep;
  if (resolved !== baseDir && !resolved.startsWith(rootWithSep)) {
    return null;
  }
  try {
    if (import_node_fs3.default.existsSync(resolved)) {
      const realBase = import_node_fs3.default.realpathSync(baseDir);
      const realTarget = import_node_fs3.default.realpathSync(resolved);
      const realBaseSep = realBase.endsWith(import_path.default.sep) ? realBase : realBase + import_path.default.sep;
      if (realTarget !== realBase && !realTarget.startsWith(realBaseSep)) {
        return null;
      }
      return realTarget;
    }
  } catch {
    return null;
  }
  return resolved;
}
function renderStaticDirectoryIndex(dirPath, urlPath) {
  const cleanUrlPath = urlPath.endsWith("/") ? urlPath : `${urlPath}/`;
  const entries = import_node_fs3.default.readdirSync(dirPath, { withFileTypes: true }).filter((entry) => !entry.name.startsWith(".") && !entry.isSymbolicLink()).sort((a, b) => {
    if (a.isDirectory() !== b.isDirectory()) return a.isDirectory() ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  const itemsHtml = entries.map((entry) => {
    const suffix = entry.isDirectory() ? "/" : "";
    const href = escapeHtmlText(encodeURI(`${cleanUrlPath}${entry.name}${suffix}`));
    const label = escapeHtmlText(`${entry.name}${suffix}`);
    const badge = entry.isDirectory() ? "Carpeta" : import_path.default.extname(entry.name).toLowerCase() || "Archivo";
    return `<li style="margin:6px 0;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border:1px solid #e2e8f0;border-radius:8px;background:#fff;">
        <a href="${href}" style="color:#7c2d48;font-weight:600;text-decoration:none;word-break:break-all;">${label}</a>
        <span style="font-size:12px;color:#64748b;font-family:monospace;">${escapeHtmlText(badge)}</span>
      </li>`;
  }).join("\n");
  const parentHref = cleanUrlPath !== "/" ? escapeHtmlText(encodeURI(cleanUrlPath.replace(/[^/]+\/$/, "") || "/")) : null;
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>\xCDndice de ${escapeHtmlText(cleanUrlPath)}</title>
  </head>
  <body style="margin:0;padding:24px;font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;">
    <main style="max-width:720px;margin:0 auto;">
      <h1 style="font-size:18px;margin:0 0 6px;">Contenido de ${escapeHtmlText(cleanUrlPath)}</h1>
      <p style="font-size:13px;color:#475569;margin:0 0 16px;">M\xF3dulos y subcarpetas disponibles en el servidor.</p>
      ${parentHref ? `<div style="margin-bottom:12px;"><a href="${parentHref}" style="font-size:13px;color:#334155;text-decoration:none;font-weight:600;">\u2190 Subir nivel</a></div>` : ""}
      <ul style="list-style:none;padding:0;margin:0;">
        ${itemsHtml || `<li style="padding:12px;color:#64748b;font-size:13px;">Carpeta vac\xEDa</li>`}
      </ul>
    </main>
  </body>
</html>`;
}
function createInternalFolderAndHtmlMiddleware(staticRoots, options) {
  const activeRoots = staticRoots.filter((spec) => import_node_fs3.default.existsSync(spec.dir));
  return (req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const reqPath = req.path || "/";
    if (reqPath.startsWith("/api/") || reqPath.startsWith("/p/") || reqPath.startsWith("/hermes-apps") || reqPath.startsWith("/hermes-workspace") || reqPath.startsWith("/@") || reqPath.startsWith("/src/") || reqPath.startsWith("/node_modules/")) {
      return next();
    }
    if (!options?.allowRoot && (reqPath === "/" || reqPath === "/index.html")) {
      return next();
    }
    for (const rootSpec of activeRoots) {
      const rootDir = rootSpec.dir;
      const resolved = safeResolveStaticPath(rootDir, reqPath, Boolean(rootSpec.enforceBlocklist));
      const stat = resolved ? tryStat(resolved) : null;
      if (resolved && stat) {
        if (stat.isDirectory()) {
          if (!reqPath.endsWith("/")) {
            const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
            return res.redirect(302, `${reqPath}/${qs}`);
          }
          const idxHtml = import_path.default.join(resolved, "index.html");
          if (tryStat(idxHtml)?.isFile()) {
            res.setHeader("Cache-Control", "no-cache");
            return res.sendFile(idxHtml);
          }
          const idxHtm = import_path.default.join(resolved, "index.htm");
          if (tryStat(idxHtm)?.isFile()) {
            res.setHeader("Cache-Control", "no-cache");
            return res.sendFile(idxHtm);
          }
          if (reqPath !== "/") {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.setHeader("Cache-Control", "no-cache");
            return res.send(renderStaticDirectoryIndex(resolved, reqPath));
          }
        } else if (stat.isFile()) {
          if (/\.(html?|htm)$/i.test(resolved)) {
            res.setHeader("Cache-Control", "no-cache");
          }
          return res.sendFile(resolved);
        }
      }
      if (!import_path.default.extname(reqPath) && !reqPath.endsWith("/")) {
        for (const ext of [".html", ".htm"]) {
          const resolvedHtml = safeResolveStaticPath(
            rootDir,
            `${reqPath}${ext}`,
            Boolean(rootSpec.enforceBlocklist)
          );
          if (resolvedHtml && tryStat(resolvedHtml)?.isFile()) {
            res.setHeader("Cache-Control", "no-cache");
            return res.sendFile(resolvedHtml);
          }
        }
      }
    }
    return next();
  };
}
app.use("/api", (_req, res) => {
  return res.status(404).json({
    success: false,
    error: true,
    message: "Endpoint /api no encontrado."
  });
});
app.use((err, req, res, next) => {
  if (req.path.startsWith("/api/") || req.originalUrl.startsWith("/api/")) {
    const status = Number(err?.status || err?.statusCode) || 400;
    return res.status(status).json({
      success: false,
      error: true,
      message: err?.message || "Error procesando la petici\xF3n JSON en el servidor."
    });
  }
  return next(err);
});
async function startServer() {
  const httpServer = import_http.default.createServer(app);
  const publicPath = import_path.default.resolve(process.cwd(), "public");
  if (process.env.NODE_ENV !== "production") {
    if (process.env.DISABLE_HMR === "true") {
      app.get("/@vite/client", (_req, res) => {
        res.type("application/javascript");
        res.setHeader("Cache-Control", "no-store");
        res.send(`
const sheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== "." && url[0] !== "/") return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return pathname + "?" + queryToInject + (search ? "&" + search.slice(1) : "") + (hash || "");
}
export class ErrorOverlay extends HTMLElement {}
`);
      });
    }
    app.use(
      createInternalFolderAndHtmlMiddleware(
        [{ dir: publicPath }],
        { allowRoot: false }
      )
    );
    const vite = await (0, import_vite.createServer)({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === "true" ? false : { server: httpServer }
      },
      appType: "mpa"
    });
    app.use((req, res, next) => {
      const reqPath = (req.path || "").toLowerCase();
      if (reqPath.startsWith("/.env") || reqPath.startsWith("/.git") || reqPath.startsWith("/src/server") || reqPath.startsWith("/scripts") || reqPath.startsWith("/hermes-workspace") || reqPath.startsWith("/dist-express") || reqPath.startsWith("/@fs/") || /^\/(package(-lock)?\.json|bun\.lockb?|tsconfig\.json|metadata\.json|server\.ts|vite\.config\.ts|walkthrough\.md)$/.test(reqPath)) {
        return res.status(404).send("Not Found");
      }
      return next();
    });
    app.use(vite.middlewares);
  } else {
    const currentDir = typeof __dirname !== "undefined" ? __dirname : process.cwd();
    const distPath = import_node_fs3.default.existsSync(import_path.default.join(process.cwd(), "dist", "index.html")) ? import_path.default.join(process.cwd(), "dist") : import_node_fs3.default.existsSync(import_path.default.join(currentDir, "index.html")) ? currentDir : import_path.default.join(process.cwd(), "dist");
    const staticRootSpecs = [
      { dir: distPath },
      ...import_node_fs3.default.existsSync(publicPath) && publicPath !== distPath ? [{ dir: publicPath }] : []
    ];
    app.use(createInternalFolderAndHtmlMiddleware(staticRootSpecs, { allowRoot: true }));
    for (const rootDir of Array.from(/* @__PURE__ */ new Set([distPath, ...import_node_fs3.default.existsSync(publicPath) ? [publicPath] : []]))) {
      app.use(
        import_express.default.static(rootDir, {
          extensions: ["html", "htm"],
          index: ["index.html", "index.htm"]
        })
      );
    }
    app.use((req, res) => {
      if (req.path.startsWith("/api/")) {
        return res.status(404).json({ error: "Endpoint no encontrado" });
      }
      if (req.path === "/" || req.path === "/index.html") {
        return res.sendFile(import_path.default.join(distPath, "index.html"));
      }
      return res.status(404).type("text/html; charset=utf-8").send(
        `<!doctype html><html lang="es"><head><meta charset="utf-8" /><title>404 - No encontrado</title></head><body style="font-family:system-ui,sans-serif;padding:32px;color:#0f172a;background:#f8fafc;"><h1>404 \u2014 Ruta o subcarpeta no encontrada</h1><p>La ruta <code>${escapeHtmlText(req.path)}</code> no existe en el servidor.</p><p><a href="/" style="color:#7c2d48;font-weight:600;">Volver a WXDIV Studio</a></p></body></html>`
      );
    });
  }
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`WXDIV 3.0 Server running on http://localhost:${PORT}`);
  });
}
startServer();
//# sourceMappingURL=server.cjs.map
