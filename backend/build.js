// Bundles the gateway and each service into dist/<name>.mjs for start-all.js, which loads them all
// into one process. Small free instances take minutes to start seven separate Node processes.
import { build } from "esbuild"

const entries = {
    gateway: "gateway/index.js",
    ...Object.fromEntries(["auth", "project", "file", "ai", "payment"].map((name) => [name, `services/${name}/index.js`])),
}

await Promise.all(Object.entries(entries).map(([name, entry]) => build({
    entryPoints: [entry],
    outfile: `dist/${name}.mjs`,
    bundle: true,
    minify: true,
    keepNames: true,
    platform: "node",
    format: "esm",
    target: "node22",
    logLevel: "warning",
    define: {
        "process.env.NODE_ENV": '"production"',
        // Gives every service its own settings, as if it ran in its own process.
        "process.env": `globalThis.serviceEnv.${name}`,
    },
    // Bundled CommonJS packages still call require() for Node's built-in modules.
    banner: {
        js: `import { createRequire as __cr } from "module"; import { fileURLToPath as __fu } from "url"; import { dirname as __dn } from "path"; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);`,
    },
})))
