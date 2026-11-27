export type SuspectId = "vex" | "nova" | "knox" | "iris";

export interface LineupSuspect {
  id: SuspectId;
  name: string;
  codename: string;
  color: string;
  glow: string;
  item: string;
}

export const LINEUP_SUSPECTS: LineupSuspect[] = [
  {
    id: "vex",
    name: "VEX",
    codename: "Fixer",
    color: "#f43f5e",
    glow: "rgba(244, 63, 94, 0.38)",
    item: "crimson jacket",
  },
  {
    id: "nova",
    name: "NOVA",
    codename: "Hacker",
    color: "#22d3ee",
    glow: "rgba(34, 211, 238, 0.36)",
    item: "silver visor",
  },
  {
    id: "knox",
    name: "KNOX",
    codename: "Guard",
    color: "#f59e0b",
    glow: "rgba(245, 158, 11, 0.36)",
    item: "brass keycard",
  },
  {
    id: "iris",
    name: "IRIS",
    codename: "Chemist",
    color: "#a78bfa",
    glow: "rgba(167, 139, 250, 0.38)",
    item: "black gloves",
  },
];

export interface InterrogationReply {
  speakerId: SuspectId;
  text: string;
  sweating?: boolean;
  interruption?: {
    speakerId: SuspectId;
    text: string;
    isContradiction: boolean;
    targetSweats?: SuspectId;
  };
}

export interface LineupCase {
  seed: number;
  time: string;
  crimeHeadline: string;
  crimeRoom: string;
  liarId: SuspectId;
  template: "fake_partner" | "empty_room" | "borrowed_item";
  proofLine: string;
  privateFacts: Partial<Record<SuspectId, string>>;
  answer: (suspectId: SuspectId, question: string) => InterrogationReply;
}

const CRIMES = [
  { time: "23:12", headline: "POWER CUT • SAFE EMPTIED IN THE VAULT", crimeRoom: "Vault" },
  { time: "01:04", headline: "BODY FOUND • LAB DOOR SEALED FROM OUTSIDE", crimeRoom: "Lab" },
  { time: "22:47", headline: "ALARM KILLED • SERVER CORE WIPED CLEAN", crimeRoom: "Server Room" },
  { time: "00:19", headline: "SHOT FIRED • PENTHOUSE BALCONY LOCKED", crimeRoom: "Penthouse" },
];

const OTHER_ROOMS = ["Roof", "Lobby", "Garage", "Lounge", "Archive", "Kitchen"];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function byId(id: SuspectId): LineupSuspect {
  return LINEUP_SUSPECTS.find((s) => s.id === id)!;
}

