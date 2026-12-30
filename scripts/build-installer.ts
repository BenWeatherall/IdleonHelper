// scripts/build-installer.ts
//
// Usage: bun run installer [version]
//
// Builds artifacts/IdleonHelper-<version>-Setup.exe: one file that another
// player double-clicks. See docs/agents/installer.md.
//
// It builds the last commit in a temporary copy, so uncommitted changes are left
// out and neither this checkout nor a running app is touched. It installs
// nothing and sends nothing anywhere.

import { existsSync } from "node:fs";
import {
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import path from "node:path";
import { $ } from "bun";

const root = path.join(import.meta.dirname, "..");
const artifacts = path.join(root, "artifacts");
const windows = process.env.SystemRoot ?? String.raw`C:\Windows`;
const csc = path.join(windows, "Microsoft.NET/Framework64/v4.0.30319/csc.exe");
// Not the tar on PATH: Git's reads the "C:" of a path as the name of a host.
const tar = path.join(windows, "System32/tar.exe");
const SETUP = "IdleonHelper-Setup";
const FIRST_VERSION = "0.79.8";

const fail = (message: string): never => {
  throw new Error(message);
};

const step = (message: string): void => console.log(`\n== ${message}`);

const run = async (
  cmd: string[],
  options: { cwd?: string; env?: Record<string, string>; log?: string } = {}
): Promise<number> => {
  const child = Bun.spawn(cmd, {
    cwd: options.cwd ?? root,
    env: { ...process.env, ...options.env },
    stdin: "ignore",
    stdout: options.log ? "pipe" : "inherit",
    stderr: options.log ? "pipe" : "inherit",
  });
  if (options.log && child.stdout && child.stderr) {
    const texts = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
    ]);
    await writeFile(options.log, texts.join("\n"));
  }
  return child.exited;
};

const must = async (
  what: string,
  cmd: string[],
  options: { cwd?: string; log?: string } = {}
): Promise<void> => {
  const code = await run(cmd, options);
  if (code !== 0) {
    fail(
      `${what} failed with exit ${code}.${options.log ? ` See ${options.log}` : ""}`
    );
  }
};

/** One above the newest installer in artifacts/. */
const nextVersion = async (): Promise<string> => {
  const names = existsSync(artifacts) ? await readdir(artifacts) : [];
  const newest = names
    .flatMap(
      (name) =>
        /^IdleonHelper-(\d+\.\d+\.\d+)-Setup\.exe$/.exec(name)?.[1] ?? []
    )
    .sort(Bun.semver.order)
    .at(-1);
  return newest
    ? newest.replace(/\d+$/, (patch) => String(Number(patch) + 1))
    : FIRST_VERSION;
};

const filesUnder = async (dir: string): Promise<string[]> =>
  (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name));

/** What must not reach another player: this PC's paths and git's identity. */
const privateWords = async (work: string): Promise<string[]> => {
  const git = async (key: string): Promise<string> =>
    (await $`git config ${key}`.cwd(root).nothrow().quiet().text()).trim();
  const paths = [homedir(), root, work].flatMap((folder) => {
    const back = path.resolve(folder);
    return [
      back,
      back.replaceAll("\\", "/"),
      back.replaceAll("\\", String.raw`\\`),
    ];
  });
  const words = [...paths, await git("user.email"), await git("user.name")];
  return [...new Set(words.filter((word) => word.length > 3))].map((word) =>
    word.toLowerCase()
  );
};

const checkPrivate = async (dir: string, work: string): Promise<void> => {
  const words = await privateWords(work);
  const files = await filesUnder(dir);
  const found: string[] = [];
  for (const file of files) {
    const bytes = await readFile(file);
    const narrow = bytes.toString("latin1").toLowerCase();
    // The same text as Windows programs keep it, two bytes a letter.
    const wide = narrow.replaceAll("\0", "");
    if (words.some((word) => narrow.includes(word) || wide.includes(word))) {
      found.push(path.relative(dir, file));
    }
  }
  if (found.length > 0) {
    fail(
      `These packaged files hold this PC's paths or git's name or email:\n${found.join("\n")}`
    );
  }
  console.log(
    `${files.length} files: none holds this PC's paths or git's name or email`
  );
};

