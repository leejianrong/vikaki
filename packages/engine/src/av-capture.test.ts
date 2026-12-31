import { afterEach, describe, expect, it, vi } from "vitest";
import { pickMime, startCapture, toBase64 } from "./av-capture.ts";

afterEach(() => vi.unstubAllGlobals());

describe("pickMime (VIK-171)", () => {
  it("prefers VP8 with Opus, then VP9, then plain WebM, and says so when there is none", () => {
    expect(pickMime(() => true)).toBe("video/webm;codecs=vp8,opus");
    expect(pickMime((t) => t.includes("vp9") || t === "video/webm")).toBe("video/webm;codecs=vp9,opus");
    expect(pickMime((t) => t === "video/webm")).toBe("video/webm");
    expect(pickMime(() => false)).toBeUndefined();
  });
});

describe("toBase64", () => {
  it("round-trips bytes, including a chunk bigger than one slice", () => {
    const bytes = Uint8Array.from({ length: 100_000 }, (_, i) => i % 251);
    expect(new Uint8Array(Buffer.from(toBase64(bytes), "base64"))).toEqual(bytes);
  });
});

describe("startCapture", () => {
  class FakeRecorder {
    static supported = (_: string) => true;
    static isTypeSupported = (t: string) => FakeRecorder.supported(t);
    static last: FakeRecorder;
    state: "inactive" | "recording" = "inactive";
    ondataavailable?: (e: { data: { size: number } }) => void;
    sliceMs?: number;
    constructor(readonly stream: { tracks: string[] }, readonly options: { mimeType: string }) {
      FakeRecorder.last = this;
    }
    start(ms: number) {
      this.state = "recording";
      this.sliceMs = ms;
    }
    stop() {
      this.state = "inactive";
    }
  }
  const track = (kind: string) => kind;
  const stubStreams = () => vi.stubGlobal("MediaStream", class { constructor(readonly tracks: string[]) {} });
  const canvas = (fps: number[]) => ({ captureStream: (f: number) => (fps.push(f), { getVideoTracks: () => [track("video")] }) }) as unknown as HTMLCanvasElement;
  const deps = { Recorder: FakeRecorder as unknown as typeof MediaRecorder };

  it("records the canvas and the voice together, in slices, and hands each chunk on", () => {
    stubStreams();
    const fps: number[] = [];
    const got: unknown[] = [];
    const audio = { getAudioTracks: () => [track("audio")] } as unknown as MediaStream;
    const cap = startCapture({ canvas: canvas(fps), audio, fps: 24, onChunk: (b) => got.push(b) }, deps);
    expect(fps).toEqual([24]);
    expect(FakeRecorder.last.stream.tracks).toEqual(["video", "audio"]);
    expect(cap.mimeType).toBe("video/webm;codecs=vp8,opus");
    expect(FakeRecorder.last.sliceMs).toBe(100);
    FakeRecorder.last.ondataavailable!({ data: { size: 5 } });
    FakeRecorder.last.ondataavailable!({ data: { size: 0 } }); // an empty slice is not a chunk
    expect(got).toHaveLength(1);
    cap.stop();
    expect(FakeRecorder.last.state).toBe("inactive");
  });

  it("records the picture alone when there is no voice, and refuses when the browser cannot record WebM", () => {
    stubStreams();
    startCapture({ canvas: canvas([]), fps: 30, onChunk: () => {} }, deps);
    expect(FakeRecorder.last.stream.tracks).toEqual(["video"]);
    FakeRecorder.supported = () => false;
    expect(() => startCapture({ canvas: canvas([]), fps: 30, onChunk: () => {} }, deps)).toThrow(/cannot record WebM/);
    FakeRecorder.supported = () => true;
  });
});
