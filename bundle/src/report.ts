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
  started: false,
  lastAction: "",
  taps: 0,
  sheetDrawn: 0,
  layers: 0,
  animHow: "",
  reanimated: "",
  motion: "",
  bar: "",
  barPath: "",
  barLook: "",
  backEvents: 0,
  backHints: "",
  backGuards: 0,
  gcHow: "",
  tracking: "",
  sentryHow: "",
  calm: "",
  appMemory: "",
  appMemoryListeners: 0,
  appMemoryHow: "",
  motionGuard: "",
  updateCheck: "",
  loaderInfo: "",
  calmHints: "",
  storage: "",
  hermesCalls: "",
  openEvents: [] as string[],
  barBorrow: "",
  barItemProps: "",
  barSearched: 0,
  barRoots: 0,
  barCopies: "",
  barTexts: [] as string[],
  barInjected: 0,
  barItems: 0,
  jsxWrapped: 0,
  pieces: {} as Record<string, string>,
  missing: [] as string[],
  errors: [] as string[],
  stacks: [] as string[],
  failedPieces: [] as string[],
  badChildren: [] as string[],
};

/** Keeps the first lines of React's component stack, which say which piece failed. */
export function noteStack(info: any): void {
  try {
    const stack = String(info?.componentStack ?? "").trim().split("\n").slice(0, 6).map((l) => l.trim()).join(" < ");
    if (stack && report.stacks.length < 4) report.stacks.push(stack.slice(0, 300));
  } catch {
    // never throw from here
  }
}

/** Everything in the report as plain text, for pasting. */
export function reportText(version: string): string {
  const lines = [`Bloom ${version} report`];
  for (const [k, v] of Object.entries(report)) {
    lines.push(`${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  }
  return lines.join("\n");
}

export function note(error: unknown, where: string): void {
  try {
    const text = error instanceof Error ? error.message : String(error);
    if (report.errors.length < 8) report.errors.push(`${where}: ${text}`.slice(0, 600));
  } catch {
    // never throw from here
  }
}
