import { createServer, type AddressInfo, type Socket } from "node:net";

type Log = { readonly port: number; readonly connected: Promise<Socket>; readonly stop: () => void };

const createLog = async (text: string): Promise<Log> => {
  const { promise: connected, resolve } = Promise.withResolvers<Socket>();

  const server = createServer((socket) => {
    socket.on("error", () => undefined);
    socket.write(text);
    resolve(socket);
  });

  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));

  return { port: (server.address() as AddressInfo).port, connected, stop: () => server.close() };
};

/** A Player on this computer: it reads the app from the given address, and opens the two logs. */
export const createFakePlayer = async (files: readonly string[]) => {
  const stdout = await createLog("a line from the app\n");
  const stderr = await createLog("a warning from the app\n");
  const read: Record<string, string> = {};
  const requests: { path: string; body: { params: { manifest_url: string } } }[] = [];

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request) => {
      const body = (await request.json()) as (typeof requests)[number]["body"];

      requests.push({ path: new URL(request.url).pathname, body });

      for (const file of files) {
        read[file] = await (await fetch(new URL(file, body.params.manifest_url))).text();
      }

      return Response.json({
        jsonrpc: "2.0",
        id: "1",
        result: { stdout_port: stdout.port, stderr_port: stderr.port },
      });
    },
  });

  return {
    address: `127.0.0.1:${server.port}`,
    requests,
    read,
    logs: [stdout.connected, stderr.connected] as const,
    stop: async () => {
      stdout.stop();
      stderr.stop();
      await server.stop(true);
    },
  };
};
