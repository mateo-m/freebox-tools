# What a Freebox Player can do

Facts for people who write a QML app for a Freebox Player. Each fact names how it was established:

| Label | Meaning |
| --- | --- |
| Player | Measured on one Freebox Player Révolution (`fbx6hd`) in December 2026 |
| Qt | Made to happen in Qt 5.15 on a computer. The versions were 5.15.19 on a Mac and 5.15.8 on 32-bit Linux |
| Recorded | Found while an app for the Player was built. The record does not name the device |
| Client | Measured on a Révolution on 2026-10-19 by the [open Stremio client](https://github.com/Ehplodor/stremio-freebox-revolution) |
| Free | Read in the documentation or the source code of Free |

Nothing here was measured on a Freebox Player Delta or One.

## Developer mode

| Fact | Established by |
| --- | --- |
| You turn on developer mode in the system settings of the Player. | [Free](https://dev.freebox.fr/sdk/player.html) |
| A Player in developer mode answers mDNS questions for `_fbx-devel._tcp.local`. | Player |
| `POST http://<player>/pub/devel` with the JSON-RPC method `debug_qml_app` opens an app. The parameters are `manifest_url`, `entry_point` and `wait`. | Player, and [`fbx-qml-run`](https://github.com/fbx/freebox-dev-utils) from Free |
| The answer has a `stdout_port` and a `stderr_port`. Each one is a TCP port on the Player that sends a log of the app. | Player |
| The Player reads the files of the app over HTTP, from the address of the manifest. | Player |
| The app opens for one run. It gets no icon in the menu of the Player. | Client |
| `QtQuick.LocalStorage` fails in developer mode. The `Settings` of `fbx.application` keep their data between two starts. | Client |
| A `WorkerScript` opens only the files of an installed app. In developer mode it does not work. | Recorded |

Over HTTP, Qt does not find a QML component in the same folder without a `qmldir` file (Qt). From a disk, Qt finds it. Put a `qmldir` file in each folder of your app, and test the app from a server.

## Packages

| Fact | Established by |
| --- | --- |
| A package is a gzip-compressed tar with `manifest.json` at its root. | [Free](https://github.com/fbx/freebox-qtcreator-plugin) |
| A package with subfolders and no tar entry for the folders installs and opens. | Player |
| You can install a `.fbxqml` file from a disk of the Freebox Server: open it in the file list of the Player and confirm in FreeStore. Developer mode was on during this test. | Player |
| Free's packager writes a path of more than 100 bytes in a way that other tar tools do not read. | Free, source code |
| FreeFactory, the console of Free for developers, takes the package and publishes it on the FreeStore. | [Free](https://dev.freebox.fr/sdk/player.html) |

[Free's guide to `manifest.json`](https://dev.freebox.fr/sdk/manifest.html) lists its keys and the permissions that an app can ask for.

## QML modules

| Fact | Established by |
| --- | --- |
| The Player has Qt 5.15, QtQuick 2.15 and QtMultimedia 5.15. | Client |
| `QtQuick.Controls` and `fbx.media` are not on the Player. | Client |
| `QtQuick.Shapes` is not on the Player. | Player |
| The Player shows no SVG and no WebP image. | Player for SVG, Client for WebP |
| `Device` of `fbx.system` 1.0 gives the model, `is4k`, and the HDR modes of the TV. A Révolution gives `fbx6hd`, no 4K and no HDR. | Player |
| An app cannot contain native code. That kit is only for the partners of Free. | Free |

## JavaScript engine

| Fact | Established by |
| --- | --- |
| The engine is V4 of Qt 5.15. It reads ES2016, and ES modules in `.mjs` files. | Client |
| It has `Promise`. It has no `async` functions, `fetch`, `URL`, `TextEncoder` or `Intl`. | Client |
| `setTimeout` does not exist outside a QML object. | Client |
| It has no `BigInt`. | Recorded |
| A `WeakMap` whose key leaves memory stops the app. | Qt |
| A change of a data property into a `get` property can write into a different object. | Qt |
| A `const` with the name of the getter that holds it is an error: `get shape() { const shape = 1; }`. | Recorded |
| An arrow function that reads `this` only inside a block gets `undefined`. | Recorded |
| `Array.from(list, undefined)` throws. | Recorded |
| `RegExp.source` escapes a slash that is already escaped. | Recorded |
| `String.replace` with a function copies the full text at each match. | Recorded |
| A new property on an object that is used as a prototype makes the engine read each object layout in the app again. | Recorded |
| A spread of a typed array makes one object for each byte. An answer of 150 KB stopped the app for 10 seconds. | Player |
| A `for...of` loop over a short array costs 65 µs. The same loop with an index costs 0.8 µs. | Recorded |

## Network

| Fact | Established by |
| --- | --- |
| `XMLHttpRequest` reaches HTTPS servers with current certificates. | Client |
| `XMLHttpRequest` drops the `Cookie` header. The `Authorization` header arrives. | Recorded |
| `XMLHttpRequest` follows a redirect to another host, sends your headers to that host, and does not tell the app. | Recorded |
| `abort()` does not close the connection. | Recorded |
| A request that stops while the HTTP/2 connection to a host opens blocks each later request to that host. | Recorded |
| A `GET` that the network refuses at once can give no event. Use a time limit of your own. | Recorded |

## Screen and speed

| Fact | Established by |
| --- | --- |
| The screen of an app is 1280×720. | Client |
| The window can be smaller. One Player gave 1221×691, probably because of its setting for the screen edges. Compute your layout from the window. | Player |
| The frame rate follows the video output. A move of one row at 1080p 60 Hz gave 59 frames per second. | Player |
| `clip` on a list that moves costs 4 to 10 frames per second. | Player |
| Qt draws the items outside the screen too. | Player |
| A see-through layer on the full screen costs about 7 ms for each frame. | Player |
| In a shader, a texture position from a part of a `vec3` costs 33 ms. Its own `vec2` does not. | Player |
| A layer with a `textureSize` or another format stays black. | Player |
| A `Canvas` made while it is hidden shows bad memory. Paint it again when it shows. | Player |
| Small text with the default font style was drawn wrong. The same text with an explicit `Regular` style was correct. | Player |

## Focus and keys

| Fact | Established by |
| --- | --- |
| Stop is `Key_Cancel`, Back is `Key_Back`. The two jump keys are `Key_AudioForward` and `Key_AudioRewind`. | Recorded |
| The search key opens the search of Free and leaves the app. | Recorded |
| Qt 5 keeps the focus on an item that hides. | Recorded |
| The Player stops an app without `Component.onDestruction`. `Qt.application.aboutToQuit` arrives for the Back, Exit and Home keys. | Recorded |

## Stored data

Each change to a `Settings` object of `fbx.application` writes all its values over the full file (Recorded). A second object thus removes the values of the first one. Use one `Settings` object in your app.

## Video

| Fact | Established by |
| --- | --- |
| `MediaPlayer` plays H.264 with 8 bits in MP4, MKV and HLS. It played 1080p at 24 frames per second up to 20 Mbit/s, and 1080p at 60 frames per second. | Player |
| HEVC gives sound and no picture. H.264 with 10 bits and 4K gives no picture and no sound. | Player |
| VP9 and AV1 do not play. | Client |
| `MediaPlayer` sends no error for HEVC or for H.264 with 10 bits. Check the codec before you play. | Player |
| `MediaPlayer` cannot pick an audio track. | Client |
| With two `MediaPlayer` items, the second one gives no metadata. | Recorded |
| `MediaPlayer` ignores `EXT-X-START` in an HLS list. | Recorded |
| After a jump into an HLS part that does not start with a keyframe, the video stops and does not continue. | Recorded |
