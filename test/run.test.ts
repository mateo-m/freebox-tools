import { afterEach, expect, test } from "bun:test";
import { join } from "node:path";

import { getLocalAddress, runApp } from "../src/index.js";
import { CLOCK, createAppFolder } from "./app.js";
import { createFakePlayer } from "./fake-player.js";

const stops: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

const startPlayer = async (files: readonly string[]) => {
  const player = await createFakePlayer(files);

  stops.push(player.stop);

  return player;
};

const startRefusal = (response: () => Response) => {
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: response });

  stops.push(() => server.stop(true));

  return `127.0.0.1:${server.port}`;
};

const runCommand = (...args: readonly string[]) =>
  Bun.spawn([process.execPath, join(import.meta.dirname, "..", "src", "cli.ts"), "run", ...args], {
    stdout: "pipe",
    stderr: "pipe",
    windowsHide: true,
  });

const readUntil = async (stream: ReadableStream<Uint8Array>, text: string) => {
  let output = "";

  for await (const chunk of stream) {
    output += new TextDecoder().decode(chunk);
    if (output.includes(text)) return output;
  }

  throw new Error(`The output ended without "${text}": ${output}`);
};

test("the command opens the app, shows both logs, and ends when the Player closes them", async () => {
  const player = await startPlayer(["manifest.json", "main.qml", "parts/Clock.qml"]);
  const folder = await createAppFolder(CLOCK);
  const command = runCommand(folder, "--player", player.address, "--port", "0");

  for (const log of player.logs) (await log).end();

  const [stdout, stderr] = await Promise.all([
    new Response(command.stdout).text(),
    new Response(command.stderr).text(),
  ]);

  expect(await command.exited).toBe(0);
  expect(stdout).toContain("a line from the app\n");
  expect(stderr).toBe("a warning from the app\n");
  expect(player.read["parts/Clock.qml"]).toBe(CLOCK["parts/Clock.qml"] as string);
  expect(player.requests as unknown[]).toEqual([
    {
      path: "/pub/devel",
      body: {
        jsonrpc: "2.0",
        id: "1",
        method: "debug_qml_app",
        params: {
          manifest_url: expect.stringMatching(/^http:\/\/127\.0\.0\.1:\d+\/manifest\.json$/),
          entry_point: "main",
          wait: false,
        },
      },
    },
  ]);
});

test.skipIf(process.platform === "win32")("Ctrl+C closes the logs and ends the command", async () => {
  const player = await startPlayer([]);
  const command = runCommand(await createAppFolder(CLOCK), "--player", player.address, "--port", "0");
  const closed = player.logs.map(async (log) => {
    const socket = await log;

    await new Promise((resolve) => socket.once("close", resolve));
  });

  await readUntil(command.stdout, "Press Ctrl+C to stop");
  command.kill("SIGINT");

  await Promise.all(closed);
  expect(await command.exited).toBe(0);
  expect(command.signalCode).toBeNull();
});

test("a function can answer the requests of the Player", async () => {
  const player = await startPlayer(["manifest.json", "made/up.qml"]);

  const run = await runApp((request) => new Response(new URL(request.url).pathname), {
    player: player.address,
    port: 0,
  });

  expect(player.read).toEqual({
    "manifest.json": "/manifest.json",
    "made/up.qml": "/made/up.qml",
  });

  run.stop();
  await run.closed;

  const address = player.requests[0]?.body.params.manifest_url ?? "";

  expect(address).not.toBe("");
  await expect(fetch(address)).rejects.toThrow();
});

test("the reason of the Player is in the error", async () => {
  const player = startRefusal(() =>
    Response.json({ jsonrpc: "2.0", id: "1", error: { code: 1, message: "Another app runs" } }),
  );
  const command = runCommand(await createAppFolder(CLOCK), "--player", player, "--port", "0");

  expect(await new Response(command.stderr).text()).toContain("Another app runs");
  expect(await command.exited).toBe(1);
});

test.each([
  ["an HTTP error", () => new Response("no", { status: 404 }), "HTTP 404"],
  ["an answer with no ports", () => Response.json({ result: {} }), "Unknown answer"],
])("%s of the Player is an error", async (_, answer, message) => {
  const run = runApp(await createAppFolder(CLOCK), { player: startRefusal(answer), port: 0 });

  await expect(run).rejects.toThrow(message);
});

test("a folder that is not an app is refused before the Player gets a request", async () => {
  const player = await startPlayer([]);
  const folder = await createAppFolder({ "main.qml": "" });

  await expect(runApp(folder, { player: player.address, port: 0 })).rejects.toThrow("manifest.json");
  expect(player.requests).toEqual([]);
});

test("the local address is the one that reaches the Player", async () => {
  expect(await getLocalAddress("127.0.0.1")).toBe("127.0.0.1");
});
