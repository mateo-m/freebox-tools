import { createSocket } from "node:dgram";
import { connect } from "node:net";

import { readApp } from "./manifest.js";
import { serveApp, type AppSource } from "./serve.js";

export type AppRun = {
  /** Resolves when the two logs are closed and the server of the app is stopped. */
  readonly closed: Promise<void>;
  /** Closes the logs. `closed` then resolves. */
  readonly stop: () => void;
};

type LogPorts = { readonly stdout: number; readonly stderr: number };

const readHostname = (player: string) => new URL(`http://${player}`).hostname;

/** The address of this computer that the Player can reach. It sends nothing to the Player. */
export const getLocalAddress = (player: string) => {
  const socket = createSocket("udp4");

  return new Promise<string>((resolve, reject) => {
    socket.on("error", reject);
    socket.connect(80, readHostname(player), () => {
      const { address } = socket.address();

      socket.close();
      resolve(address);
    });
  });
};

const parseReply = (reply: unknown): LogPorts => {
  if (typeof reply === "object" && reply !== null) {
    if ("result" in reply && typeof reply.result === "object" && reply.result !== null) {
      const { stdout_port: stdout, stderr_port: stderr } = reply.result as Record<string, unknown>;

      if (typeof stdout === "number" && typeof stderr === "number") return { stdout, stderr };
    }

    if ("error" in reply) {
      const { error } = reply;

      throw new Error(
        typeof error === "object" && error !== null && "message" in error
          ? String(error.message)
          : JSON.stringify(error),
      );
    }
  }

  throw new Error(`Unknown answer: ${JSON.stringify(reply)}`);
};

const openApp = async (player: string, manifestUrl: string) => {
  const response = await fetch(`http://${player}/pub/devel`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: "1",
      method: "debug_qml_app",
      params: { manifest_url: manifestUrl, entry_point: "main", wait: false },
    }),
  });

  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  return parseReply(await response.json());
};

const openLog = (hostname: string, port: number, output: NodeJS.WriteStream) => {
  const log = connect(port, hostname);

  log.on("error", (error) => console.error(`The log of the Player stopped: ${error.message}`));
  log.pipe(output);

  return { log, closed: new Promise<void>((resolve) => log.once("close", () => resolve())) };
};

/**
 * Opens an app on a Player in developer mode, and writes its logs to the output of this process.
 * The Player reads the app from this computer until the run is closed.
 */
export const runApp = async (
  app: AppSource,
  { player, port = 8234 }: { readonly player: string; readonly port?: number | undefined },
): Promise<AppRun> => {
  if (typeof app === "string") await readApp(app);

  const server = serveApp(app, { hostname: await getLocalAddress(player), port });

  const ports = await openApp(player, new URL("manifest.json", server.url).href).catch(
    async (error: unknown) => {
      await server.stop();
      throw new Error(
        `The Player at ${player} did not open the app: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    },
  );

  const logs = [
    openLog(readHostname(player), ports.stdout, process.stdout),
    openLog(readHostname(player), ports.stderr, process.stderr),
  ];

  return {
    closed: Promise.all(logs.map(({ closed }) => closed)).then(() => server.stop()),
    stop: () => {
      for (const { log } of logs) log.destroy();
    },
  };
};
