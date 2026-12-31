import { expect, test } from "bun:test";
import { symlinkSync } from "node:fs";
import { join } from "node:path";

import { pack } from "../src/index.js";
import { CLOCK, MANIFEST, createAppFolder, type AppFiles } from "./app.js";

/** Words in an order that repeats only in part, so the compressor has matches of many lengths to choose. */
const createLongText = () => {
  const words = ["Item", "Text", "anchors", "width", "height", "focus", "Keys", "parent", "\n"];
  let state = 1;

  return Array.from({ length: 60_000 }, () => {
    state = (state * 48_271) % 2_147_483_647;

    return `${words[state % words.length]}${state % 7 === 0 ? state : ""}`;
  }).join(" ");
};

const packFiles = async (files: AppFiles) => await pack(await createAppFolder(files));

const readPackage = async (bytes: Uint8Array) => {
  const files = await new Bun.Archive(bytes).files();

  return Object.fromEntries(
    await Promise.all([...files].map(async ([name, file]) => [name, await file.bytes()] as const)),
  );
};

test("the package holds each file of the app, also in subfolders", async () => {
  const { bytes, files, fileName, manifest } = await packFiles(CLOCK);
  const encoder = new TextEncoder();

  expect(await readPackage(bytes)).toEqual(
    Object.fromEntries(
      Object.entries(CLOCK).map(([name, content]) => [
        name,
        typeof content === "string" ? encoder.encode(content) : content,
      ]),
    ),
  );
  expect(files).toEqual(["icon.png", "main.qml", "manifest.json", "parts/Clock.qml", "parts/qmldir"]);
  expect(fileName).toBe("Clock-1.2.3.fbxqml");
  expect(manifest.identifier).toBe("org.example.clock");
});

test("the bytes are the same on each computer", async () => {
  const { sha256, bytes } = await packFiles({ ...CLOCK, "words.js": createLongText() });

  expect(new Bun.CryptoHasher("sha256").update(bytes).digest("hex")).toBe(sha256);
  expect(sha256).toBe("1e58caad350d8b38d45afa0fae6c8fbf51eb62b2973e7d9f5ca67b1f38d782c1");
});

test("hidden files stay out of the package", async () => {
  const { files } = await packFiles({ ...CLOCK, ".DS_Store": "x", ".git/config": "x" });

  expect(files).toHaveLength(5);
});

test.skipIf(process.platform === "win32")("symbolic links stay out of the package", async () => {
  const folder = await createAppFolder(CLOCK);

  symlinkSync(join(folder, "main.qml"), join(folder, "link.qml"));
  symlinkSync(join(folder, "parts"), join(folder, "linked"));

  expect((await pack(folder)).files).toHaveLength(5);
});

test("the default file name is safe on each system", async () => {
  const manifest = { ...MANIFEST, name: "../a: b" };
  const { fileName } = await packFiles({ ...CLOCK, "manifest.json": JSON.stringify(manifest) });

  expect(fileName).toBe("..-a- b-1.2.3.fbxqml");
});

test.each([
  ["a space in a name", { "my page.qml": "" }, "my page.qml"],
  ["an accent in a folder", { "é/a.qml": "" }, "é/a.qml"],
  ["an earlier package", { "Clock-1.2.2.fbxqml": "" }, "Clock-1.2.2.fbxqml"],
  ["a path that is too long", { [`${"a".repeat(97)}.qml`]: "" }, "100 characters"],
])("%s is refused", async (_, files, message) => {
  await expect(packFiles({ ...CLOCK, ...files })).rejects.toThrow(message);
});

test("a path of 100 characters is accepted", async () => {
  const name = `parts/${"a".repeat(90)}.qml`;

  expect(name).toHaveLength(100);

  const { bytes } = await packFiles({ ...CLOCK, [name]: "Item {}" });

  expect(Object.keys(await readPackage(bytes))).toContain(name);
});

test.each([
  ["name", { name: "" }],
  ["identifier", { identifier: "clock" }],
  ["version", { version: "1.0-beta" }],
  ["version", { version: undefined }],
  ["icon", { icon: "missing.png" }],
  ["entryPoints", { entryPoints: { settings: { file: "main.qml" } } }],
  ["entryPoints.main.file", { entryPoints: { main: { file: "missing.qml" } } }],
  [
    "entryPoints.settings.file",
    { entryPoints: { ...MANIFEST.entryPoints, settings: { file: "missing.qml" } } },
  ],
])("a wrong %s in the manifest is refused", async (key, change) => {
  const manifest = JSON.stringify({ ...MANIFEST, ...change });

  await expect(packFiles({ ...CLOCK, "manifest.json": manifest })).rejects.toThrow(`"${key}"`);
});

test("a folder with no manifest is refused", async () => {
  await expect(packFiles({ "main.qml": "" })).rejects.toThrow("has no manifest.json");
});

test("a manifest that is not JSON is refused", async () => {
  await expect(packFiles({ ...CLOCK, "manifest.json": "{" })).rejects.toThrow("not valid JSON");
});
