/**
 * A GLB made in code: the Rocketbox rig's bone and morph names (from the engine's rig description), one triangle, no textures. About 1 KB, ours,
 * so a test can run the realistic-avatar path without committing the 70 MB character (VIK-169).
 */
import { ROCKETBOX_RIG } from "../../engine/src/realistic-rigs.ts";

export const GUEST_MORPHS = ["AK_25_JawOpen", "AK_34_MouthLowerDownLeft", "AK_35_MouthLowerDownRight", "AK_09_EyeBlinkLeft", "AK_10_EyeBlinkRight", "AK_38_MouthPucker", "AK_32_MouthFunnel", "AK_44_MouthSmileLeft", "AK_45_MouthSmileRight", "AK_46_MouthStretchLeft", "AK_47_MouthStretchRight"];

export function tinyGuestGlb(): Buffer {
  const b = ROCKETBOX_RIG.bones;
  // node list: 0 = scene root, then the skeleton as a chain/branches with positions in metres, then the mesh
  const nodes: { name: string; children?: number[]; translation?: number[]; mesh?: number }[] = [];
  const add = (name: string, translation: number[], parent?: number) => {
    nodes.push({ name, translation });
    const i = nodes.length - 1;
    if (parent !== undefined) (nodes[parent]!.children ??= []).push(i);
    return i;
  };
  const root = add(b.root, [0, 0, 0]);
  const hips = add(b.hips, [0, 1, 0], root);
  const spine = b.spine.reduce((p, n) => add(n, [0, 0.15, 0], p), hips);
  const head = add(b.head, [0, 0.35, 0], spine);
  add(b.leftEye!, [0.03, 0.08, 0.08], head);
  add(b.rightEye!, [-0.03, 0.08, 0.08], head);
  for (const [side, s] of [[b.left, 1], [b.right, -1]] as const) {
    const arm = add(side.upperArm, [0.2 * s, 0.3, 0], spine);
    add(side.hand, [0.25 * s, 0, 0], add(side.foreArm, [0.3 * s, 0, 0], arm));
    add(side.calf, [0, -0.45, 0], add(side.thigh, [0.1 * s, 0, 0], hips));
  }
  nodes.push({ name: "body", mesh: 0 });
  const scene = [root, nodes.length - 1];
  const bin = Buffer.from(new Float32Array([0, 0, 0, 0.1, 0, 0, 0, 0.1, 0]).buffer);
  const json = {
    asset: { version: "2.0" },
    scene: 0,
    scenes: [{ nodes: scene }],
    nodes,
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, targets: GUEST_MORPHS.map(() => ({ POSITION: 0 })) }], extras: { targetNames: GUEST_MORPHS } }],
    accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [0, 0, 0], max: [0.1, 0.1, 0] }],
    bufferViews: [{ buffer: 0, byteLength: bin.length }],
    buffers: [{ byteLength: bin.length }],
  };
  const pad = (buf: Buffer, byte: number) => Buffer.concat([buf, Buffer.alloc((4 - (buf.length % 4)) % 4, byte)]);
  const j = pad(Buffer.from(JSON.stringify(json)), 0x20);
  const chunk = (type: number, data: Buffer) => {
    const h = Buffer.alloc(8);
    h.writeUInt32LE(data.length, 0);
    h.writeUInt32LE(type, 4);
    return Buffer.concat([h, data]);
  };
  const body = Buffer.concat([chunk(0x4e4f534a, j), chunk(0x004e4942, pad(bin, 0))]);
  const head12 = Buffer.alloc(12);
  head12.write("glTF", 0, "ascii");
  head12.writeUInt32LE(2, 4);
  head12.writeUInt32LE(12 + body.length, 8);
  return Buffer.concat([head12, body]);
}
