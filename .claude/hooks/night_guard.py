"""Night guard hook: on a night before a work day, reminds the owner and Claude that the PC goes
off at midnight, so long runs are planned to finish in time. It only informs, it never blocks.

Hook use (.claude/settings.json), one argument:
  py ${CLAUDE_PROJECT_DIR}/.claude/hooks/night_guard.py <SessionStart|UserPromptSubmit|PostToolUse>
Check by hand:  py -I .claude/hooks/night_guard.py status
Test a time:    NIGHT_GUARD_NOW=2027-03-08T23:20 py -I .claude/hooks/night_guard.py status
NIGHT_GUARD_NOW is a local time, YYYY-MM-DDTHH:MM or YYYY-MM-DDTHH:MM:SS, without a zone; any
other value is ignored (a "night-guard:" line on stderr) and the real clock is used.

SessionStart and UserPromptSubmit always speak when there is a stage; PostToolUse speaks only when
the stage changed since the last time (state in .claude/state/night-guard.json, gitignored).

Settings (optional, gitignored): config/local/night-guard.json, for example
  { "shutdown": "23:55", "plan": "22:00", "wrapUp": "23:15", "stop": "23:40",
    "country": "HU", "extraHolidays": ["2027-01-02"], "extraWorkdays": ["2027-01-09"] }
extraWorkdays are Saturdays made work days; extraHolidays are bridge days off. A wrong value falls
back to its default, one value at a time. Times are HH:MM, 00:00 to 23:59.

A reminder hook must never break a session: every error gives exit code 0, nothing on stdout and a
short "night-guard:" line on stderr. Python 3.9 or newer, standard library only.
"""

import datetime
import json
import os
import re
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
EVENTS = ("SessionStart", "UserPromptSubmit", "PostToolUse")
DEFAULTS = {
    "shutdown": "23:55",
    "plan": "22:00",
    "wrapUp": "23:15",
    "stop": "23:40",
    "country": "HU",
    "extraHolidays": [],
    "extraWorkdays": [],
}
CLOCK_KEYS = ("shutdown", "plan", "wrapUp", "stop")
CLOCK = re.compile(r"([01][0-9]|2[0-3]):[0-5][0-9]")
FAKE_NOW = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2})?")


def easter(year):
    """Easter Sunday (anonymous Gregorian algorithm)."""
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    el = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * el) // 451
    month = (h + el - 7 * m + 114) // 31
    day = (h + el - 7 * m + 114) % 31 + 1
    return datetime.date(year, month, day)


def public_holidays(year, country):
    """Set of YYYY-MM-DD strings; only HU has any."""
    if country != "HU":
        return set()
    e = easter(year)
    fixed = ["01-01", "03-15", "05-01", "08-20", "10-23", "11-01", "12-24", "12-25", "12-26"]
    days = set("%d-%s" % (year, md) for md in fixed)
    for shift in (-2, 1, 50):  # Good Friday, Easter Monday, Whit Monday
        days.add((e + datetime.timedelta(days=shift)).isoformat())
    return days


def is_workday(day, settings):
    text = day.isoformat()
    if text in settings["extraWorkdays"]:
        return True
    if text in settings["extraHolidays"]:
        return False
    if day.weekday() >= 5:
        return False
    return text not in public_holidays(day.year, settings["country"])


def merge_settings(raw):
    """Defaults, with each valid value of raw laid over them one at a time."""
    out = dict(DEFAULTS)
    if not isinstance(raw, dict):
        return out
    for key, default in DEFAULTS.items():
        value = raw.get(key)
        if key in CLOCK_KEYS:
            if isinstance(value, str) and CLOCK.fullmatch(value):
                out[key] = value
        elif isinstance(default, list):
            if isinstance(value, list) and all(isinstance(x, str) for x in value):
                out[key] = list(value)
        elif isinstance(value, str):
            out[key] = value
    return out


def parse_now(text):
    """A local naive datetime from YYYY-MM-DDTHH:MM[:SS], else None."""
    if not FAKE_NOW.fullmatch(text):
        return None
    try:
        return datetime.datetime.fromisoformat(text)
    except ValueError:
        return None


def minutes_of(hhmm):
    return int(hhmm[0:2]) * 60 + int(hhmm[3:5])


