import React, { useEffect, useRef, useState } from "react";
import { Pause, Play, Volume2, Music2 } from "lucide-react";
import type { MusicTrackArtifact } from "../types";

interface MusicLabPlayerProps {
  track: MusicTrackArtifact;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export const MusicLabPlayer: React.FC<MusicLabPlayerProps> = ({ track }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeChordIdx, setActiveChordIdx] = useState(0);
  const [activeBeat, setActiveBeat] = useState(0);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const stepRef = useRef(0);

  const stopAudio = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setIsPlaying(false);
    setActiveBeat(0);
  };

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

  const togglePlay = async () => {
    if (isPlaying) {
      stopAudio();
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }
    audioCtxRef.current = ctx;
    stepRef.current = 0;
    setIsPlaying(true);

    const chords =
      track.chordProgression && track.chordProgression.length > 0
        ? track.chordProgression
        : [
            { name: "Am7", padNotes: [57, 60, 64, 67], bassNote: 45 },
            { name: "Fmaj7", padNotes: [53, 57, 60, 64], bassNote: 41 },
            { name: "Dm7", padNotes: [50, 53, 57, 60], bassNote: 38 },
            { name: "Em7", padNotes: [52, 55, 59, 62], bassNote: 40 },
          ];

    const bpm = Math.min(145, Math.max(80, track.bpm || 122));
    const eighthMs = (60 / bpm / 2) * 1000;

    const triggerStep = () => {
      if (!audioCtxRef.current) return;
      const now = audioCtxRef.current.currentTime;
      const step = stepRef.current;
      const chordIdx = Math.floor(step / 8) % chords.length;
      const beatInBar = step % 8;
      const chord = chords[chordIdx];

      setActiveChordIdx(chordIdx);
      setActiveBeat(beatInBar);

      // Deep House 4-on-the-floor kick on even eighth notes (0, 2, 4, 6)
      if (beatInBar % 2 === 0) {
        const kickOsc = audioCtxRef.current.createOscillator();
        const kickGain = audioCtxRef.current.createGain();
        kickOsc.type = "sine";
        kickOsc.frequency.setValueAtTime(125, now);
        kickOsc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        kickGain.gain.setValueAtTime(0.42, now);
        kickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        kickOsc.connect(kickGain).connect(audioCtxRef.current.destination);
        kickOsc.start(now);
        kickOsc.stop(now + 0.25);
      }

      // Off-beat crisp closed hi-hat on odd eighths (1, 3, 5, 7)
      if (beatInBar % 2 === 1) {
        const bufferSize = audioCtxRef.current.sampleRate * 0.05;
        const buffer = audioCtxRef.current.createBuffer(1, bufferSize, audioCtxRef.current.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        const noise = audioCtxRef.current.createBufferSource();
        noise.buffer = buffer;
        const filter = audioCtxRef.current.createBiquadFilter();
        filter.type = "highpass";
        filter.frequency.value = 6500;
        const hatGain = audioCtxRef.current.createGain();
        hatGain.gain.setValueAtTime(0.08, now);
        hatGain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
        noise.connect(filter).connect(hatGain).connect(audioCtxRef.current.destination);
        noise.start(now);
      }

      // Warm sub-bass groove
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6) {
        const bassOsc = audioCtxRef.current.createOscillator();
        const bassFilter = audioCtxRef.current.createBiquadFilter();
        const bassGain = audioCtxRef.current.createGain();
        bassOsc.type = "triangle";
        bassOsc.frequency.setValueAtTime(midiToFreq(chord.bassNote), now);
        bassFilter.type = "lowpass";
        bassFilter.frequency.setValueAtTime(340, now);
        bassGain.gain.setValueAtTime(0.22, now);
        bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        bassOsc.connect(bassFilter).connect(bassGain).connect(audioCtxRef.current.destination);
        bassOsc.start(now);
        bassOsc.stop(now + 0.3);
      }

      // Atmospheric Deep House warm chord pad on beat 0 of bar
      if (beatInBar === 0) {
        const padDuration = (eighthMs * 7.6) / 1000;
        for (const note of chord.padNotes.slice(0, 4)) {
          const padOsc = audioCtxRef.current.createOscillator();
          const padFilter = audioCtxRef.current.createBiquadFilter();
          const padGain = audioCtxRef.current.createGain();
          padOsc.type = "sawtooth";
          padOsc.frequency.setValueAtTime(midiToFreq(note), now);
          padFilter.type = "lowpass";
          padFilter.frequency.setValueAtTime(950, now);
          padGain.gain.setValueAtTime(0.001, now);
          padGain.gain.linearRampToValueAtTime(0.045, now + 0.12);
          padGain.gain.exponentialRampToValueAtTime(0.001, now + padDuration);
          padOsc.connect(padFilter).connect(padGain).connect(audioCtxRef.current.destination);
          padOsc.start(now);
          padOsc.stop(now + padDuration + 0.02);
        }
      }

      stepRef.current += 1;
    };

    triggerStep();
    timerRef.current = window.setInterval(triggerStep, eighthMs);
  };

  return (
    <div className="mt-5 rounded-2xl border border-white/10 bg-[#0B121F] overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Music2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Music Lab</span>
            <span aria-hidden="true">·</span>
            <span>{track.genre}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums font-mono">{track.bpm} BPM</span>
            <span aria-hidden="true">·</span>
            <span>{track.musicalKey}</span>
          </div>
          <h4 className="mt-1 text-lg font-semibold text-white truncate">{track.title}</h4>
          <p className="mt-0.5 text-xs text-slate-400">{track.vocalArrangement}</p>
        </div>

        <button
          type="button"
          onClick={togglePlay}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors whitespace-nowrap shrink-0"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          <span>{isPlaying ? "Остановить синтезатор" : "Слушать грув (Web Audio)"}</span>
        </button>
      </div>

      {/* Chord Progression Visualizer */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-[#080E18] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Volume2 className="w-4 h-4 text-slate-400 shrink-0" />
          <span className="text-xs text-slate-400 mr-1">Прогрессия:</span>
          {track.chordProgression.map((chord, idx) => (
            <div
              key={`${chord.name}-${idx}`}
              className={`px-3 py-1.5 rounded-lg text-xs font-mono tabular-nums border transition-colors ${
                isPlaying && activeChordIdx === idx
                  ? "bg-emerald-500/20 border-emerald-400/60 text-emerald-200"
                  : "bg-slate-900/80 border-white/10 text-slate-300"
              }`}
            >
              {chord.name}
            </div>
          ))}
        </div>

        <div className="flex items-center gap-1.5" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5, 6, 7].map((beat) => (
            <span
              key={beat}
              className={`h-2 w-2 rounded-sm transition-opacity ${
                isPlaying && activeBeat === beat
                  ? "bg-emerald-400 opacity-100"
                  : beat % 2 === 0
                    ? "bg-slate-600 opacity-50"
                    : "bg-slate-700 opacity-30"
              }`}
            />
          ))}
        </div>
      </div>

      {/* Lyrics Grid */}
      <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-5">
        {track.lyrics.map((section, idx) => (
          <div key={idx} className="space-y-2 pb-3 border-b border-white/5 md:border-b-0">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="font-semibold text-emerald-300">{section.section}</span>
              <span aria-hidden="true">·</span>
              <span>{section.performer}</span>
            </div>
            <div className="space-y-1 text-sm leading-relaxed text-slate-200">
              {section.lines.map((line, lIdx) => (
                <p key={lIdx}>{line}</p>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
