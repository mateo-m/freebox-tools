#!/usr/bin/env bun
import { parseArgs } from "node:util";

import { findPlayer } from "./find-player.js";
import { pack } from "./pack.js";
import { runApp } from "./run.js";

const USAGE = `Usage:
  freebox-tools pack <app folder> [--out <file>]
  freebox-tools run <app folder> [--player <address>] [--port <port>]

pack  Write the package of the app. The default file is <name>-<version>.fbxqml.
run   Open the app on a Freebox Player in developer mode, and show its logs.
      Without --player, the first Player that answers on the local network is used.
      The default port of the app server is 8234.`;

const readFolder = (positionals: readonly string[]) => {
  const [folder, ...others] = positionals;

  if (folder === undefined || others.length > 0) throw new Error("Give one app folder");

  return folder;
};

const runPack = async (args: string[]) => {
  const { values, positionals } = parseArgs({
    args,
    options: { out: { type: "string" } },
    allowPositionals: true,
  });

  const { bytes, fileName, files, sha256 } = await pack(readFolder(positionals));
  const file = values.out ?? fileName;

  await Bun.write(file, bytes);
  console.info(`${file}\n${files.length} files, ${bytes.length} bytes\nsha256 ${sha256}`);
};

const runOnPlayer = async (args: string[]) => {
  const { values, positionals } = parseArgs({
    args,
    options: { player: { type: "string" }, port: { type: "string" } },
    allowPositionals: true,
  });

  if (values.port !== undefined && !/^\d{1,5}$/.test(values.port)) {
    throw new Error("--port must be a port number");
  }

  const folder = readFolder(positionals);
  const player = values.player ?? (await findPlayer());

  const run = await runApp(folder, {
    player,
    port: values.port === undefined ? undefined : Number(values.port),
  });

  process.once("SIGINT", run.stop);
  console.info(`The app is on the Player at ${player}. Press Ctrl+C to stop.`);
  await run.closed;
  console.info("The logs of the Player closed, and the app server stopped.");
};

const [command, ...args] = process.argv.slice(2);

try {
  if (command === "pack") await runPack(args);
  else if (command === "run") await runOnPlayer(args);
  else if (command === "--help" || command === "-h") console.info(USAGE);
  else throw new Error(USAGE);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
