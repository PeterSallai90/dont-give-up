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

// Night guard hook (#128): stages, messages, work days and settings (AC 1 to 6, 9). Every row is
// one start of the Python hook with status and a fake local time; the tests read the results.

type Stage = "none" | "plan" | "wrapUp" | "stop" | "late";

interface Row {
  now: string;
  stage: Stage;
  /** Minutes to the 23:55 shutdown, never negative. */
  left?: number | undefined;
  /** The work day the message names. */
  date?: string;
}

const NONE = "Night guard: no reminder now.";

function expected(r: Row, c = { shutdown: "23:55", wrapUp: "23:15", stop: "23:40" }): string {
  const clock = r.now.slice(11, 16);
  const day = r.now.slice(11, 13) < "05" ? "Today" : "Tomorrow";
  const ahead = `${day} (${r.date}) is a work day; the owner turns the PC off at ${c.shutdown}.`;
  const head = `Night guard ${clock}: ${r.left} min to shutdown. ${ahead}`;
  if (r.stage === "late") {
    return (
      `Night guard ${clock}: past the owner's bedtime. ${ahead} Do not start anything new: ` +
      "leave the work in a resumable state (commit or handoff note) and " +
      "tell the owner to go to sleep."
    );
  }
  if (r.stage === "stop") {
    return (
      `${head} Stop now: no new runs; save the state (commit or handoff note) and ` +
      "give the owner a short summary of where to resume."
    );
  }
  if (r.stage === "wrapUp") {
    return (
      `${head} Wrap up: finish only what ends well before ${c.stop}; ` +
      "start no long runs; plan the rest for tomorrow."
    );
  }
  return (
    `${head} Plan accordingly: only start work that finishes before ${c.wrapUp}; ` +
    "split longer runs and leave a resumable state."
  );
}

const KEYWORD: Record<string, string> = {
  plan: "Plan accordingly",
  wrapUp: "Wrap up",
  stop: "Stop now",
  late: "go to sleep",
};

// AC 1 and AC 2: Sunday 2027-03-07 to Tuesday 2027-03-09, default times.
const STAGE_ROWS: Row[] = [
  { now: "2027-03-07T22:00", stage: "plan", left: 115, date: "2027-03-08" },
  { now: "2027-03-08T21:59", stage: "none" },
  { now: "2027-03-08T22:00", stage: "plan", left: 115, date: "2027-03-09" },
  { now: "2027-03-08T23:14", stage: "plan", left: 41, date: "2027-03-09" },
  { now: "2027-03-08T23:15", stage: "wrapUp", left: 40, date: "2027-03-09" },
  { now: "2027-03-08T23:39", stage: "wrapUp", left: 16, date: "2027-03-09" },
  { now: "2027-03-08T23:40", stage: "stop", left: 15, date: "2027-03-09" },
  { now: "2027-03-08T23:55", stage: "stop", left: 0, date: "2027-03-09" },
  { now: "2027-03-08T23:57", stage: "stop", left: 0, date: "2027-03-09" },
  { now: "2027-03-08T23:59", stage: "stop", left: 0, date: "2027-03-09" },
  { now: "2027-03-09T00:00", stage: "late", date: "2027-03-09" },
  { now: "2027-03-09T00:30", stage: "late", date: "2027-03-09" },
  { now: "2027-03-09T04:59", stage: "late", date: "2027-03-09" },
  { now: "2027-03-09T05:00", stage: "none" },
];

// AC 3: nights before a day off, at any time (22:30), and after midnight on a day off.
const OFF_ROWS = [
  "2027-03-05T22:30", // Friday evening
  "2027-03-06T22:30", // Saturday evening
  "2027-03-06T00:30", // Saturday 00:30
];

