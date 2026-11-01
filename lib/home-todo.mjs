export const TODO_LIST_EVENT = "mcs:home-todo";
export const TODO_LIST_STORAGE_KEY = "mcs-home-todo";

export const HOME_TODO_CATEGORIES = [
  {
    id: "doors-windows",
    title: "Doors & Windows",
    services: [
      "Door Locks & Smart Locks",
      "Hollow-Core Door Repair",
      "Weatherstripping",
      "Window & Door Rescreening",
      "Door Adjustment & Hinge Repair",
    ],
  },
  {
    id: "walls-interior",
    title: "Walls & Interior",
    services: [
      "Drywall, Paint & Ceiling Tiles",
      "TV Mounting",
      "Wall Mounts & Shelving",
      "Blind & Curtain Rods",
      "Picture & Mirror Hanging",
    ],
  },
  {
    id: "fixtures-maintenance",
    title: "Fixtures & Maintenance",
    services: [
      "Plumbing Fixture Replacement",
      "Caulking & Sealing",
      "Air Filter Replacement",
      "Smoke Detectors",
      "Toilet Seat Replacement",
    ],
  },
  {
    id: "installation-assembly",
    title: "Installation & Assembly",
    services: [
      "Furniture Assembly",
      "Cabinet Hardware",
      "Doorbell Cameras",
      "Ceiling Fan & Light Fixture Swaps",
      "Bathroom Accessories Installation",
    ],
  },
];

export const HOME_TODO_SERVICES = HOME_TODO_CATEGORIES.flatMap((category) => category.services);

const KNOWN_SERVICES = new Set(HOME_TODO_SERVICES);

export function orderedTodoServices(services) {
  const picked = new Set(Array.isArray(services) ? services : []);
  return HOME_TODO_SERVICES.filter((name) => picked.has(name) && KNOWN_SERVICES.has(name));
}

export function buildTodoListDescription(services, custom) {
  const ordered = orderedTodoServices(services);
  const note = typeof custom === "string" ? custom.trim() : "";
  const lines = [];

  if (ordered.length > 0) {
    lines.push("Selected services:");
    for (const name of ordered) lines.push(`- ${name}`);
  }

  if (note) {
    if (lines.length > 0) lines.push("");
    lines.push("Additional project details:");
    lines.push(note);
  }

  return lines.join("\n");
}

/**
 * Insert or replace the checklist block without deleting notes the customer typed.
 * `previousBlock` is the last block this checklist wrote into the description.
 */
export function mergeTodoListDescription(current, previousBlock, nextBlock) {
  const currentText = typeof current === "string" ? current.trim() : "";
  const prev = typeof previousBlock === "string" ? previousBlock.trim() : "";
  const next = typeof nextBlock === "string" ? nextBlock.trim() : "";

  if (!next) return currentText;
  if (!currentText) return next;
  if (prev && (currentText === prev || currentText.includes(prev))) {
    return currentText.replace(prev, next).replace(/\n{3,}/g, "\n\n").trim();
  }
  if (currentText.includes(next)) return currentText;
  return `${currentText}\n\n${next}`;
}

export function readTodoListDraft() {
  if (typeof window === "undefined") return null;

  try {
    const raw = window.sessionStorage.getItem(TODO_LIST_STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return null;

    return {
      services: orderedTodoServices(data.services),
      custom: typeof data.custom === "string" ? data.custom : "",
      appliedDescription:
        typeof data.appliedDescription === "string" ? data.appliedDescription : "",
    };
  } catch {
    return null;
  }
}

export function writeTodoListDraft(draft) {
  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(
      TODO_LIST_STORAGE_KEY,
      JSON.stringify({
        services: orderedTodoServices(draft.services),
        custom: typeof draft.custom === "string" ? draft.custom : "",
        appliedDescription:
          typeof draft.appliedDescription === "string" ? draft.appliedDescription : "",
      })
    );
  } catch {
    // sessionStorage may be unavailable in private modes
  }
}
