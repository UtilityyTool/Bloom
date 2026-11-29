// What Bloom found inside Discord this time. Shown in the hidden report (long-press the Bloom button)
// so a failure can be fixed from one screenshot.

export const report = {
  modulesSeen: 0,
  react: false,
  reactVersion: "",
  rendererVersion: "",
  reactCopies: 0,
  reactHow: "",
  reactNative: false,
  rootWrapped: false,
  appKey: "",
  appKeys: [] as string[],
  renderedKeys: [] as string[],
  uiMounted: false,
  layers: 0,
  pieces: {} as Record<string, string>,
  missing: [] as string[],
  errors: [] as string[],
};

export function note(error: unknown, where: string): void {
  try {
    const text = error instanceof Error ? error.message : String(error);
    if (report.errors.length < 8) report.errors.push(`${where}: ${text}`.slice(0, 160));
  } catch {
    // never throw from here
  }
}
