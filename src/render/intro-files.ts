/**
 * The five intro stills as hashed asset URLs (never ?raw: each is its own file, loaded when its
 * beat is near).
 */
const urls = import.meta.glob<string>("../assets/intro/beat_*.svg", {
  query: "?url",
  import: "default",
  eager: true,
});

export const INTRO_URLS: ReadonlyMap<string, string> = new Map(
  Object.entries(urls).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1), url]),
);
