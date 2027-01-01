import { expect, test } from "bun:test";
import { join } from "node:path";

const run = (...args: string[]) => {
  const { stdout, stderr } = Bun.spawnSync(["bun", join(import.meta.dir, "../src/cli.ts"), ...args]);

  return `${stdout}${stderr}`;
};

test("each command knows the options of its help", () => {
  const forms = [...run("--help").matchAll(/^ +freebox-tools (\w+) (.*)$/gm)];

  expect(forms.map(([, command]) => command)).toEqual(["pack", "run"]);
  for (const [, command = "", rest = ""] of forms) {
    const options = rest.match(/--[\w-]+/g) ?? [];

    expect(options).not.toEqual([]);
    for (const option of options) expect(run(command, option, "a").trim()).toMatch(/^Give one app folder$|^--port must be/);
    expect(run(command, "--typo", "a")).toContain("Unknown option '--typo'");
  }
});
