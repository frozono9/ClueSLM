import type { CaseData, MemoryItem, PhysicalClue, Room, SuspectProfile } from "../types";

export const ROOMS: Room[] = [
  {
    id: "conservatory",
    name: "Conservatory",
    description: "Glass-domed botanical wing smelling of wet soil and night-blooming jasmine.",
    adjacent: ["study", "dining"],
    x: 0.5,
    y: 0.17,
  },
  {
    id: "study",
    name: "Lord's Study",
    description: "Mahogany bookshelves, a heavy oak desk, and a crackling hearth.",
    adjacent: ["foyer", "library", "conservatory"],
    x: 0.18,
    y: 0.48,
  },
  {
    id: "dining",
    name: "Dining Hall",
    description: "Long candlelit banquet table with crystal decanters and silver service.",
    adjacent: ["foyer", "conservatory", "cellar"],
    x: 0.82,
    y: 0.48,
  },
  {
    id: "library",
    name: "Library",
    description: "Towering ladders, leather folios, and a narrow alcove facing the hallway.",
    adjacent: ["foyer", "study"],
    x: 0.18,
    y: 0.82,
  },
  {
    id: "foyer",
    name: "Grand Foyer",
    description: "A marble vestibule with a grand staircase and storm-lashed double doors.",
    adjacent: ["study", "dining", "library"],
    x: 0.5,
    y: 0.82,
  },
  {
    id: "cellar",
    name: "Wine Cellar",
    description: "Cool stone vaults lined with vintage racks and a flickering wall sconce.",
    adjacent: ["dining"],
    x: 0.82,
    y: 0.82,
  },
];

export const SUSPECTS: SuspectProfile[] = [
  {
    id: "evelyn",
    name: "Lady Evelyn",
    role: "Heiress",
    color: "#f59e0b",
    signature_item: "crimson velvet shawl",
    trait: "sharp-tongued and protective of her inheritance",
  },
  {
    id: "julian",
    name: "Dr. Julian Vance",
    role: "Physician",
    color: "#38bdf8",
    signature_item: "silver-headed walking cane",
    trait: "methodical, calm under pressure, observant of details",
  },
  {
    id: "arthur",
    name: "Arthur Sterling",
    role: "Head Butler",
    color: "#a78bfa",
    signature_item: "brass pocket watch chain",
    trait: "formal, dutiful, remembers every schedule and doorway",
  },
  {
    id: "clara",
    name: "Clara Bell",
    role: "Private Secretary",
    color: "#fb7185",
    signature_item: "emerald silk gloves",
    trait: "quick-witted, keeps meticulous ledgers and correspondence",
  },
  {
    id: "marco",
    name: "Marco Rossi",
    role: "Art Dealer",
    color: "#34d399",
    signature_item: "amber-scented wool overcoat",
    trait: "charming, theatrical, always calculating leverage",
  },
];

export const WEAPONS = [
  "Brass Candlestick",
  "Silver Letter Opener",
  "Arsenic Vial",
  "Iron Fireplace Poker",
  "Velvet Curtain Cord",
];

const TITLES = [
  "The Midnight Ledger",
  "Ashes of Blackwood Manor",
  "The Borrowed Silhouette",
  "A Toast in the Dark",
  "The Last Bell at Eight-Thirty",
  "Shadows in the Glasshouse",
  "The Velvet Alibi",
];

const VICTIMS = [
  "Lord Alistair Blackwood",
  "Countess Beatrice Hawthorne",
  "Magistrate Edmund Vance",
  "Impresario Victor Delacroix",
];

