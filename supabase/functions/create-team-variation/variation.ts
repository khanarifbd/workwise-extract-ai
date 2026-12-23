// Rules for a variation a team adds from the phone. No Deno or database calls
// here, so the rules are tested from src/test.

/** Most variations one main job can hold. */
export const MAX_VARIATIONS_PER_JOB = 50;

/** The main job's number, read from a sub-job or variation number
 *  (`BAS-1001-S07` and `BAS-1001-V02` both give `BAS-1001`). */
export const mainNumberOf = (jobNumber: string): string => jobNumber.replace(/-[SV]\d+$/i, "");

/** Number for the next variation of a main job: the main job's number plus
 *  -V01, -V02 ... never reusing a number that is already taken. */
export function nextVariationNumber(mainNumber: string, existingNumbers: string[]): string {
  const prefix = `${mainNumber}-V`.toLowerCase();
  let max = 0;
  for (const n of existingNumbers) {
    const lower = (n || "").toLowerCase();
    if (!lower.startsWith(prefix)) continue;
    const rest = lower.slice(prefix.length);
    if (!/^\d+$/.test(rest)) continue;
    const num = Number.parseInt(rest, 10);
    if (num > max) max = num;
  }
  return `${mainNumber}-V${String(max + 1).padStart(2, "0")}`;
}

export interface VariationSource {
  id: string;
  job_number: string;
  name: string | null;
  address: string | null;
  phone_number: string | null;
  category_id: string | null;
  team: string | null;
  team2: string | null;
  booked_date: string | null;
  parent_job_id: string | null;
}

/**
 * The new job row for a variation. It sits under the main job (the job itself,
 * or the main job of the door it was raised from), keeps the address, the
 * teams and the booked day of the job it was raised from, and starts empty.
 */
export function variationRow(opts: {
  source: VariationSource;
  main: VariationSource;
  jobNumber: string;
  title: string;
  details: string;
  teamName: string;
  now: string;
}): Record<string, unknown> {
  const { source, main, jobNumber, title, details, teamName, now } = opts;
  return {
    job_number: jobNumber,
    name: title.trim(),
    address: source.address || main.address || "",
    phone_number: source.phone_number || main.phone_number || "",
    description: details.trim(),
    summary_of_works: "",
    work_items: [],
    additional_works: [],
    attachments: [],
    category_id: main.category_id,
    parent_job_id: main.id,
    is_variation: true,
    team: source.team,
    team2: source.team2,
    status: "pending",
    progress: 0,
    is_completed: false,
    booked_date: source.booked_date,
    date_issued: now,
    booking_notes: `Variation added on the phone by ${teamName} from job ${source.job_number}`,
  };
}