// AC 4: the next day is a public holiday on a weekday, so only the holiday rule makes it silent.
const HOLIDAY_EVES: [string, string][] = [
  ["2026-12-31", "New Year"],
  ["2027-03-14", "15 March"],
  ["2028-04-30", "1 May"],
  ["2027-08-19", "20 August"],
  ["2028-10-22", "23 October"],
  ["2027-10-31", "1 November"],
  ["2027-12-23", "24 December"],
  ["2028-12-24", "25 December"],
  ["2028-12-25", "26 December"],
  ["2027-03-25", "Good Friday 2027"],
  ["2027-03-28", "Easter Monday 2027"],
  ["2027-05-16", "Whit Monday 2027"],
  ["2026-04-02", "Good Friday 2026"],
  ["2026-04-05", "Easter Monday 2026"],
  ["2026-05-24", "Whit Monday 2026"],
];

const BOM = String.fromCharCode(0xfeff);

// Settings files by project name; "default" has no file at all.
const FILES: Record<string, string | undefined> = {
  default: undefined,
  workdays: JSON.stringify({ extraWorkdays: ["2027-01-09", "2027-03-15"] }),
  holidays: JSON.stringify({ extraHolidays: ["2027-03-09"] }),
  country: JSON.stringify({ country: "XX" }),
  empty: "",
  invalid: "{nope",
  array: "[]",
  null: "null",
  mixed: JSON.stringify({
    shutdown: "24:00",
    plan: "22:30",
    wrapUp: 5,
    stop: "23:6",
    country: 7,
    extraHolidays: ["2027-03-09", 5],
    extraWorkdays: [1],
  }),
  custom: JSON.stringify({ shutdown: "23:30", plan: "21:00", wrapUp: "22:00", stop: "23:00" }),
  bom: BOM + JSON.stringify({ plan: "21:00" }),
  unordered: JSON.stringify({ stop: "21:00", plan: "22:00", wrapUp: "23:15" }),
};

interface Spec {
  id: string;
  project: string;
  now: string;
}
const specs: Spec[] = [];
const add = (id: string, project: string, now: string): void => {
  specs.push({ id, project, now });
};

for (const r of STAGE_ROWS) add(r.now, "default", r.now);
for (const now of OFF_ROWS) add(now, "default", now);
for (const [eve] of HOLIDAY_EVES) add(`eve ${eve}`, "default", `${eve}T22:30`);
add("after holiday 2027-12-26", "default", "2027-12-26T22:30");
add("country XX 2027-03-14", "country", "2027-03-14T22:30");
add("extra workday Fri 2027-01-08", "workdays", "2027-01-08T22:30");
add("extra workday on a holiday 2027-03-14", "workdays", "2027-03-14T22:30");
add("extra holiday 2027-03-08", "holidays", "2027-03-08T22:30");
for (const name of ["default", "empty", "invalid", "array", "null"]) {
  add(`fallback ${name}`, name, "2027-03-08T22:30");
}
add("mixed 22:20", "mixed", "2027-03-08T22:20");
add("mixed 22:40", "mixed", "2027-03-08T22:40");
add("mixed holiday eve", "mixed", "2027-03-14T22:30");
add("custom 21:30", "custom", "2027-03-08T21:30");
add("custom 22:00", "custom", "2027-03-08T22:00");
add("custom 23:00", "custom", "2027-03-08T23:00");
add("bom 21:30", "bom", "2027-03-08T21:30");
add("unordered 22:30", "unordered", "2027-03-08T22:30");

const out = new Map<string, HookRun>();
const projects = new Map<string, Project>();
const res = (id: string): HookRun => {
  const run = out.get(id);
  if (!run) throw new Error(`no result for "${id}"`);
  return run;
};
const proj = (name: string): Project => {
  const p = projects.get(name);
  if (!p) throw new Error(`no project "${name}"`);
  return p;
};
let full: { silent: HookRun; spoken: HookRun };
let postOnSilentNight: { run: HookRun; project: Project };

