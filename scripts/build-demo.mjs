import { build } from "esbuild";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
await mkdir("dist", { recursive: true });
const result = await build({
  entryPoints: ["demo/main.jsx"],
  bundle: true,
  minify: true,
  jsx: "automatic",
  format: "esm",
  outdir: "dist",
  metafile: true,
  entryNames: "[name]-[hash]",
  define: { "process.env.NODE_ENV": '"production"' },
});
const paths = Object.keys(result.metafile.outputs);
const inputs = Object.keys(result.metafile.inputs);
if (
  inputs.some(
    (p) => p.includes("shared/server/") || p.includes("node_modules/mongodb/"),
  )
)
  throw new Error("Server code must stay outside the demo.");
let html = await readFile("demo/index.html", "utf8");
for (const ext of ["js", "css"]) {
  const file = paths.find((p) => p.endsWith("." + ext)).slice(5);
  html = html.replace("./main." + ext, "./" + file);
}
await writeFile("dist/index.html", html);
await copyFile(
  "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "dist/inter.woff2",
);
await copyFile(
  "node_modules/@fontsource-variable/inter/LICENSE",
  "dist/FONT-LICENSE.txt",
);
await copyFile("demo/icon.svg", "dist/icon.svg");
await writeFile("dist/.nojekyll", "");
