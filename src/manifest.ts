import { existsSync } from "node:fs";
import { join } from "node:path";

export type Manifest = {
  readonly name: string;
  readonly identifier: string;
  readonly version: string;
  readonly icon: string;
  readonly entryPoints: Readonly<Record<string, { readonly file: string }>>;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseManifest = (manifest: unknown, files: readonly string[]): Manifest => {
  if (!isRecord(manifest)) throw new Error("manifest.json must hold an object");

  const readText = (key: string, format: RegExp, expected: string) => {
    const value = manifest[key];

    if (typeof value !== "string" || !format.test(value)) {
      throw new Error(`manifest.json: "${key}" must be ${expected}`);
    }

    return value;
  };

  const readFile = (key: string, value: unknown) => {
    if (typeof value !== "string" || !files.includes(value)) {
      throw new Error(`manifest.json: "${key}" must be the path of a file in the app folder`);
    }

    return value;
  };

  const { icon, entryPoints } = manifest;

  if (!isRecord(entryPoints) || !("main" in entryPoints)) {
    throw new Error('manifest.json: "entryPoints" must have a "main" entry point');
  }

  return {
    name: readText("name", /\S/, "a name"),
    // The rule of Free's own packager, the Freebox plugin for Qt Creator.
    identifier: readText("identifier", /^\w+(\.\w+)+$/, "like org.example.clock"),
    version: readText("version", /^\d+(\.\d+)*$/, "numbers with dots, like 1.0.0"),
    icon: readFile("icon", icon),
    entryPoints: Object.fromEntries(
      Object.entries(entryPoints).map(([key, entry]) => [
        key,
        { file: readFile(`entryPoints.${key}.file`, isRecord(entry) ? entry.file : undefined) },
      ]),
    ),
  };
};

/** Reads an app folder. `files` is sorted, has `/` between folders, and leaves out hidden files. */
export const readApp = async (folder: string) => {
  const manifestFile = join(folder, "manifest.json");

  if (!existsSync(manifestFile)) throw new Error(`${folder} has no manifest.json`);

  const files = [...new Bun.Glob("**/*").scanSync(folder)]
    .map((file) => file.replaceAll("\\", "/"))
    .sort();

  const manifest: unknown = await Bun.file(manifestFile)
    .json()
    .catch((error: unknown) => {
      throw new Error("manifest.json is not valid JSON", { cause: error });
    });

  return { files, manifest: parseManifest(manifest, files) };
};