beforeAll(async () => {
  await findPython();
  for (const [name, settings] of Object.entries(FILES)) {
    projects.set(name, makeProject({ settings }));
  }
  await runMany(
    specs.map((s) => async () => {
      out.set(s.id, await runHook(proj(s.project), "status", { now: s.now }));
    }),
  );
  // Hook events (own projects: they may write state).
  const sessionProject = makeProject();
  projects.set("session", sessionProject);
  full = {
    silent: await runHook(sessionProject, "SessionStart", { now: "2027-03-08T21:59" }),
    spoken: await runHook(sessionProject, "SessionStart", { now: "2027-03-08T22:00" }),
  };
  const quiet = makeProject();
  projects.set("quiet", quiet);
  postOnSilentNight = {
    run: await runHook(quiet, "PostToolUse", { now: "2027-03-05T22:30" }),
    project: quiet,
  };
}, 60_000);

afterAll(() => {
  for (const p of projects.values()) p.cleanup();
});

const said = (id: string): string => res(id).stdout.trim();

describe("night guard: stages and messages (AC 1, 2, 9)", () => {
  for (const r of STAGE_ROWS) {
    it(`stage ${r.stage} at ${r.now}`, () => {
      const run = res(r.now);
      expect(run.code).toBe(0);
      expect(run.stderr).toBe("");
      if (r.stage === "none") {
        expect(said(r.now)).toBe(NONE);
        return;
      }
      const after = r.now.slice(11, 13) < "05";
      const text = said(r.now);
      const minutes = r.stage === "late" ? undefined : r.left;
      expect(text).toBe(expected({ ...r, left: minutes }));
      expect(text.startsWith(`Night guard ${r.now.slice(11, 16)}`)).toBe(true);
      expect(text).toContain(KEYWORD[r.stage]);
      expect(text).toContain("23:55");
      if (minutes !== undefined) expect(text).toContain(`${minutes} min to shutdown`);
      expect(text).toContain(`${after ? "Today" : "Tomorrow"} (${r.date})`);
      expect(text).not.toMatch(/[^ -~\n]/);
    });
  }

  it("never shows negative minutes at 23:55, 23:57 and 23:59", () => {
    for (const hhmm of ["23:55", "23:57", "23:59"]) {
      const text = said(`2027-03-08T${hhmm}`);
      expect(text).toContain("Stop now");
      expect(text).toContain("0 min to shutdown");
      expect(text).not.toMatch(/-\d+ min/);
    }
  });

  it("a hook event prints one JSON object with the same text for the owner and for Claude", () => {
    expect(full.spoken.code).toBe(0);
    expect(full.spoken.stdout).not.toMatch(/[^ -~\n]/);
    const json = JSON.parse(full.spoken.stdout) as {
      systemMessage: string;
      hookSpecificOutput: { hookEventName: string; additionalContext: string };
    };
    const message = expected(STAGE_ROWS[2] as Row);
    expect(json.systemMessage).toBe(message);
    expect(json.hookSpecificOutput).toEqual({
      hookEventName: "SessionStart",
      additionalContext: message,
    });
    expect(Object.keys(json).sort()).toEqual(["hookSpecificOutput", "systemMessage"]);
  });

  it("a hook event at 21:59 prints nothing", () => {
    expect(full.silent.code).toBe(0);
    expect(full.silent.stdout).toBe("");
  });

  it("status never writes the state file", () => {
    for (const name of ["default", "mixed", "custom"]) {
      expect(proj(name).stateEntries(), name).toEqual([]);
    }
  });
});

describe("night guard: other nights (AC 3)", () => {
  for (const now of OFF_ROWS) {
    it(`silent at ${now}`, () => {
      expect(res(now).code).toBe(0);
      expect(said(now)).toBe(NONE);
    });
  }

  it("a hook event on a silent night prints nothing and writes no state file", () => {
    expect(postOnSilentNight.run.code).toBe(0);
    expect(postOnSilentNight.run.stdout).toBe("");
    expect(postOnSilentNight.project.stateEntries()).toEqual([]);
  });
});

