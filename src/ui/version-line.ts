import type { StringKey } from "../i18n";
import { isVersion } from "../version";

/** "Version 0.0.1" (label from t() and the number), or null when the value is not a version. */
export function versionLine(value: unknown, translate: (key: StringKey) => string): string | null {
  if (!isVersion(value)) return null;
  return translate("settings.version.label") + " " + value;
}
