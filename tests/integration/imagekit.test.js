import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { createImageKit } from "../../src/server/infra/imagekit/imagekit.js";

const FILE_ID = "a".repeat(24);
const FOLDER = "/dibaieat/restaurants/r1/items/";

const details = (over = {}) => ({
  filePath: `${FOLDER}pic.jpg`,
  mime: "image/jpeg",
  size: 100_000,
  url: "https://ik.example.com/x/dibaieat/pic.jpg",
  ...over,
});

function setup(file, status = 200) {
  const fetchImpl = vi.fn(async (url, init) => {
    if (init.method === "DELETE") return { ok: true, status: 204 };
    return { ok: status === 200, status, json: async () => file };
  });
  const ik = createImageKit({
    urlEndpoint: "https://ik.example.com/x/",
    publicKey: "pub",
    privateKey: "priv-secret",
    fetchImpl,
  });
  return { ik, fetchImpl };
}
const deleted = (fetchImpl) => fetchImpl.mock.calls.some(([, init]) => init.method === "DELETE");

describe("ImageKit signed upload params", () => {
  it("signs token+expire with HMAC-SHA1 using the private key, short expiry", () => {
    const { ik } = setup(details());
    const p = ik.authParams();
    const expected = createHmac("sha1", "priv-secret")
      .update(`${p.token}${p.expire}`)
      .digest("hex");
    expect(p.signature).toBe(expected);
    expect(p.expire - Math.floor(Date.now() / 1000)).toBeLessThanOrEqual(300);
    expect(JSON.stringify(p)).not.toContain("priv-secret");
    expect(ik.authParams().token).not.toBe(p.token);
  });
});

describe("ImageKit verifyImage (never trust client-supplied files)", () => {
  it("accepts a valid image in the right folder and returns the server-read URL", async () => {
    const { ik } = setup(details());
    await expect(ik.verifyImage(FILE_ID, FOLDER)).resolves.toEqual({
      fileId: FILE_ID,
      url: "https://ik.example.com/x/dibaieat/pic.jpg",
    });
  });

  it("rejects malformed file ids without calling ImageKit (no path injection)", async () => {
    const { ik, fetchImpl } = setup(details());
    await expect(ik.verifyImage("../../files", FOLDER)).rejects.toMatchObject({ status: 400 });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("rejects a file from ANOTHER folder and does NOT delete it", async () => {
    const { ik, fetchImpl } = setup(
      details({ filePath: "/dibaieat/restaurants/OTHER/items/x.jpg" }),
    );
    await expect(ik.verifyImage(FILE_ID, FOLDER)).rejects.toMatchObject({ status: 400 });
    expect(deleted(fetchImpl)).toBe(false);
  });

  it.each([
    ["wrong mime type", { mime: "text/html" }],
    ["svg", { mime: "image/svg+xml" }],
    ["too large", { size: 10 * 1024 * 1024 }],
    ["foreign domain", { url: "https://evil.example/x.jpg" }],
  ])("rejects %s and deletes the bad upload from the caller's own folder", async (_n, over) => {
    const { ik, fetchImpl } = setup(details(over));
    await expect(ik.verifyImage(FILE_ID, FOLDER)).rejects.toMatchObject({ status: 400 });
    expect(deleted(fetchImpl)).toBe(true);
  });

  it("maps unknown files to 400 and upstream failures to 502", async () => {
    await expect(setup(null, 404).ik.verifyImage(FILE_ID, FOLDER)).rejects.toMatchObject({
      status: 400,
    });
    await expect(setup(null, 500).ik.verifyImage(FILE_ID, FOLDER)).rejects.toMatchObject({
      status: 502,
    });
  });
});