const checkSame = async (a: string, b: string): Promise<void> => {
  if (!(await readFile(a)).equals(await readFile(b))) {
    fail(`${a} and ${b} differ`);
  }
};

const version = process.argv[2] ?? (await nextVersion());
if (!/^\d+\.\d+\.\d+$/.test(version)) {
  fail(`"${version}" is no version. Give three numbers, like 0.80.0`);
}
const installer = path.join(artifacts, `IdleonHelper-${version}-Setup.exe`);
if (existsSync(installer)) {
  fail(`${installer} is there already. Give another version, or move it away`);
}

const commit = (
  await $`git log -1 ${"--format=%h %s"}`.cwd(root).text()
).trim();
const branch = (await $`git branch --show-current`.cwd(root).text()).trim();
console.log(
  `IdleonHelper ${version}, from ${branch || "no branch"}: ${commit}`
);
const uncommitted = (await $`git status --short`.cwd(root).text()).trimEnd();
if (uncommitted) {
  console.log(`NOT in this installer, as not committed:\n${uncommitted}`);
}

const work = await mkdtemp(path.join(tmpdir(), "idleon-installer-"));
const source = path.join(work, "source");
const at = (...parts: string[]): string => path.join(work, ...parts);

const wrap = async (
  setup: string,
  metadata: string,
  payload: string,
  out: string
): Promise<void> =>
  must("The wrapper's compiler", [
    csc,
    "/nologo",
    "/target:winexe",
    "/platform:x64",
    "/optimize",
    `/out:${out}`,
    `/win32icon:${path.join(source, "resources/icon.ico")}`,
    `/win32manifest:${path.join(import.meta.dirname, "installer/app.manifest")}`,
    "/r:System.Windows.Forms.dll",
    `/resource:${setup},f0`,
    `/resource:${metadata},f1`,
    `/resource:${payload},f2`,
    at("Wrap.cs"),
  ]);

/** Runs the wrapper around a Setup.exe that installs nothing. */
const tryWrapper = async (): Promise<void> => {
  await mkdir(at("stand-in"));
  const setup = at("stand-in", `${SETUP}.exe`);
  const small = at("stand-in", "payload");
  const wrapped = at("stand-in", "wrapped.exe");
  const log = at("stand-in", "log.txt");
  await writeFile(small, "payload");
  await must("The stand-in's compiler", [
    csc,
    "/nologo",
    `/out:${setup}`,
    path.join(import.meta.dirname, "installer/StandIn.cs"),
  ]);
  await wrap(setup, small, small, wrapped);
  const code = await run([wrapped], { env: { STAND_IN_LOG: log } });
  const said = await readFile(log, "utf8");
  const dir = /^dir (.+)$/m.exec(said)?.[1]?.trim();
  if (code !== 7 || !dir || !/^payload True$/m.test(said)) {
    fail(`The wrapper did not run its Setup.exe right (exit ${code}): ${said}`);
  }
  if (dir && existsSync(dir)) {
    fail(`The wrapper left ${dir} behind`);
  }
  console.log("the wrapper unpacks, waits, passes the exit code and cleans up");
};

await writeFile(
  at("Wrap.cs"),
  (
    await readFile(path.join(import.meta.dirname, "installer/Wrap.cs"), "utf8")
  ).replaceAll("{{VERSION}}", version)
);

