import { join, normalize } from "node:path";

/** The folder of an app, or a function that answers each request for a file of the app. */
export type AppSource = string | ((request: Request) => Response | Promise<Response>);

export type AppServer = {
  readonly url: URL;
  readonly stop: () => Promise<void>;
};

const createFolderReader = (folder: string) => async (request: Request) => {
  // The path starts with "/", so `normalize` leaves no ".." that goes out of the folder.
  const path = normalize(decodeURIComponent(new URL(request.url).pathname));
  const file = Bun.file(join(folder, path));

  if (!(await file.exists())) return new Response("Not found", { status: 404 });

  return new Response(file, {
    headers: { "Cache-Control": "no-cache, no-store, must-revalidate" },
  });
};

/** Serves an app over HTTP. Port 0 is any free port. */
export const serveApp = (
  app: AppSource,
  { hostname, port }: { readonly hostname: string; readonly port: number },
): AppServer => {
  const server = Bun.serve({
    hostname,
    port,
    fetch: typeof app === "string" ? createFolderReader(app) : app,
    development: false,
  });

  return { url: server.url, stop: () => server.stop(true) };
};
