import { afterEach, expect, test } from "bun:test";
import { connect } from "node:net";
import { basename, join } from "node:path";

import { serveApp, type AppServer } from "../src/index.js";
import { CLOCK, createAppFolder } from "./app.js";

const servers: AppServer[] = [];

afterEach(async () => {
  for (const server of servers.splice(0)) await server.stop();
});

const startServer = (folder: string) => {
  const server = serveApp(folder, { hostname: "127.0.0.1", port: 0 });

  servers.push(server);

  return server;
};

/** `fetch` removes `..` from an address, so this sends the request as it is. */
const readStatus = async ({ url }: AppServer, path: string) => {
  const socket = connect(Number(url.port), url.hostname);
  let reply = "";

  socket.write(`GET ${path} HTTP/1.1\r\nHost: ${url.host}\r\nConnection: close\r\n\r\n`);
  for await (const chunk of socket) reply += String(chunk);

  return Number(reply.split(" ")[1]);
};

test("a file in a subfolder is sent, and is never kept in a cache", async () => {
  const { url } = startServer(await createAppFolder(CLOCK));
  const response = await fetch(new URL("parts/Clock.qml", url));

  expect(await response.text()).toBe(CLOCK["parts/Clock.qml"] as string);
  expect(response.headers.get("cache-control")).toContain("no-store");
});

test("only the files in the folder are sent", async () => {
  const folder = await createAppFolder(CLOCK);
  const secretFolder = await createAppFolder({ "secret.txt": "x" });
  const server = startServer(folder);

  expect(await readStatus(server, "/main.qml")).toBe(200);

  for (const path of [
    "/missing.qml",
    "/parts",
    `/../${basename(secretFolder)}/secret.txt`,
    `/%2e%2e/${basename(secretFolder)}/secret.txt`,
    `/%2e%2e%2f${basename(secretFolder)}%2fsecret.txt`,
    `/..%5c${basename(secretFolder)}%5csecret.txt`,
    encodeURI(join(secretFolder, "secret.txt")),
    `/${encodeURI(join(secretFolder, "secret.txt"))}`,
  ]) {
    expect([path, await readStatus(server, path)]).not.toEqual([path, 200]);
  }
});