export function generateLineupCase(seed: number): LineupCase {
  const rng = mulberry32(seed);
  const crime = CRIMES[Math.floor(rng() * CRIMES.length)];
  const [liarId, partnerId, buddyId, witnessId] = shuffle(
    LINEUP_SUSPECTS.map((s) => s.id),
    rng
  );
  const rooms = shuffle(OTHER_ROOMS, rng);
  const alibiRoom = rooms[0];
  const fakeRoom = rooms[1];
  const witnessRoom = rooms[2];

  const templates: LineupCase["template"][] = ["fake_partner", "empty_room", "borrowed_item"];
  const template = templates[Math.floor(rng() * templates.length)];

  const liar = byId(liarId);
  const partner = byId(partnerId);
  const buddy = byId(buddyId);
  const witness = byId(witnessId);

  if (template === "fake_partner") {
    // Liar claims they were with Partner in fakeRoom. Partner & Buddy were actually together in alibiRoom.
    // Witness saw someone rushing out of crimeRoom toward fakeRoom.
    const privateFacts: Partial<Record<SuspectId, string>> = {
      [liarId]: `[LIAR] Hit the ${crime.crimeRoom} at ${crime.time}. Claim you were with ${partner.name} in the ${fakeRoom}.`,
      [partnerId]: `[TRUTH] You were in the ${alibiRoom} with ${buddy.name} at ${crime.time}. Never saw ${liar.name}.`,
      [buddyId]: `[TRUTH] You were in the ${alibiRoom} with ${partner.name} at ${crime.time}.`,
      [witnessId]: `[TRUTH] You were in the ${witnessRoom} at ${crime.time} and heard heavy footsteps bolting from the ${crime.crimeRoom}.`,
    };

    return {
      seed,
      time: crime.time,
      crimeHeadline: crime.headline,
      crimeRoom: crime.crimeRoom,
      liarId,
      template,
      proofLine: `${liar.name} claimed to be in the ${fakeRoom} with ${partner.name}—but ${partner.name} and ${buddy.name} were locked together in the ${alibiRoom}.`,
      privateFacts,
      answer(suspectId, rawQ) {
        const q = rawQ.toLowerCase();
        const asksWho = q.includes("who") && (q.includes("ly") || q.includes("did") || q.includes("kill") || q.includes("sus"));

        if (suspectId === liarId) {
          if (asksWho) {
            return {
              speakerId: liarId,
              text: `Look at ${witness.name}—hanging out alone in the ${witnessRoom} with zero alibi.`,
              interruption: {
                speakerId: witnessId,
                text: `Nice try, ${liar.name}. Tell them where YOU were at ${crime.time} then.`,
                isContradiction: false,
              },
            };
          }
          return {
            speakerId: liarId,
            text: `Easy. At ${crime.time} I was in the ${fakeRoom} talking to ${partner.name}. Ask them.`,
            sweating: true,
            interruption: {
              speakerId: partnerId,
              text: `Bullshit. I wasn't anywhere near the ${fakeRoom}—I was in the ${alibiRoom} with ${buddy.name}!`,
              isContradiction: true,
              targetSweats: liarId,
            },
          };
        }

        if (suspectId === partnerId) {
          return {
            speakerId: partnerId,
            text: `I was in the ${alibiRoom} with ${buddy.name} from start to finish. Didn't see ${liar.name} once.`,
            interruption: {
              speakerId: buddyId,
              text: `Confirmed. ${partner.name} never left my sight in the ${alibiRoom}.`,
              isContradiction: false,
            },
          };
        }

        if (suspectId === buddyId) {
          return {
            speakerId: buddyId,
            text: `Me and ${partner.name} were in the ${alibiRoom} at ${crime.time}. Whoever says otherwise is lying.`,
            interruption: {
              speakerId: liarId,
              text: `Relax, maybe I got the room mixed up—nobody's checking clocks in a blackout.`,
              isContradiction: true,
              targetSweats: liarId,
            },
          };
        }

        return {
          speakerId: witnessId,
          text: `I was alone in the ${witnessRoom}, yeah—and at ${crime.time} I heard someone sprint out of the ${crime.crimeRoom} toward the ${fakeRoom}.`,
          interruption: {
            speakerId: liarId,
            text: `Convenient story when nobody can vouch for you, ${witness.name}.`,
            isContradiction: false,
          },
        };
      },
    };
  }

  if (template === "empty_room") {
    // Liar claims they were alone in fakeRoom. Witness physically checked fakeRoom at crime.time and it was empty!
    const privateFacts: Partial<Record<SuspectId, string>> = {
      [liarId]: `[LIAR] Hit the ${crime.crimeRoom} at ${crime.time}. Claim you were alone in the ${fakeRoom}.`,
      [witnessId]: `[TRUTH] You walked straight through the ${fakeRoom} at ${crime.time}—it was completely empty.`,
      [partnerId]: `[TRUTH] You were in the ${alibiRoom} with ${buddy.name} at ${crime.time}.`,
      [buddyId]: `[TRUTH] You were in the ${alibiRoom} with ${partner.name} at ${crime.time}.`,
    };

    return {
      seed,
      time: crime.time,
      crimeHeadline: crime.headline,
      crimeRoom: crime.crimeRoom,
      liarId,
      template,
      proofLine: `${liar.name} swore they were in the ${fakeRoom} at ${crime.time}, but ${witness.name} walked through it right then and it was dead empty.`,
      privateFacts,
      answer(suspectId, rawQ) {
        const q = rawQ.toLowerCase();
        const asksWho = q.includes("who") && (q.includes("ly") || q.includes("did") || q.includes("kill") || q.includes("sus"));

        if (suspectId === liarId) {
          if (asksWho) {
            return {
              speakerId: liarId,
              text: `${partner.name} and ${buddy.name} are covering for each other—way too rehearsed.`,
              interruption: {
                speakerId: partnerId,
                text: `We have an alibi. You're the one dodging where you were at ${crime.time}.`,
                isContradiction: false,
              },
            };
          }
          return {
            speakerId: liarId,
            text: `I was alone in the ${fakeRoom} at ${crime.time} waiting out the blackout. Check the cameras.`,
            sweating: true,
            interruption: {
              speakerId: witnessId,
              text: `Stop lying! I walked straight through the ${fakeRoom} at ${crime.time}—it was dead empty.`,
              isContradiction: true,
              targetSweats: liarId,
            },
          };
        }

        if (suspectId === witnessId) {
          return {
            speakerId: witnessId,
            text: `I cut through the ${fakeRoom} at ${crime.time}. Not a single soul was in there.`,
            interruption: {
              speakerId: liarId,
              text: `You must've walked past before I got there—stop pinning this on me!`,
              isContradiction: true,
              targetSweats: liarId,
            },
          };
        }

        if (suspectId === partnerId) {
          return {
            speakerId: partnerId,
            text: `I was in the ${alibiRoom} with ${buddy.name} when it happened. Ask ${witness.name} who wasn't where they claim.`,
            interruption: {
              speakerId: buddyId,
              text: `Yep. ${partner.name} was right beside me in the ${alibiRoom}.`,
              isContradiction: false,
            },
          };
        }

        return {
          speakerId: buddyId,
          text: `Stuck in the ${alibiRoom} with ${partner.name} at ${crime.time}. Neither of us went near the ${crime.crimeRoom}.`,
        };
      },
    };
  }

  // Template 3: borrowed_item (the signature ClueSLM epistemic twist—super fast & punchy!)
  // Witness saw someone in Partner's signature item leave crimeRoom (PARTIAL sighting—no face!).
  // Partner was with Buddy AND says Liar borrowed their item 5 minutes before!
  const privateFacts: Partial<Record<SuspectId, string>> = {
    [liarId]: `[LIAR] Borrowed ${partner.name}'s ${partner.item} to frame them in the ${crime.crimeRoom} at ${crime.time}. Claim you were in the ${fakeRoom}.`,
    [witnessId]: `[PARTIAL] Saw a figure in a ${partner.item} bolt from the ${crime.crimeRoom} at ${crime.time}. Did NOT see their face.`,
    [partnerId]: `[TRUTH] You were in the ${alibiRoom} with ${buddy.name}—and ${liar.name} borrowed your ${partner.item} at 5 minutes before ${crime.time}!`,
    [buddyId]: `[TRUTH] You were with ${partner.name} in the ${alibiRoom} at ${crime.time}—and ${partner.name} wasn't even wearing their ${partner.item}.`,
  };

  return {
    seed,
    time: crime.time,
    crimeHeadline: crime.headline,
    crimeRoom: crime.crimeRoom,
    liarId,
    template,
    proofLine: `${witness.name} only saw a ${partner.item} in the dark—and ${liar.name} had borrowed it from ${partner.name} right before ${crime.time}.`,
    privateFacts,
    answer(suspectId, rawQ) {
      const q = rawQ.toLowerCase();
      const asksFace = q.includes("face") || q.includes("sure") || q.includes("saw");

      if (suspectId === witnessId) {
        return {
          speakerId: witnessId,
          text: asksFace
            ? `Honestly? I didn't see their face—just a ${partner.item} darting out of the ${crime.crimeRoom} at ${crime.time}.`
            : `I saw someone in a ${partner.item} slip out of the ${crime.crimeRoom} at ${crime.time}. Looked like ${partner.name} from behind.`,
          interruption: {
            speakerId: partnerId,
            text: `Wait—I wasn't wearing my ${partner.item}! ${liar.name} borrowed it five minutes earlier!`,
            isContradiction: true,
            targetSweats: liarId,
          },
        };
      }

      if (suspectId === partnerId) {
        return {
          speakerId: partnerId,
          text: `I was in the ${alibiRoom} with ${buddy.name}. And for the record, ${liar.name} borrowed my ${partner.item} right before ${crime.time}.`,
          interruption: {
            speakerId: liarId,
            text: `I dropped that ${partner.item} on a chair right away—don't drag me into this!`,
            isContradiction: true,
            targetSweats: liarId,
          },
        };
      }

      if (suspectId === buddyId) {
        return {
          speakerId: buddyId,
          text: `${partner.name} was with me in the ${alibiRoom} at ${crime.time}—and they definitely didn't have their ${partner.item} on.`,
          interruption: {
            speakerId: witnessId,
            text: `Hold on... then the person I saw leaving the ${crime.crimeRoom} wasn't ${partner.name}.`,
            isContradiction: false,
          },
        };
      }

      return {
        speakerId: liarId,
        text: `I was chilling in the ${fakeRoom} at ${crime.time}. Ask ${witness.name}—they literally saw ${partner.name}'s ${partner.item} at the ${crime.crimeRoom}!`,
        sweating: true,
        interruption: {
          speakerId: partnerId,
          text: `Because YOU borrowed my ${partner.item} five minutes before ${crime.time}, ${liar.name}!`,
          isContradiction: true,
          targetSweats: liarId,
        },
      };
    },
  };
}
