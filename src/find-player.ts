import { createSocket } from "node:dgram";

const DEVEL_SERVICE = "_fbx-devel._tcp.local";

const MDNS = { address: "224.0.0.251", port: 5353 };

const createQuestion = (service: string) =>
  Buffer.concat([
    Buffer.from([0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0]),
    ...service.split(".").flatMap((label) => [Buffer.from([label.length]), Buffer.from(label)]),
    Buffer.from([0, 0, 12, 0, 1]),
  ]);

const isDevelAnswer = (message: Buffer) =>
  ((message[2] ?? 0) & 0x80) !== 0 && message.includes("_fbx-devel");

export const askForPlayer = (
  { address, port }: { readonly address: string; readonly port: number },
  limitMs: number,
) => {
  const socket = createSocket("udp4");
  const question = createQuestion(DEVEL_SERVICE);

  return new Promise<string>((resolve, reject) => {
    const ask = () => socket.send(question, port, address);

    // UDP can lose the question or the answer, and nothing tells the sender.
    const repeat = setInterval(ask, 500);

    const finish = () => {
      clearInterval(repeat);
      clearTimeout(limit);
      socket.close();
    };

    const limit = setTimeout(() => {
      finish();
      reject(
        new Error(
          "No Freebox Player in developer mode answered. Turn on developer mode in the system settings of the Player, or give the address of the Player",
        ),
      );
    }, limitMs);

    // The Player answers from its own address, so the sender is the Player.
    socket.on("message", (message, sender) => {
      if (!isDevelAnswer(message)) return;
      finish();
      resolve(sender.address);
    });

    socket.on("error", (error) => {
      finish();
      reject(new Error(`Could not search for a Player: ${error.message}`, { cause: error }));
    });

    socket.bind(ask);
  });
};

/** The address of the first Player in developer mode that answers on the local network in 5 seconds. */
export const findPlayer = () => askForPlayer(MDNS, 5000);