// Mulberry32 deterministic PRNG so every seed reproduces the exact same solvable case
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pick<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function generateClientCase(seed: number): CaseData {
  const rng = createRng(seed);
  const roomById = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
  const suspectById = Object.fromEntries(SUSPECTS.map((s) => [s.id, s]));

  const [culprit_id, framed_innocent_id, partial_witness_id, hearsay_witness_id, corroborator_id] =
    shuffle(
      SUSPECTS.map((s) => s.id),
      rng
    );

  const murder_room = pick(ROOMS, rng).id;
  const murder_weapon = pick(WEAPONS, rng);
  const murder_time = "20:30";

  const otherRooms = shuffle(
    ROOMS.map((r) => r.id).filter((id) => id !== murder_room),
    rng
  );
  const adj = roomById[murder_room].adjacent.filter((id) => id !== murder_room);
  const partial_room = adj.length > 0 ? pick(adj, rng) : otherRooms[0];
  const remaining = otherRooms.filter((id) => id !== partial_room);
  const alibi_room = remaining[0];
  const hearsay_room = remaining[1];
  const fake_alibi_room = remaining[2];
  const borrow_room = murder_room !== "foyer" ? "foyer" : "dining";

  const culprit = suspectById[culprit_id];
  const framed = suspectById[framed_innocent_id];
  const partialW = suspectById[partial_witness_id];
  const corrob = suspectById[corroborator_id];

  const clues: PhysicalClue[] = [
    {
      id: "clue_cover_breaker",
      title: "Shattered Mantel Clock & Door Latch",
      room_id: fake_alibi_room,
      time_slot: "20:30",
      description: `Dust across the latch of the ${roomById[fake_alibi_room].name} is completely unbroken since 19:45, and the inner bolt was jammed shut—nobody could have been inside at 20:30.`,
      fact_type: "cover_breaker",
      target_suspect_id: culprit_id,
      breaks_memory_id: `mem_${culprit_id}_cover`,
      related_item: null,
    },
    {
      id: "clue_misid_breaker",
      title: "Coatroom Entry Slip",
      room_id: borrow_room,
      time_slot: "20:15",
      description: `An attendant slip at 20:15: "${culprit.name} borrowed ${framed.name}'s ${framed.signature_item} from the ${roomById[borrow_room].name} to step out into the draft."`,
      fact_type: "misid_breaker",
      target_suspect_id: culprit_id,
      breaks_memory_id: `mem_${partial_witness_id}_partial`,
      related_item: framed.signature_item,
    },
    {
      id: "clue_alibi_corroboration",
      title: "Signed Chess Scorecard",
      room_id: alibi_room,
      time_slot: "20:30",
      description: `A time-stamped game ledger in the ${roomById[alibi_room].name} showing moves logged between ${framed.name} and ${corrob.name} continuously from 20:20 to 20:40.`,
      fact_type: "alibi_corroboration",
      target_suspect_id: framed_innocent_id,
      breaks_memory_id: null,
      related_item: null,
    },
    {
      id: "clue_weapon_trace",
      title: `Hidden ${murder_weapon}`,
      room_id: murder_room,
      time_slot: "20:30",
      description: `The ${murder_weapon} tucked behind a curtain in the ${roomById[murder_room].name}, carrying a faint trace matching the ${framed.signature_item}.`,
      fact_type: "weapon_trace",
      target_suspect_id: culprit_id,
      breaks_memory_id: null,
      related_item: framed.signature_item,
    },
    {
      id: "clue_hearsay_origin",
      title: "Hallway Dimmer Log",
      room_id: partial_room,
      time_slot: "20:30",
      description: `The hallway outside the ${roomById[partial_room].name} lost power between 20:25 and 20:35; from that doorway, a witness could spot a silhouette or ${framed.signature_item}, never a face.`,
      fact_type: "alibi_corroboration",
      target_suspect_id: partial_witness_id,
      breaks_memory_id: null,
      related_item: framed.signature_item,
    },
    {
      id: "clue_red_herring",
      title: "Crumpled Debt Receipt",
      room_id: hearsay_room,
      time_slot: "20:00",
      description: `A three-month-old promissory note showing ${corrob.name} once owed the estate a modest sum, already stamped "PAID IN FULL" weeks ago.`,
      fact_type: "red_herring",
      target_suspect_id: corroborator_id,
      breaks_memory_id: null,
      related_item: null,
    },
  ];

  const private_memories: Record<string, MemoryItem[]> = {
    [culprit_id]: [
      {
        id: `mem_${culprit_id}_truth`,
        kind: "DIRECT",
        time_slot: "20:30",
        subject_id: culprit_id,
        room_id: murder_room,
        detail: `[SECRET] You killed the victim in the ${roomById[murder_room].name} at 20:30 using the ${murder_weapon} while wearing ${framed.name}'s ${framed.signature_item}.`,
        confidence: "high",
        is_true: true,
      },
      {
        id: `mem_${culprit_id}_cover`,
        kind: "COVER_STORY",
        time_slot: "20:30",
        subject_id: culprit_id,
        room_id: fake_alibi_room,
        detail: `Rehearsed alibi: claim you were alone in the ${roomById[fake_alibi_room].name} at 20:30 reading quietly.`,
        confidence: "high",
        contradicted_by: "clue_cover_breaker",
        is_true: false,
      },
      {
        id: `mem_${culprit_id}_deflect`,
        kind: "HEARSAY",
        time_slot: "20:45",
        subject_id: framed_innocent_id,
        room_id: murder_room,
        source_id: partial_witness_id,
        detail: `Overheard ${partialW.name} whispering that someone in the ${framed.signature_item} was near the ${roomById[murder_room].name} at 20:30.`,
        confidence: "medium",
        is_true: false,
      },
    ],
    [partial_witness_id]: [
      {
        id: `mem_${partial_witness_id}_self`,
        kind: "DIRECT",
        time_slot: "20:30",
        subject_id: partial_witness_id,
        room_id: partial_room,
        detail: `You were in the ${roomById[partial_room].name} at 20:30 when the hallway lights flickered.`,
        confidence: "high",
        is_true: true,
      },
      {
        id: `mem_${partial_witness_id}_partial`,
        kind: "PARTIAL",
        time_slot: "20:30",
        subject_id: culprit_id,
        assumed_subject_id: framed_innocent_id,
        room_id: murder_room,
        detail: `Through the dim doorway at 20:30, you saw a figure wearing the ${framed.signature_item} slipping out of the ${roomById[murder_room].name}. You did NOT see their face, but assumed it was ${framed.name}.`,
        confidence: "medium",
        contradicted_by: "clue_misid_breaker",
        is_true: true,
      },
    ],
    [hearsay_witness_id]: [
      {
        id: `mem_${hearsay_witness_id}_self`,
        kind: "DIRECT",
        time_slot: "20:30",
        subject_id: hearsay_witness_id,
        room_id: hearsay_room,
        detail: `You were alone in the ${roomById[hearsay_room].name} at 20:30 checking the storm shutters.`,
        confidence: "high",
        is_true: true,
      },
      {
        id: `mem_${hearsay_witness_id}_hearsay`,
        kind: "HEARSAY",
        time_slot: "20:45",
        subject_id: framed_innocent_id,
        room_id: murder_room,
        source_id: partial_witness_id,
        detail: `${partialW.name} told you in the foyer at 20:45 that ${framed.name} was spotted leaving the ${roomById[murder_room].name} at 20:30. You did NOT witness this yourself.`,
        confidence: "low",
        contradicted_by: "clue_misid_breaker",
        is_true: false,
      },
    ],
    [framed_innocent_id]: [
      {
        id: `mem_${framed_innocent_id}_alibi`,
        kind: "DIRECT",
        time_slot: "20:30",
        subject_id: corroborator_id,
        room_id: alibi_room,
        detail: `You were in the ${roomById[alibi_room].name} with ${corrob.name} from 20:20 to 20:40 playing chess.`,
        confidence: "high",
        is_true: true,
      },
      {
        id: `mem_${framed_innocent_id}_missing_item`,
        kind: "DIRECT",
        time_slot: "20:15",
        subject_id: framed_innocent_id,
        room_id: borrow_room,
        detail: `You left your ${framed.signature_item} on a chair in the ${roomById[borrow_room].name} at 20:10 and noticed it missing after 20:45.`,
        confidence: "high",
        is_true: true,
      },
    ],
    [corroborator_id]: [
      {
        id: `mem_${corroborator_id}_alibi`,
        kind: "DIRECT",
        time_slot: "20:30",
        subject_id: framed_innocent_id,
        room_id: alibi_room,
        detail: `You saw ${framed.name} face-to-face in the ${roomById[alibi_room].name} from 20:20 to 20:40 during your chess match.`,
        confidence: "high",
        is_true: true,
      },
      {
        id: `mem_${corroborator_id}_earlier`,
        kind: "DIRECT",
        time_slot: "20:15",
        subject_id: culprit_id,
        room_id: borrow_room,
        detail: `At 20:15 you saw ${culprit.name} lingering near the coat rack in the ${roomById[borrow_room].name}.`,
        confidence: "high",
        is_true: true,
      },
    ],
  };

  const solution_proof = [
    `The Shattered Mantel Clock & Door Latch proves nobody entered the ${roomById[fake_alibi_room].name} at 20:30, breaking ${culprit.name}'s alibi.`,
    `The Coatroom Entry Slip proves ${culprit.name} borrowed ${framed.name}'s ${framed.signature_item} at 20:15, overturning ${partialW.name}'s partial sighting.`,
    `The Signed Chess Scorecard confirms ${framed.name} and ${corrob.name} were together in the ${roomById[alibi_room].name} the entire time.`,
    `The Hidden ${murder_weapon} in the ${roomById[murder_room].name} carries a trace of the borrowed ${framed.signature_item}, sealing ${culprit.name}'s guilt.`,
  ];

  return {
    seed,
    title: pick(TITLES, rng),
    victim: pick(VICTIMS, rng),
    culprit_id,
    framed_innocent_id,
    partial_witness_id,
    hearsay_witness_id,
    corroborator_id,
    murder_weapon,
    murder_room,
    murder_time,
    fake_alibi_room,
    rooms: ROOMS,
    suspects: SUSPECTS,
    clues,
    private_memories,
    solution_proof,
  };
}
