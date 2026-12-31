import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";

import { findQtTool } from "../src/index.js";
import { createAppFolder } from "./app.js";

const { QT5_BIN } = process.env;

afterEach(() => {
  if (QT5_BIN === undefined) delete process.env.QT5_BIN;
  else process.env.QT5_BIN = QT5_BIN;
});

test("the tool in QT5_BIN is found", async () => {
  const file = process.platform === "win32" ? "qml.exe" : "qml";
  const folder = await createAppFolder({ [file]: "" });

  process.env.QT5_BIN = folder;

  expect(findQtTool("qml")).toBe(join(folder, file));
});

// A Mac of a developer can have the tools in the folder of Homebrew.
test.skipIf(process.platform === "darwin")("a missing tool is an error", async () => {
  process.env.QT5_BIN = await createAppFolder({});

  expect(() => findQtTool("qmltestrunner")).toThrow("QT5_BIN");
});
