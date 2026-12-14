/**
 * One picture call (#19): a throw or a rejection goes to the console, never into the story. The
 * returned promise always settles and never rejects. Used by the intro session and by the owner of
 * picture 5, so every call on the pictures goes through the same guard.
 */
export function guard(name: string, call: () => void | Promise<void>): Promise<void> {
  try {
    return Promise.resolve(call()).catch((e: unknown) => {
      console.warn("picture call failed: " + name, e);
    });
  } catch (e) {
    console.warn("picture call failed: " + name, e);
    return Promise.resolve();
  }
}
