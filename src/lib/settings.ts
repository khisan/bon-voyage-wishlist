import { promises as fs } from "fs";
import path from "path";

export interface Settings {
  coupleName: string;
}

export const DEFAULT_SETTINGS: Settings = { coupleName: "Kita Berdua" };

const SETTINGS_FILE = path.join(process.cwd(), "data", "settings.json");

export async function getSettings(): Promise<Settings> {
  try {
    const raw = await fs.readFile(SETTINGS_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const name = typeof parsed.coupleName === "string" ? parsed.coupleName.trim() : "";
    return { coupleName: name || DEFAULT_SETTINGS.coupleName };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(next: Settings): Promise<void> {
  const tmp = `${SETTINGS_FILE}.${process.pid}.tmp`;
  await fs.mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
  await fs.writeFile(tmp, JSON.stringify(next, null, 2) + "\n", "utf-8");
  await fs.rename(tmp, SETTINGS_FILE);
}

export async function saveCoupleName(coupleName: string): Promise<void> {
  const current = await getSettings();
  await saveSettings({ ...current, coupleName: coupleName.trim() || DEFAULT_SETTINGS.coupleName });
}
