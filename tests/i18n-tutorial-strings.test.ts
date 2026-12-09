import { describe, expect, it } from "vitest";
import en from "../src/i18n/en.json";
import hu from "../src/i18n/hu.json";

const EN = en as Record<string, string>;
const HU = hu as Record<string, string>;

// Issue #17 AC 11: six strings, en and hu, verbatim from the issue (no quote marks in the values).
const TABLE: Record<string, [string, string]> = {
  "tutorial.hint.slot_costs": [
    "A day has time for only a few things. Each night is colder while the stove or the hole in the wall still waits.",
    "Egy napba csak kevés dolog fér bele. Amíg a kályhára vagy a lyukas falra nem kerül sor, minden éjszaka hidegebb.",
  ],
  "tutorial.hint.band_result": [
    "How well a task goes shapes what comes next. A poor result is a different story, never a dead end.",
    "Hogy egy feladat mennyire sikerül, az alakítja a folytatást. A gyengébb eredmény sem zsákutca, csak másfelé viszi a történetet.",
  ],
  "tutorial.hint.night_cost": [
    "Every evening costs a meal; with none left, supper is thin and spirits sink. A cold stove or an unpatched wall makes the night colder.",
    "Minden este elfogy egy adag étel; ha nincs több, sovány a vacsora, és lohad a kedv. Hideg kályhával vagy foltozatlan fallal hidegebb az éjszaka.",
  ],
  "tutorial.hint.leave_cost": [
    "One more day gives time for one more thing. It costs a meal, like every evening, and leaves less kindling to take along.",
    "Még egy nap még egy dologra ad időt. Ez is egy adag ételbe kerül, mint minden este, és kevesebb gyújtós marad az útra.",
  ],
  "tutorial.card.close": ["Got it", "Értem"],
  "tutorial.card.label": ["Good to know", "Jó tudni"],
};

describe("#17 AC 11: tutorial card strings in both languages", () => {
  it("there are six keys", () => {
    expect(Object.keys(TABLE)).toHaveLength(6);
  });

  it.each(Object.entries(TABLE))("%s has the confirmed text in en and hu", (key, [e, h]) => {
    expect(EN[key]).toBe(e);
    expect(HU[key]).toBe(h);
  });
});
