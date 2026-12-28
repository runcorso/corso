import type { ModelCatalog } from "../contracts.ts";

/** "claude-sonnet-5-6" and "claude-sonnet-5-5" are both "claude-sonnet". */
const family = (id: string): string => id.replace(/[-.]?\d.*$/, "");

/** The model a new bot starts on. When the default can't be used, the newest usable one of its own family comes first: the
 * list opens with the most expensive model, and nobody should land on that because their CLI is old or their
 * organization turned one model off. */
export function usableDefault(wanted: string, options: ModelCatalog["options"], usable: (option: ModelCatalog["options"][number]) => boolean): string {
  if (options.some((option) => option.id === wanted && usable(option))) return wanted;
  const listed = options.filter((option) => !option.custom && usable(option));
  return (listed.find((option) => family(option.id) === family(wanted)) ?? listed[0])?.id ?? wanted;
}
