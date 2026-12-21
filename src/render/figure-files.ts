import { isCastId, type CastId } from "../game/cast-tag";

/** The character pictures as hashed asset URLs: a new pose file needs no code (#107). */
const urls = import.meta.glob<string>("../assets/characters/*.svg", {
  query: "?url",
  import: "default",
  eager: true,
});

/** File name without .svg to URL; carter is no cast entry and has no figure. */
export const FIGURE_URLS: ReadonlyMap<CastId, string> = new Map(
  Object.entries(urls).flatMap(([path, url]): [CastId, string][] => {
    const id = path.slice(path.lastIndexOf("/") + 1, -".svg".length);
    return isCastId(id) ? [[id, url]] : [];
  }),
);

export const FIGURE_FILES: ReadonlySet<CastId> = new Set(FIGURE_URLS.keys());
