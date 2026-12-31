import { createHash } from "node:crypto";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { readApp, type Manifest } from "./manifest.js";
import { createTar } from "./tar.js";

export type AppPackage = {
  readonly manifest: Manifest;
  /** The paths in the package, sorted. */
  readonly files: readonly string[];
  /** `<name>-<version>.fbxqml` */
  readonly fileName: string;
  readonly bytes: Uint8Array;
  /** The SHA-256 of `bytes`, in hexadecimal. */
  readonly sha256: string;
};

const GZIP_SYSTEM_BYTE = 9;

/** Makes the package of the app in `folder`. The same files give the same bytes. */
export const pack = async (folder: string): Promise<AppPackage> => {
  const { files, manifest } = await readApp(folder);

  for (const file of files) {
    if (!/^[\w.-]+(\/[\w.-]+)*$/.test(file)) {
      throw new Error(`${file}: use only the letters a to z, digits, "_", "-" and "." in file names`);
    }

    if (file.endsWith(".fbxqml")) {
      throw new Error(`${file} is a package. Keep packages out of the app folder`);
    }
  }

  const contents = new Map<string, Uint8Array>();

  for (const file of files) contents.set(file, await Bun.file(join(folder, file)).bytes());

  const bytes = gzipSync(createTar(contents));

  // zlib writes the operating system of the computer here.
  bytes[GZIP_SYSTEM_BYTE] = 0x13;

  return {
    manifest,
    files,
    fileName: `${manifest.name.replace(/[<>:"/\\|?*]/g, "-")}-${manifest.version}.fbxqml`,
    bytes,
    sha256: createHash("sha256").update(bytes).digest("hex"),
  };
};