describe("night guard: work days and holidays (AC 4)", () => {
  for (const [eve, name] of HOLIDAY_EVES) {
    it(`the night before ${name} (${eve}) is silent`, () => {
      expect(said(`eve ${eve}`)).toBe(NONE);
    });
  }

  it("the weekday after a holiday is a work day (Sunday 2027-12-26 plans)", () => {
    const row: Row = { now: "2027-12-26T22:30", stage: "plan", left: 85, date: "2027-12-27" };
    expect(said("after holiday 2027-12-26")).toBe(expected(row));
  });

  it("a country other than HU has no public holidays", () => {
    const row: Row = { now: "2027-03-14T22:30", stage: "plan", left: 85, date: "2027-03-15" };
    expect(said("country XX 2027-03-14")).toBe(expected(row));
  });
});

describe("night guard: extra days (AC 5)", () => {
  it("Friday night before an extra work Saturday plans", () => {
    const row: Row = { now: "2027-01-08T22:30", stage: "plan", left: 85, date: "2027-01-09" };
    expect(said("extra workday Fri 2027-01-08")).toBe(expected(row));
  });

  it("an extra work day wins over a public holiday", () => {
    const row: Row = { now: "2027-03-14T22:30", stage: "plan", left: 85, date: "2027-03-15" };
    expect(said("extra workday on a holiday 2027-03-14")).toBe(expected(row));
  });

  it("the night before an extra holiday is silent", () => {
    expect(said("extra holiday 2027-03-08")).toBe(NONE);
  });
});

describe("night guard: settings fallback (AC 6)", () => {
  const plain: Row = { now: "2027-03-08T22:30", stage: "plan", left: 85, date: "2027-03-09" };

  for (const name of ["default", "empty", "invalid", "array", "null"]) {
    it(`settings ${name === "default" ? "file missing" : name}: defaults are used`, () => {
      const run = res(`fallback ${name}`);
      expect(run.code).toBe(0);
      expect(run.stdout.trim()).toBe(expected(plain));
    });
  }

  it("one valid custom time is kept while wrong values fall back one by one", () => {
    expect(said("mixed 22:20")).toBe(NONE); // custom plan 22:30 is kept
    const row: Row = { now: "2027-03-08T22:40", stage: "plan", left: 75, date: "2027-03-09" };
    expect(said("mixed 22:40")).toBe(expected(row)); // shutdown, wrapUp, stop, holidays: defaults
    expect(res("mixed 22:40").code).toBe(0);
  });

  it("a wrong country falls back to HU", () => {
    expect(said("mixed holiday eve")).toBe(NONE);
  });

  it("custom valid times are respected", () => {
    const c = { shutdown: "23:30", wrapUp: "22:00", stop: "23:00" };
    const rows: Row[] = [
      { now: "2027-03-08T21:30", stage: "plan", left: 120, date: "2027-03-09" },
      { now: "2027-03-08T22:00", stage: "wrapUp", left: 90, date: "2027-03-09" },
      { now: "2027-03-08T23:00", stage: "stop", left: 30, date: "2027-03-09" },
    ];
    for (const r of rows) expect(said(`custom ${r.now.slice(11)}`)).toBe(expected(r, c));
  });

  it("a UTF-8 file with a BOM is read", () => {
    const text = said("bom 21:30");
    expect(text).toContain("Night guard 21:30");
    expect(text).toContain("Plan accordingly");
  });

  it("times out of order give the first matching rule and do not crash", () => {
    const run = res("unordered 22:30");
    expect(run.code).toBe(0);
    expect(run.stdout).toContain("Stop now");
    expect(run.stdout).toContain("85 min to shutdown");
  });
});

describe("night guard: the helper never touches the real project", () => {
  it("runs the copy in a temporary folder", () => {
    expect(proj("default").root).not.toContain("dont-giveup");
    expect(isoLocal(new Date(2027, 2, 8))).toBe("2027-03-08");
  });
});
