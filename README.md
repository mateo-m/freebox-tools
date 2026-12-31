# freebox-tools

Package a FreeboxOS app as a `.fbxqml` file, and run it on a Freebox Player in developer mode. It is a command and a typed TypeScript library with no runtime dependency.

[What a Freebox Player can do](https://github.com/mateo-m/freebox-tools/wiki/The-Player) lists the facts to know before you write an app.

## Requirements

- [Bun](https://bun.sh) 1.4 or later. The tools do not run on Node.js.
- For `run`, a Freebox Player in developer mode on the same local network as your computer. You turn on developer mode in the system settings of the Player.

## Install

Download `freebox-tools-0.1.0.tgz` from the release, put it in a `vendor` folder of your project, and add it to `package.json`:

```json
{
	"devDependencies": {
		"freebox-tools": "file:vendor/freebox-tools-0.1.0.tgz"
	}
}
```

Then run `bun install`.

## Example

An app is a folder with a `manifest.json`, an icon and QML files.

`clock/manifest.json`:

```json
{
	"name": "Clock",
	"identifier": "org.example.clock",
	"version": "1.0.0",
	"description": "The time on your TV",
	"icon": "icon.png",
	"entryPoints": { "main": { "file": "main.qml", "default": true } }
}
```

`clock/main.qml`:

```qml
import QtQuick 2.15
import fbx.application 1.0

Application {
	Text {
		anchors.centerIn: parent
		font.pixelSize: 80
		text: Qt.formatTime(new Date(), "hh:mm")
	}
}
```

Add a PNG image as `clock/icon.png`. Then open the app on your Player:

```sh
bunx freebox-tools run clock
```

Make the package:

```sh
bunx freebox-tools pack clock
```

The second command writes `Clock-1.0.0.fbxqml` in the current folder, and prints its number of files, its size and its SHA-256.

## Commands

### `freebox-tools pack <app folder> [--out <file>]`

Checks the app and writes its package. Without `--out`, the file is `<name>-<version>.fbxqml` in the current folder.

### `freebox-tools run <app folder> [--player <address>] [--port <port>]`

Opens the app on a Player and shows what the app writes to stdout and stderr. Press Ctrl+C to stop.

| Option | Meaning | Default |
| --- | --- | --- |
| `--player` | The IP address of the Player | The first Player that answers an mDNS question in 5 seconds |
| `--port` | The port on your computer from which the Player reads the app | 8234 |

The Player reads the app from your computer over HTTP while it runs. If the Player does not open the app, check that the firewall of your computer accepts connections on that port.

Both commands print the reason and exit with code 1 when they fail.

## Package rules

`pack` and `runApp` with a folder refuse an app when its `manifest.json` breaks one of these rules:

- `name` is a text that is not empty.
- `identifier` has at least two parts of letters, digits and `_`, with dots between them. This is the rule of [Free's own packager](https://github.com/fbx/freebox-qtcreator-plugin).
- `version` has numbers with dots between them.
- `icon` is a file in the folder.
- `entryPoints.main.file` is a file in the folder. The same applies to each other entry point.

`pack` also refuses:

- a file or folder name with a character other than the letters a to z, digits, `_`, `-` and `.`
- a path of more than 100 characters
- a `.fbxqml` file in the app folder

Hidden files (names that start with a dot) and symbolic links stay out of the package. No message tells you. Each other file goes in, so keep source files of images and similar files out of the app folder.

## Equal bytes

The same files give the same package on each computer. The package holds no date, no owner and no name of an operating system. A test compares the SHA-256 of a package with a fixed value, on Windows and on Ubuntu.

Two things can change the bytes:

- **Another version of Bun.** Bun contains the zlib library that compresses the package. The test runs on Bun 1.4.5. Use one version of Bun for all the people who build your app.
- **Other line endings.** Git can change them at checkout. Set `* text=auto eol=lf` in `.gitattributes`.

## Library

```ts
import { findPlayer, pack, runApp } from "freebox-tools";

const { bytes, fileName } = await pack("clock");

await Bun.write(`dist/${fileName}`, bytes);

const run = await runApp("clock", { player: await findPlayer() });

process.once("SIGINT", run.stop);
await run.closed;
```

Each function throws an `Error` with a readable message when it fails. None of them ends your process.

### `pack(folder: string): Promise<AppPackage>`

Checks the app and makes its package in memory. It writes no file.

| Result | Type | Meaning |
| --- | --- | --- |
| `bytes` | `Uint8Array` | The package |
| `fileName` | `string` | `<name>-<version>.fbxqml`. Characters that a file name cannot have become `-` |
| `sha256` | `string` | The SHA-256 of `bytes`, in hexadecimal |
| `files` | `readonly string[]` | The paths in the package, sorted, with `/` between folders |
| `manifest` | `Manifest` | `name`, `identifier`, `version`, `icon`, and the `file` of each entry point |

### `findPlayer(): Promise<string>`

Returns the IP address of the first Player in developer mode that answers on the local network. It throws after 5 seconds with no answer.

### `getLocalAddress(player: string): Promise<string>`

Returns the IP address of your computer on the network of the Player. Use it when the app must reach a server on your computer, because `localhost` is the Player for the app. It sends nothing to the Player.

### `runApp(app: AppSource, options): Promise<AppRun>`

Serves the app on your computer, asks the Player to open its `main` entry point, and writes the logs of the app to `process.stdout` and `process.stderr`.

| Option | Type | Meaning |
| --- | --- | --- |
| `player` | `string` | The address of the Player |
| `port` | `number`, optional | The port of the app server. The default is 8234, and 0 is any free port |

`AppRun` has two members:

- `closed` is a promise that resolves when both logs are closed and the app server is stopped.
- `stop()` closes the logs.

`AppSource` is the path of an app folder, or a function `(request: Request) => Response | Promise<Response>` that answers each request of the Player. With a function, `runApp` checks no manifest.

### `serveApp(app: AppSource, { hostname, port }): AppServer`

Serves an app over HTTP without a Player, for example for tests in Qt on your computer. `hostname` is the address on which the server listens, and `port` is its port, where 0 is any free port. `AppServer` has the `url` of the server and a function `stop(): Promise<void>`. With a folder, each answer with a file tells the client to keep no copy.

### `findQtTool(name: "qml" | "qmltestrunner"): string`

Returns the path of a tool of Qt 5.15 on your computer. It looks in the folder of the `QT5_BIN` environment variable, then in the folders of Homebrew (`qt@5`) and of Debian and Ubuntu (`/usr/lib/qt5/bin`). It does not check the version of the tool.

## Limits

- This version was never used with a real Player. An earlier version of the same code found a Freebox Player Révolution, opened an app on it and showed its logs in December 2026. The tests use a stand-in for the Player on the local computer.
- `run` opens the `main` entry point only.
- `findPlayer` sends its question on one network interface, which the operating system picks. With a VPN or several networks, use `--player`.
- Nobody checked whether an app stays open on the TV after `run` stops.
- No package from this version was installed on a Player. Packages in the same format from earlier tools were installed on a Révolution, with and without subfolders.

## Development

```sh
bun install
bun test
bun run typecheck
bun run build
```

To release a version, set it in `package.json`, commit, and push the tag `v<version>`.

## Documentation

The [wiki](https://github.com/mateo-m/freebox-tools/wiki) has the rest of the documentation, and [wiki-check](https://github.com/mateo-m/wiki-check) keeps it equal to the code. Clone the wiki into `.wiki`, change the code and the pages together, then run:

```sh
bun run wiki eval
```

## License

[MIT](LICENSE)
