import { onTestFinished } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const MANIFEST = {
  name: "Clock",
  identifier: "org.example.clock",
  version: "1.2.3",
  icon: "icon.png",
  entryPoints: { main: { file: "main.qml", default: true } },
};

export type AppFiles = Readonly<Record<string, string | Uint8Array<ArrayBuffer>>>;

export const CLOCK: AppFiles = {
  "manifest.json": JSON.stringify(MANIFEST),
  "main.qml": 'import QtQuick 2.15\nimport "parts"\n\nClock {}\n',
  "icon.png": new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0xff]),
  "parts/qmldir": "Clock 1.0 Clock.qml\n",
  "parts/Clock.qml": 'import QtQuick 2.15\n\nText { text: "12:00" }\n',
};

export const createAppFolder = async (files: AppFiles) => {
  const folder = mkdtempSync(join(tmpdir(), "freebox-tools-"));

  onTestFinished(() => rmSync(folder, { recursive: true, force: true }));

  for (const [name, content] of Object.entries(files)) await Bun.write(join(folder, name), content);

  return folder;
};
