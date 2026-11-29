// The built-in plugins shown in the menu. Switching them doesn't do anything yet: Clean links becomes
// real in step 4. Colours come from the plugin tile pairs in the design system.
import { C } from "./theme";

export type PluginInfo = { id: string; short: string; name: string; access: string; tile: string; tileText: string };

export const PLUGINS: PluginInfo[] = [
  { id: "links", short: "CL", name: "Clean links", access: "Reads messages", tile: C.primaryContainer, tileText: C.onPrimaryContainer },
  { id: "embeds", short: "BE", name: "Better embeds", access: "Edits links you send", tile: C.tertiaryContainer, tileText: C.onTertiaryContainer },
  { id: "composer", short: "QC", name: "Quiet composer", access: "Changes Discord's look", tile: C.secondaryContainer, tileText: C.onSecondaryContainer },
  { id: "history", short: "MH", name: "Message history", access: "Reads messages", tile: C.primaryContainer, tileText: C.onPrimaryContainer },
  { id: "translate", short: "Tr", name: "Translate", access: "Sends text to Google", tile: C.tertiaryContainer, tileText: C.onTertiaryContainer },
];

export const DEFAULT_ON: Record<string, boolean> = { links: true, embeds: true, composer: true };
