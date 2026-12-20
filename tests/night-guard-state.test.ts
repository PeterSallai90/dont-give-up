import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  findPython,
  isoLocal,
  makeProject,
  runHook,
  runMany,
  type HookRun,
  type Project,
} from "./helpers/night-guard";

// Night guard hook (#128): repeats, the state file and the never-breaks rule (AC 7, 8). Runs that
// share a state file are in sequence; independent sequences run side by side.

const MON = "2027-03-08";
const TUE = "2027-03-09";
const WED = "2027-03-10";

const projects: Project[] = [];
const fresh = (options?: Parameters<typeof makeProject>[0]): Project => {
  const p = makeProject(options);
  projects.push(p);
  return p;
};

interface Step {
  label: string;
  run: HookRun;
  state: string | undefined;
}

async function sequence(
  project: Project,
  steps: [arg: string, now: string, label: string][],
): Promise<Step[]> {
  const done: Step[] = [];
  for (const [arg, now, label] of steps) {
    const run = await runHook(project, arg, { now });
    done.push({ label, run, state: project.readState() });
  }
  return done;
}

const parse = (text: string | undefined): unknown => JSON.parse(text ?? "null");

let post: Step[];
let prompts: Step[];
let session: Step[];
let corrupt: Step[];
let corruptProject: Project;
let unknownArg: HookRun;
let noArg: HookRun;
let unreadable: HookRun;
let argProject: Project;
let parallel: HookRun[];
let parallelProject: Project;
const results = new Map<string, HookRun>();
const status = (name: string): HookRun => {
  const run = results.get(name);
  if (!run) throw new Error(`no result "${name}"`);
  return run;
};

const IGNORED: [string, string][] = [
  ["Z", "2027-03-08T23:20Z"],
  ["offset", "2027-03-08T23:20+01:00"],
  ["bare date", "2027-03-08"],
  ["text", "tomorrow evening"],
  ["impossible date", "2027-02-30T22:00"],
];

beforeAll(async () => {
  await findPython();
  const day = (offset: number): string => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return isoLocal(d);
  };
  // The real clock must give no reminder whatever it is: around today, every day is a holiday.
  const holidays = [-2, -1, 0, 1, 2, 3].map(day);
  const ignoredProject = fresh({ settings: JSON.stringify({ extraHolidays: holidays }) });
  corruptProject = fresh({ state: "{this is not json" });
  const unreadableProject = fresh({ stateAsFile: true });
  argProject = fresh();
  parallelProject = fresh();

  await runMany([
    async () => {
      post = await sequence(fresh(), [
        ["PostToolUse", `${MON}T21:59`, "silent before 22:00"],
        ["PostToolUse", `${MON}T22:00`, "plan speaks"],
        ["PostToolUse", `${MON}T22:10`, "plan again is quiet"],
        ["PostToolUse", `${TUE}T22:00`, "new evening, same stage, speaks"],
        ["PostToolUse", `${TUE}T22:05`, "quiet again"],
        ["PostToolUse", `${TUE}T23:15`, "wrap-up speaks"],
        ["PostToolUse", `${TUE}T23:40`, "stop speaks"],
        ["PostToolUse", `${TUE}T23:41`, "stop again is quiet"],
        ["PostToolUse", `${WED}T00:10`, "late speaks"],
        ["PostToolUse", `${WED}T00:20`, "late again is quiet"],
      ]);
    },
    async () => {
      prompts = await sequence(fresh(), [
        ["UserPromptSubmit", `${MON}T22:00`, "first prompt speaks"],
        ["UserPromptSubmit", `${MON}T22:01`, "second prompt speaks too"],
        ["PostToolUse", `${MON}T22:02`, "tool call right after is quiet"],
      ]);
    },
    async () => {
      session = await sequence(fresh(), [
        ["SessionStart", `${MON}T22:00`, "session start speaks"],
        ["PostToolUse", `${MON}T22:01`, "tool call right after is quiet"],
      ]);
    },
    async () => {
      corrupt = await sequence(corruptProject, [["PostToolUse", `${MON}T22:00`, "corrupt"]]);
    },
    async () => {
      unknownArg = await runHook(argProject, "Bogus", { now: `${MON}T22:00` });
      noArg = await runHook(argProject, undefined, { now: `${MON}T22:00` });
    },
    async () => {
      unreadable = await runHook(unreadableProject, "PostToolUse", { now: `${MON}T22:00` });
    },
    async () => {
      parallel = await Promise.all(
        Array.from({ length: 4 }, () =>
          runHook(parallelProject, "PostToolUse", { now: `${MON}T22:00` }),
        ),
      );
    },
    async () => {
      const run = await runHook(fresh(), "status", { now: `${MON}T23:20`, env: { TZ: "UTC" } });
      results.set("utc", run);
    },
    async () => {
      const env = { TZ: "America/Los_Angeles" };
      results.set("la", await runHook(fresh(), "status", { now: `${MON}T23:20`, env }));
    },
    async () => {
      results.set("seconds", await runHook(fresh(), "status", { now: `${MON}T23:20:30` }));
    },
    ...IGNORED.map(([name, now]) => async () => {
      results.set(name, await runHook(ignoredProject, "status", { now }));
    }),
  ]);
}, 60_000);

