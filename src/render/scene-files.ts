/** The scene pictures as hashed asset URLs (never ?raw: each is its own file, loaded on first show). */
const urls = import.meta.glob<string>("../assets/scenes/*.svg", {
  query: "?url",
  import: "default",
  eager: true,
});

export const SCENE_URLS: ReadonlyMap<string, string> = new Map(
  Object.entries(urls).map(([path, url]) => [path.slice(path.lastIndexOf("/") + 1), url]),
);

export const SCENE_FILES: ReadonlySet<string> = new Set(SCENE_URLS.keys());
