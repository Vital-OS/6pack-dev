// Erzeugt eine eigene MP4. Standard: Paketkopie für mobile Uploads.
// exact: framegenauer Schnitt per Neukodierung für Video-Control (WebCodecs).
// Auf dem iPhone (Safari, PWA, iframe) fällt alles andere aus:
// ffmpeg.wasm braucht SharedArrayBuffer und sprengt den Speicher,
// MediaRecorder und captureStream liefern dort oft ein Standbild,
// WebCodecs-Neukodierung von HEVC ist auf dem Gerät nicht verlässlich.
// Stattdessen werden die vorhandenen Pakete kopiert (H.264 oder HEVC, auch MOV).
// Geht das nicht, bricht der Upload ab. Das Original bleibt lokal.
// Die Tonspur fällt weg: Übungsvideos laufen immer stumm, Gespräche im Studio
// sollen nicht mit hochgehen, und die Datei wird kleiner.

import { MAX_VIDEO_BYTES } from './exerciseVideo.js';

function unavailable() {
  const error = new Error('Der Clip konnte auf diesem Gerät nicht geschnitten werden.');
  error.code = 'clip-cut-unavailable';
  return error;
}

export async function cutExerciseClip(file, start, end, onProgress, { exact = false } = {}) {
  const {
    Input, Output, Conversion, Mp4OutputFormat, BufferTarget, BlobSource, BufferSource, MP4, QTFF,
  } = await import('mediabunny');
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF] });
  try {
    const target = new BufferTarget();
    const output = new Output({
      format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
      target,
    });
    const conversion = await Conversion.init({
      input,
      output,
      tracks: 'primary',
      audio: { discard: true },
      trim: { start, end },
      // Video-Control removes every frame outside the selection. Packet copy
      // can retain an earlier keyframe, so explicit edits must transcode.
      copy: exact ? false : { mode: 'forced', boundaryPolicy: 'expand', shiftTolerance: 0 },
      ...(exact ? { video: { codec: 'avc' } } : {}),
      showWarnings: false,
    });
    const videoKept = conversion.utilizedTracks.some((track) => track.isVideoTrack());
    if (!conversion.isValid || !videoKept) {
      if (exact) throw new Error('Dieses Gerät unterstützt den framegenauen Videoschnitt nicht. Bitte Video-Control in einem Browser mit H.264-WebCodecs-Unterstützung öffnen. Es wurde nichts ersetzt.');
      throw unavailable();
    }
    conversion.onProgress = (ratio) => onProgress?.(ratio);
    await conversion.execute();
    const buffer = target.buffer;
    if (!buffer || buffer.byteLength <= 0 || buffer.byteLength > MAX_VIDEO_BYTES) throw unavailable();
    let durationSeconds;
    const check = new Input({ source: new BufferSource(buffer), formats: [MP4, QTFF] });
    try {
      const tracks = await check.getTracks();
      if (tracks.some(track => track.isAudioTrack())) throw unavailable();
      const measured = await check.computeDuration();
      if (Number.isFinite(measured) && measured > 0) durationSeconds = measured;
      if (!durationSeconds) throw unavailable();
    } finally {
      check.dispose();
    }
    const clip = new File([buffer], 'clip.mp4', { type: 'video/mp4' });
    return { file: clip, durationSeconds };
  } finally {
    input.dispose();
  }
}
