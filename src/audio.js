// Plays the recorded voices, and everything else in one track (public/sound/bed.mp3), in the browser. The exported film gets the same sound.
export function createAudio(timeline) {
  const lines = [...timeline.scenes.flatMap((s) => s.lines), { id: 'bed', start: 0, file: 'sound/bed.mp3' }], clips = new Map(); let ctx, playing = [];
  async function load() {
    ctx ??= new AudioContext(); await ctx.resume();
    await Promise.all(lines.map(async (l) => { if (!clips.has(l.id)) try { clips.set(l.id, await ctx.decodeAudioData(await (await fetch(l.file ?? `voice/${l.id}.mp3`)).arrayBuffer())); } catch { /* not recorded yet: this line plays silently */ } }));
  }
  const stop = () => { for (const s of playing) s.stop(); playing = []; };
  /** Starts the sound at film time t. Returns a clock, so the picture can follow the sound. */
  function play(t) {
    stop(); const zero = ctx.currentTime + 0.03 - t;
    for (const l of lines) {
      const clip = clips.get(l.id), late = Math.max(0, t - l.start); if (!clip || late >= clip.duration) continue;
      const s = ctx.createBufferSource(); s.buffer = clip; s.connect(ctx.destination); s.start(zero + l.start + late, late); playing.push(s);
    }
    return () => ctx.currentTime - zero;
  }
  return { load, play, stop };
}