afterAll(() => {
  for (const p of projects) p.cleanup();
});

const at = (steps: Step[], i: number): Step => {
  const s = steps[i];
  if (!s) throw new Error(`no step ${i}`);
  return s;
};
const spoke = (s: Step): boolean => s.run.stdout.trim() !== "";
const find = (steps: Step[], label: string): Step => {
  const s = steps.find((x) => x.label === label);
  if (!s) throw new Error(`no step "${label}"`);
  return s;
};

describe("night guard: repeats and the state file (AC 7)", () => {
  it("PostToolUse speaks only when the stage changes or on a new evening", () => {
    expect(post.map((s) => [s.label, spoke(s)])).toEqual([
      ["silent before 22:00", false],
      ["plan speaks", true],
      ["plan again is quiet", false],
      ["new evening, same stage, speaks", true],
      ["quiet again", false],
      ["wrap-up speaks", true],
      ["stop speaks", true],
      ["stop again is quiet", false],
      ["late speaks", true],
      ["late again is quiet", false],
    ]);
    for (const s of post) expect(s.run.code, s.label).toBe(0);
  });

  it("the state file records the day and the stage, and nothing is written when silent", () => {
    expect(find(post, "silent before 22:00").state).toBeUndefined();
    expect(parse(find(post, "plan speaks").state)).toEqual({ key: `${MON}|plan` });
    expect(parse(find(post, "new evening, same stage, speaks").state)).toEqual({
      key: `${TUE}|plan`,
    });
    expect(parse(find(post, "wrap-up speaks").state)).toEqual({ key: `${TUE}|wrapUp` });
    expect(parse(find(post, "stop speaks").state)).toEqual({ key: `${TUE}|stop` });
    expect(parse(find(post, "late speaks").state)).toEqual({ key: `${WED}|late` });
  });

  it("UserPromptSubmit always speaks and records the stage, so PostToolUse stays quiet", () => {
    expect(prompts.map(spoke)).toEqual([true, true, false]);
    const json = JSON.parse(at(prompts, 1).run.stdout) as {
      hookSpecificOutput: { hookEventName: string };
    };
    expect(json.hookSpecificOutput.hookEventName).toBe("UserPromptSubmit");
    expect(parse(at(prompts, 0).state)).toEqual({ key: `${MON}|plan` });
  });

  it("SessionStart speaks and records the stage, so PostToolUse stays quiet", () => {
    expect(session.map(spoke)).toEqual([true, false]);
    expect(parse(at(session, 0).state)).toEqual({ key: `${MON}|plan` });
  });

  it("a corrupt state file is treated as empty and replaced by valid JSON", () => {
    const step = at(corrupt, 0);
    expect(step.run.code).toBe(0);
    expect(spoke(step)).toBe(true);
    expect(parse(step.state)).toEqual({ key: `${MON}|plan` });
  });

  it("the state is written through a temporary file that is renamed, none is left behind", () => {
    expect(corruptProject.stateEntries()).toEqual(["night-guard.json"]);
  });

  it("parallel PostToolUse runs exit 0, at least one speaks, the state stays valid", () => {
    for (const run of parallel) expect(run.code).toBe(0);
    expect(parallel.some((r) => r.stdout.trim() !== "")).toBe(true);
    expect(parse(parallelProject.readState())).toEqual({ key: `${MON}|plan` });
    expect(parallelProject.stateEntries().filter((n) => n.endsWith(".tmp"))).toEqual([]);
  });
});

describe("night guard never breaks a session (AC 8)", () => {
  it("an unknown argument prints nothing, writes no state, exits 0 with a stderr line", () => {
    expect(unknownArg.code).toBe(0);
    expect(unknownArg.stdout).toBe("");
    expect(unknownArg.stderr).toContain("night-guard:");
    expect(argProject.stateEntries()).toEqual([]);
  });

  it("no argument is handled like an unknown argument", () => {
    expect(noArg.code).toBe(0);
    expect(noArg.stdout).toBe("");
    expect(noArg.stderr).toContain("night-guard:");
    expect(argProject.stateEntries()).toEqual([]);
  });

  it("an unreadable state directory gives exit 0, no stdout and a stderr line", () => {
    expect(unreadable.code).toBe(0);
    expect(unreadable.stdout).toBe("");
    expect(unreadable.stderr).toContain("night-guard:");
  });

  it("a local fake time gives the same text in any machine time zone", () => {
    expect(status("utc").code).toBe(0);
    expect(status("utc").stdout).toContain("Night guard 23:20");
    expect(status("utc").stdout).toContain("Wrap up");
    expect(status("la").stdout).toBe(status("utc").stdout);
  });

  it("a fake time with seconds is accepted", () => {
    expect(status("seconds").stdout).toContain("Night guard 23:20");
  });

  for (const [name] of IGNORED) {
    it(`a fake time that is a ${name} is ignored: real time is used, with a stderr line`, () => {
      const run = status(name);
      expect(run.code).toBe(0);
      expect(run.stdout.trim()).toBe("Night guard: no reminder now.");
      expect(run.stderr).toContain("night-guard:");
    });
  }
});
