import { existsSync } from "node:fs";
import { join } from "node:path";

const QT_FOLDERS = ["/opt/homebrew/opt/qt@5/bin", "/usr/local/opt/qt@5/bin", "/usr/lib/qt5/bin"];

/** The path of a tool of Qt 5.15. The folder in `QT5_BIN` comes before the usual folders. */
export const findQtTool = (name: "qml" | "qmltestrunner") => {
  const file = process.platform === "win32" ? `${name}.exe` : name;
  const { QT5_BIN } = process.env;

  const path = [...(QT5_BIN ? [QT5_BIN] : []), ...QT_FOLDERS]
    .map((folder) => join(folder, file))
    .find((candidate) => existsSync(candidate));

  if (path === undefined) {
    throw new Error(
      `The ${name} tool of Qt 5.15 is not installed. On a Mac, run: brew install qt@5. On other systems, set QT5_BIN to the folder of ${file}`,
    );
  }

  return path;
};
