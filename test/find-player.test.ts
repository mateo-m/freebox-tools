import { afterEach, expect, test } from "bun:test";
import { createSocket, type Socket } from "node:dgram";

import { askForPlayer } from "../src/find-player.js";

const sockets: Socket[] = [];

afterEach(() => {
  for (const socket of sockets.splice(0)) socket.close();
});

/** Answers mDNS questions on this computer only. `answers` holds the reply to each question in turn. */
const createResponder = async (answers: readonly ((question: Buffer) => Buffer)[]) => {
  const socket = createSocket("udp4");
  const questions: Buffer[] = [];

  sockets.push(socket);
  socket.on("message", (question, sender) => {
    const answer = answers[questions.length];

    questions.push(question);
    if (answer) socket.send(answer(question), sender.port, sender.address);
  });

  await new Promise<void>((resolve) => socket.bind(0, "127.0.0.1", resolve));

  return { address: { address: "127.0.0.1", port: socket.address().port }, questions };
};

const createAnswer = (service: string) => () =>
  Buffer.concat([
    Buffer.from([0, 0, 0x84, 0, 0, 0, 0, 1, 0, 0, 0, 0]),
    ...service.split(".").flatMap((label) => [Buffer.from([label.length]), Buffer.from(label)]),
    Buffer.from([0, 0, 12, 0, 1, 0, 0, 0, 120, 0, 2, 0xc0, 12]),
  ]);

test("the Player is the sender of the answer for its service", async () => {
  const { address, questions } = await createResponder([createAnswer("_fbx-devel._tcp.local")]);

  expect(await askForPlayer(address, 5000)).toBe("127.0.0.1");
  // One question for the PTR records of the service, from RFC 1035.
  expect(questions[0]?.toString("latin1")).toBe(
    "\0\0\0\0\0\x01\0\0\0\0\0\0\x0a_fbx-devel\x04_tcp\x05local\0\0\x0c\0\x01",
  );
});

test("a question and an answer for another service do not stop the search", async () => {
  const { address, questions } = await createResponder([
    (question) => question,
    createAnswer("_http._tcp.local"),
    createAnswer("_fbx-devel._tcp.local"),
  ]);

  expect(await askForPlayer(address, 5000)).toBe("127.0.0.1");
  expect(questions).toHaveLength(3);
});

test("no answer is an error", async () => {
  const { address } = await createResponder([]);

  await expect(askForPlayer(address, 50)).rejects.toThrow("developer mode");
});
