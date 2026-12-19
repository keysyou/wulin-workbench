import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire, isBuiltin } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("../", import.meta.url));
const require = createRequire(import.meta.url);
const portable = process.argv.includes("--portable");
const output = portable
  ? join(root, "dist", "portable", "index.html")
  : join(root, "dist", "jianghu-offline.html");
const scenes = ["hero", "village", "river", "town"];
const define = {
  "process.env.NODE_ENV": '"production"',
  "process.env.NEXT_PUBLIC_DEMO_ONLY": portable ? '"0"' : '"1"',
};

const { outputFiles, metafile } = await build({
  absWorkingDir: root,
  stdin: {
    contents: `
      import "@fontsource/ma-shan-zheng/chinese-simplified-400.css";
      import "@fontsource/noto-serif-sc/600.css";
      import "./src/app/globals.css";
      import { createRoot } from "react-dom/client";
      import Page from "./src/app/page.tsx";

      createRoot(document.getElementById("root")).render(<Page />);
    `,
    loader: "tsx",
    resolveDir: root,
  },
  define,
  outfile: "offline.js",
  write: false,
  bundle: true,
  minify: true,
  platform: "browser",
  format: "iife",
  jsx: "automatic",
  target: "es2020",
  charset: "utf8",
  legalComments: "inline",
  metafile: true,
  loader: { ".woff2": "dataurl", ".webp": "dataurl" },
  plugins: [
    {
      name: "offline-assets",
      setup(bundler) {
        bundler.onResolve(
          { filter: /^\/(hero|village|river|town)\.webp$/ },
          ({ path }) => ({
            path: join(root, "public", path.slice(1)),
          }),
        );
        // Retain the original WOFF2 font faces and unicode ranges. Avoid embedding
        // a second copy of every glyph from the legacy WOFF fallback.
        bundler.onLoad(
          { filter: /[\\/]@fontsource[\\/].+\.css$/ },
          async ({ path }) => {
            const css = await readFile(path, "utf8");
            return {
              contents: css.replace(
                /,\s*url\([^)]+\.woff['"]?\)\s*format\(['"]woff['"]\)/g,
                "",
              ),
              loader: "css",
              resolveDir: dirname(path),
            };
          },
        );
      },
    },
  ],
});

// Reject incomplete or external assets instead of producing a broken download.
for (const name of scenes) {
  if (!metafile.inputs[`public/${name}.webp`]) {
    throw Error(`离线版缺少场景图 ${name}.webp，请检查 globals.css`);
  }
}
for (const file of Object.values(metafile.outputs)) {
  for (const resource of file.imports) {
    if (!resource.path.startsWith("data:") && !resource.path.startsWith("#")) {
      throw Error(`离线版仍依赖外部资源 ${resource.path.slice(0, 120)}`);
    }
  }
}

const css = outputFiles
  .find((f) => f.path.endsWith(".css"))
  .text.replace(/<\/style/gi, "<\\/style");
const js = outputFiles
  .find((f) => f.path.endsWith(".js"))
  .text.replace(/\r\n?/g, "\n")
  .replace(/<\/script/gi, "<\\/script");
const hash = createHash("sha256").update(js).digest("base64");
const policy = [
  "default-src 'none'",
  portable ? "connect-src 'self'" : "connect-src 'none'",
  "form-action 'none'",
  "base-uri 'none'",
  "img-src data:",
  "font-src data:",
  "style-src 'unsafe-inline'",
  `script-src 'sha256-${hash}'`,
].join("; ");

async function licenseFor(name, file = "LICENSE") {
  const dir = dirname(require.resolve(`${name}/package.json`));
  const license = await readFile(join(dir, file), "utf8");
  return `${name}${file === "LICENSE" ? "" : "/" + file}\n${license.trim()}`;
}

const licenses = await Promise.all(
  [
    "react",
    "react-dom",
    "scheduler",
    "lucide-react",
    "@fontsource/ma-shan-zheng",
    "@fontsource/noto-serif-sc",
  ].map((name) => licenseFor(name)),
);
const notices = licenses
  .join("\n\n")
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;");

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${policy}">
<meta http-equiv="x-dns-prefetch-control" content="off">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<link rel="icon" href="data:,">
<title>死亡武林 · ${portable ? "便携版" : "离线试玩"}</title>
<style>${css}</style>
</head>
<body>
<div id="root"></div>
<noscript>请在浏览器中启用 JavaScript 后打开游戏。</noscript>
<pre hidden id="third-party-licenses">${notices}</pre>
<script>${js}</script>
</body>
</html>
`;

async function writePortableServer(dir) {
  const server = await build({
    absWorkingDir: root,
    entryPoints: ["scripts/serve-local.cjs"],
    target: "node22",
    platform: "node",
    format: "cjs",
    charset: "utf8",
    define,
    bundle: true,
    write: false,
    legalComments: "inline",
    metafile: true,
  });
  for (const file of Object.values(server.metafile.outputs)) {
    for (const entry of file.imports) {
      if (!isBuiltin(entry.path))
        throw Error(`服务端存在未打包依赖 ${entry.path}`);
    }
  }
  const serverNotices = await Promise.all([
    licenseFor("ipaddr.js"),
    licenseFor("undici"),
    licenseFor("undici", "lib/web/fetch/LICENSE"),
  ]);
  const launcher = [
    "@echo off",
    "setlocal",
    'set "NEXT_PUBLIC_DEMO_ONLY=0"',
    'node "%~dp0server.cjs"',
    "if errorlevel 1 (",
    "  if errorlevel 9009 echo Please install Node.js 22 or newer.",
    "  if not defined NO_OPEN pause",
    "  exit /b 1",
    ")",
    "",
  ].join("\r\n");
  await Promise.all([
    writeFile(join(dir, "server.cjs"), server.outputFiles[0].contents),
    writeFile(join(dir, "start.cmd"), launcher, "ascii"),
    writeFile(
      join(dir, "LICENSES.txt"),
      [...licenses, ...serverNotices].join("\n\n") + "\n",
      "utf8",
    ),
  ]);
}

await mkdir(dirname(output), { recursive: true });
if (portable) await writePortableServer(dirname(output));
await writeFile(output, html, "utf8");
console.log(
  `已生成 ${output}（${(Buffer.byteLength(html) / 1048576).toFixed(2)} MiB）`,
);