def check(now, settings):
    """(stage, message); stage is none, plan, wrapUp, stop or late."""
    mins = now.hour * 60 + now.minute
    # Before 05:00 counts as the night that started yesterday: "tomorrow" is today.
    after_midnight = mins < 5 * 60
    next_day = now.date() + datetime.timedelta(days=0 if after_midnight else 1)
    if not is_workday(next_day, settings):
        return "none", ""
    left = max(0, minutes_of(settings["shutdown"]) - mins)
    clock = "%02d:%02d" % (now.hour, now.minute)
    ahead = "%s (%s) is a work day; the owner turns the PC off at %s." % (
        "Today" if after_midnight else "Tomorrow",
        next_day.isoformat(),
        settings["shutdown"],
    )
    if after_midnight:
        return "late", (
            "Night guard %s: past the owner's bedtime. %s Do not start anything new: leave the "
            "work in a resumable state (commit or handoff note) and tell the owner to go to "
            "sleep." % (clock, ahead)
        )
    if mins >= minutes_of(settings["stop"]):
        return "stop", (
            "Night guard %s: %d min to shutdown. %s Stop now: no new runs; save the state "
            "(commit or handoff note) and give the owner a short summary of where to resume."
            % (clock, left, ahead)
        )
    if mins >= minutes_of(settings["wrapUp"]):
        return "wrapUp", (
            "Night guard %s: %d min to shutdown. %s Wrap up: finish only what ends well before "
            "%s; start no long runs; plan the rest for tomorrow."
            % (clock, left, ahead, settings["stop"])
        )
    if mins >= minutes_of(settings["plan"]):
        return "plan", (
            "Night guard %s: %d min to shutdown. %s Plan accordingly: only start work that "
            "finishes before %s; split longer runs and leave a resumable state."
            % (clock, left, ahead, settings["wrapUp"])
        )
    return "none", ""


def warn(text):
    sys.stderr.write("night-guard: %s\n" % text)


def load_settings():
    path = os.path.join(ROOT, "config", "local", "night-guard.json")
    try:
        with open(path, "r", encoding="utf-8-sig") as handle:
            return merge_settings(json.load(handle))
    except (OSError, ValueError, RecursionError):
        return merge_settings(None)


def current_time():
    fake = os.environ.get("NIGHT_GUARD_NOW")
    if fake:
        parsed = parse_now(fake)
        if parsed is not None:
            return parsed
        warn("ignoring NIGHT_GUARD_NOW (use YYYY-MM-DDTHH:MM, local time); using the real clock")
    return datetime.datetime.now()


def stage_changed(stage, day):
    """True when the stage differs from the last one recorded; records the new one."""
    state_dir = os.path.join(ROOT, ".claude", "state")
    path = os.path.join(state_dir, "night-guard.json")
    last = ""
    try:
        with open(path, "r", encoding="utf-8") as handle:
            data = json.load(handle)
        if isinstance(data, dict) and isinstance(data.get("key"), str):
            last = data["key"]
    except (OSError, ValueError, RecursionError):
        last = ""
    key = "%s|%s" % (day, stage)
    if key == last:
        return False
    os.makedirs(state_dir, exist_ok=True)
    tmp = "%s.%d.tmp" % (path, os.getpid())
    try:
        with open(tmp, "w", encoding="utf-8") as handle:
            handle.write(json.dumps({"key": key}) + "\n")
        for attempt in range(3):
            try:
                os.replace(tmp, path)
                break
            except PermissionError:
                if attempt == 2:
                    raise
                time.sleep(0.02)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise
    return True


def main(argv):
    event = argv[1] if len(argv) > 1 else ""
    if event != "status" and event not in EVENTS:
        warn("unknown or missing argument %r; expected %s or status" % (event, ", ".join(EVENTS)))
        return
    now = current_time()
    stage, message = check(now, load_settings())
    if event == "status":
        sys.stdout.write((message or "Night guard: no reminder now.") + "\n")
        sys.stdout.flush()
        return
    if stage == "none":
        return
    changed = stage_changed(stage, now.date().isoformat())
    if event == "PostToolUse" and not changed:
        return
    sys.stdout.write(
        json.dumps(
            {
                "systemMessage": message,
                "hookSpecificOutput": {"hookEventName": event, "additionalContext": message},
            }
        )
    )
    sys.stdout.flush()


if __name__ == "__main__":
    try:
        main(sys.argv)
    except Exception as error:  # a reminder hook must never break a session
        try:
            warn("%s: %s" % (type(error).__name__, error))
        except Exception:
            pass
    sys.exit(0)
