const BLOCK = 512;

const RECORD = 20 * BLOCK;

const MAX_NAME = 100;

const createHeader = (name: string, size: number) => {
  if (name.length > MAX_NAME) {
    throw new Error(`${name} has a path of more than ${MAX_NAME} characters`);
  }

  const header = Buffer.alloc(BLOCK);

  header.write(name, 0);
  header.write("000644 \0", 100);
  header.write("000000 \0", 108);
  header.write("000000 \0", 116);
  header.write(`${size.toString(8).padStart(11, "0")} `, 124);
  header.write("00000000000\0", 136);
  header.fill(" ", 148, 156);
  header.write("0", 156);
  header.write("ustar\0" + "00", 257);
  header.write("000000 \0", 329);
  header.write("000000 \0", 337);

  const sum = header.reduce((total, byte) => total + byte, 0);

  header.write(`${sum.toString(8).padStart(6, "0")}\0 `, 148);

  return header;
};

const createPadding = (length: number, unit: number) => Buffer.alloc((unit - (length % unit)) % unit);

/** A tar with no date, owner or folder entry, so that equal files give equal bytes. */
export const createTar = (files: ReadonlyMap<string, Uint8Array>) => {
  const entries = Buffer.concat(
    [...files].flatMap(([name, content]) => [
      createHeader(name, content.length),
      content,
      createPadding(content.length, BLOCK),
    ]),
  );

  const end = Buffer.alloc(2 * BLOCK);

  return Buffer.concat([entries, end, createPadding(entries.length + end.length, RECORD)]);
};