let done = false;
try {
  step("Copy the commit and install its packages");
  await mkdir(source);
  await must("git archive", ["git", "archive", "-o", at("source.tar"), "HEAD"]);
  await must("Unpacking", [tar, "-xf", at("source.tar"), "-C", source]);
  const packageFile = path.join(source, "package.json");
  const packageText = await readFile(packageFile, "utf8");
  await writeFile(
    packageFile,
    packageText.replace(/"version": "[^"]*"/, `"version": "${version}"`)
  );
  const bun = process.execPath;
  await must("bun install", [bun, "install", "--frozen-lockfile"], {
    cwd: source,
    log: at("install.log"),
  });
  // Before both of the next step's jobs, as both use the built backend.
  await must("The backend's build", [bun, "scripts/build-backend.ts"], {
    cwd: source,
    log: at("backend.log"),
  });

  step("Package it");
  // Both are waited for, so that nothing still runs when the copy goes.
  const jobs = await Promise.allSettled([
    must("bun run package", [bun, "run", "package"], {
      cwd: source,
      log: at("package.log"),
    }),
    tryWrapper(),
  ]);
  for (const job of jobs) {
    if (job.status === "rejected") {
      throw job.reason;
    }
  }

  // Alone: some tests have a time limit, and packaging beside them breaks it.
  step("Run every test (a few minutes)");
  await must("bun run test", [bun, "run", "test"], {
    cwd: source,
    log: at("test.log"),
  });
  const testLog = await readFile(at("test.log"), "utf8");
  console.log(/^ *\d+ pass$[\s\S]*^Ran .*$/m.exec(testLog)?.[0] ?? "tests ok");

  step("Check what was packaged");
  const built = path.join(source, "build/stable-win-x64");
  const setup = path.join(built, `${SETUP}.exe`);
  const metadata = path.join(built, `${SETUP}.metadata.json`);
  const payload = path.join(built, `${SETUP}.tar.zst`);
  await writeFile(
    at("payload.tar"),
    Bun.zstdDecompressSync(await readFile(payload))
  );
  await mkdir(at("payload"));
  await must("Unpacking", [tar, "-xf", at("payload.tar"), "-C", at("payload")]);
  const resources = at("payload", "IdleonHelper/Resources");
  const packaged: unknown = JSON.parse(
    await readFile(path.join(resources, "version.json"), "utf8")
  );
  const label = JSON.stringify(packaged);
  if (
    !label.includes(`"version":"${version}"`) ||
    !label.includes('"channel":"stable"')
  ) {
    fail(`The packaged app calls itself ${label}`);
  }
  for (const folder of ["backend", "assets"]) {
    const from = path.join(source, "resources", folder);
    const files = await filesUnder(from);
    for (const file of files) {
      await checkSame(
        file,
        path.join(resources, "app", folder, path.relative(from, file))
      );
    }
    console.log(`${folder}: all ${files.length} files are in it, unchanged`);
  }
  await must(
    "The packaged backend's vision check",
    [
      path.join(resources, "app/backend/IdleonHelperBackend.exe"),
      "--check-vision",
    ],
    { log: at("vision.log") }
  );
  console.log("the packaged backend starts and its vision check passes");
  await checkPrivate(at("payload"), work);

  step("Make one file of it");
  const whole = at("installer.exe");
  await wrap(setup, metadata, payload, whole);
  // "/extract" only unpacks, so this is the real file tried without installing.
  await must("The installer's /extract", [whole, "/extract", at("extracted")]);
  await checkSame(setup, at("extracted", `${SETUP}.exe`));
  await checkSame(
    metadata,
    at("extracted/.installer", `${SETUP}.metadata.json`)
  );
  await checkSame(payload, at("extracted/.installer", `${SETUP}.tar.zst`));
  console.log("it unpacks to exactly what was packaged");
  await mkdir(artifacts, { recursive: true });
  await copyFile(whole, installer);

  const bytes = await readFile(installer);
  const sha256 = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  step("Done");
  console.log(`${installer}\n${(bytes.length / 1e6).toFixed(0)} MB`);
  console.log(`SHA-256 ${sha256}`);
  done = true;
} finally {
  if (done) {
    await rm(work, { recursive: true, force: true, maxRetries: 5 });
  } else {
    console.error(`\nNo installer was made. The copy is kept: ${work}`);
  }
}
