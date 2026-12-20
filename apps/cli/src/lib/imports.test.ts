import { describe, expect, it } from "vitest";
import { importsAmong, jsImports, phpUses } from "./imports";

describe("which changed files use which, and what each takes", () => {
  it("reads a JS/TS file's relative specifiers in every form, with the names each imports as its module defines them", () => {
    const code = `import Page, { a, b as c, type D } from "./a";\nimport type { B } from '../b/index.js';\nexport { e as f } from "./c";\nimport "./side";\nconst d = await import("./d");\nconst e = require("./e");\nimport * as all from "./g";\nexport * from "./h";\nimport { pkg } from "effect";\nimport { more } from "./a";`;
    expect(jsImports(code)).toEqual([
      { specifier: "./a", names: ["Page", "a", "b", "D", "more"] },
      { specifier: "../b/index.js", names: ["B"] },
      { specifier: "./c", names: ["e"] },
      { specifier: "./g", names: [] },
      { specifier: "./h", names: [] },
      { specifier: "./side", names: [] },
      { specifier: "./d", names: [] },
      { specifier: "./e", names: [] },
    ]);
  });

  it("links TS files to the changed files they name, .js specifiers and folders included", () => {
    const files = ["src/page.ts", "src/page.test.ts", "src/rows/index.ts", "src/util.ts", "README.md"];
    const text: Record<string, string> = {
      "src/page.ts": `import { rows } from "./rows";\nimport { x } from "./not-changed";`,
      "src/page.test.ts": `import { page } from "./page.js";`,
      "src/rows/index.ts": `export const rows = 1;`,
      "src/util.ts": `import { page } from "./page";\nimport type { Page } from "./page";`,
    };
    expect(importsAmong(files, (file) => text[file] ?? null).links).toEqual([
      { from: "src/page.ts", to: "src/rows/index.ts", names: ["rows"] },
      { from: "src/page.test.ts", to: "src/page.ts", names: ["page"] },
      { from: "src/util.ts", to: "src/page.ts", names: ["page", "Page"] },
    ]);
  });

  it("links PHP files by the classes they use, as a PSR-4 autoloader would find them", () => {
    expect(phpUses("<?php\nnamespace App\\Http;\nuse App\\Models\\User;\nuse function App\\helpers\\cells;\nuse Acme\\Greeter as G;\n")).toEqual(["App/Models/User", "App/helpers/cells", "Acme/Greeter"]);
    const files = ["app/Http/Controller.php", "app/Models/User.php"];
    expect(importsAmong(files, (file) => (file === "app/Http/Controller.php" ? "<?php\nuse App\\Models\\User;\n" : "<?php\n")).links).toEqual([{ from: "app/Http/Controller.php", to: "app/Models/User.php", names: ["User"] }]);
  });
});
