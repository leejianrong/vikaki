/**
 * Record the page, picture and voice together, as WebM chunks (VIK-171). The page does it for itself (`?capture=1`) because the canvas and the voice
 * are both here, on one clock, so the two tracks stay in step; `vikaki stream --webm` collects the chunks and serves them.
 */
export interface CaptureOptions {
  canvas: HTMLCanvasElement;
  /** The voices (`AudioSession.captureStream`). Without it the recording is picture only. */
  audio?: MediaStream;
  fps: number;
  /** Receives each chunk as it is made, about every `sliceMs`. */
  onChunk(chunk: Blob): void;
  /** Video bits per second. */
  bitrate?: number;
  sliceMs?: number;
}

export interface CaptureDeps {
  Recorder: typeof MediaRecorder;
}

/** The first container and codec pair this browser can record: VP8 and Opus in WebM (Chromium has them without extra codecs). */
export function pickMime(isSupported: (type: string) => boolean): string | undefined {
  return ["video/webm;codecs=vp8,opus", "video/webm;codecs=vp9,opus", "video/webm"].find(isSupported);
}

export function startCapture(o: CaptureOptions, deps: CaptureDeps = { Recorder: MediaRecorder }): { stop(): void; mimeType: string } {
  const mimeType = pickMime((t) => deps.Recorder.isTypeSupported(t));
  if (!mimeType) throw new Error("this browser cannot record WebM");
  const video = o.canvas.captureStream(o.fps);
  const stream = new MediaStream([...video.getVideoTracks(), ...(o.audio?.getAudioTracks() ?? [])]);
  const rec = new deps.Recorder(stream, { mimeType, videoBitsPerSecond: o.bitrate ?? 2_500_000, audioBitsPerSecond: 128_000 });
  rec.ondataavailable = (e) => {
    if (e.data.size > 0) o.onChunk(e.data);
  };
  rec.start(o.sliceMs ?? 100);
  return { mimeType, stop: () => rec.state !== "inactive" && rec.stop() };
}

/** Bytes as base64, in slices so a large chunk never overflows the argument limit. */
export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(out);
}
