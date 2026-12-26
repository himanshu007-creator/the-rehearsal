/**
 * The fallback script library.
 *
 * An LLM normally writes the run. This file is what happens when it doesn't:
 * rate limit, bad JSON, no key, no network, or a demo laptop on conference
 * wifi. It is therefore not a stub — it is a second, slower author, and it has
 * to return a script good enough that nobody in the room can tell which one
 * they got.
 *
 * Everything here is hand-written prose per category rather than templated from
 * the goal, because a template reads like a template and the one thing this
 * product cannot survive is sounding generated. The cost is a long file. That
 * is the right trade: it is prose, not logic, and it never needs debugging.
 */

import {
  ARCHETYPES,
  PARK_DAYS,
  RUN_DAYS,
  type Archetype,
  type Chips,
  type Obstacle,
  type Option,
  type Script,
  type Tactic,
} from "@/lib/types";

/**
 * The eight shapes a thirty-day goal tends to take. `craft` doubles as the
 * catch-all: its prose is written about "the practice" and "the hour", which is
 * the most goal-agnostic frame of the eight, so an unclassifiable sentence lands
 * somewhere that still reads as written-for-you.
 */
type Category =
  | "fitness"
  | "sleep"
  | "screen-time"
  | "study"
  | "money"
  | "food"
  | "relationships"
  | "craft";

/**
 * Which tactic each option slot carries. Identical across every category on
 * purpose: the archetype decides what the real choices are, not the subject
 * matter. Day 4 and day 12 are both "dodge it / shrink it / move it", because a
 * collision and a broken context genuinely offer the same three exits. Day 23 is
 * a different trio because the day after your first miss is a different problem
 * — the tempting wrong answer there is not dodging, it is the clean restart.
 */
const TACTIC_SLOTS: Record<Archetype, [Tactic, Tactic, Tactic]> = {
  collision: ["avoidance", "floor", "re-anchor"],
  "context-break": ["avoidance", "floor", "re-anchor"],
  "first-miss": ["fresh-start", "floor", "renegotiate"],
};

/** Day 1 is a Monday, so the weekends land where a reader expects them. */
const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

interface Written {
  /** Second person, one or two sentences. */
  prose: string;
  /** In TACTIC_SLOTS order. Keys "a" / "b" / "c" are assigned from position. */
  labels: [string, string, string];
}

interface Entry {
  /** The trigger half of the second draft. */
  cue: string;
  /** The minimum half of the second draft — what a bad day still counts as. */
  floor: string;
  /** Used only when the goal sentence is empty or unparseable. */
  predicate: string;
  obstacles: Record<Archetype, Written>;
  /**
   * Thirty beats, one per day, without the "Day n. Weekday." prefix — that gets
   * prepended so the numbering can never drift out of step with the array.
   *
   * Two beats are load-bearing: index 21 (day 22) is the miss, and index 22
   * (day 23) is the morning after it. The day-23 obstacle only lands if the
   * texture before it actually shows the miss happening.
   */
  beats: string[];
}

// ---------------------------------------------------------------------------
// The library
// ---------------------------------------------------------------------------

const LIBRARY: Record<Category, Entry> = {
  fitness: {
    cue: "After you put your shoes on in the morning",
    floor: "even if it is only ten minutes",
    predicate: "train",
    obstacles: {
      collision: {
        prose:
          "A review gets moved onto your gym hour, and it is the kind of meeting you do not move. The bag is already packed and in the car.",
        labels: [
          "Skip it. One session out of thirty is nothing.",
          "Ten minutes after the meeting. Just the warm-up.",
          "Move it to 6am tomorrow and keep it there.",
        ],
      },
      "context-break": {
        prose:
          "You are away for five days. No gym, no equipment, and a room with about two square metres of clear floor in it.",
        labels: [
          "Pause the whole thing until you are home.",
          "Nine minutes of bodyweight in the room. Every day.",
          "Shoes on at seven, wherever you wake up.",
        ],
      },
      "first-miss": {
        prose:
          "You did not go yesterday — the first miss in three weeks. One missed day costs almost nothing. It is two in a row that bites.",
        labels: [
          "Reset properly. Clean week, starting Monday.",
          "Go today. Short and bad is fine.",
          "Four days a week, not six. Make the plan true.",
        ],
      },
    },
    beats: [
      "You went. It was fine. Everything is easy on day one.",
      "Legs heavy. You went anyway and left early.",
      "Nothing hurt today, which felt like cheating.",
      "A meeting is moving onto your gym hour.",
      "Rain. You did the stairs in your building instead.",
      "No alarm, and you still went.",
      "Rest day. You keep checking whether it counts.",
      "Week two. The novelty is gone, the shoes are by the door.",
      "Shoulders sore in a way you decide to like.",
      "You did it at six and told two people about it.",
      "Fine. Unremarkable. Which is what working looks like.",
      "You are packing a bag. There is no gym where you are going.",
      "Hotel corridor, bodyweight, nine minutes. It counted.",
      "You walked instead and called it maintenance.",
      "Halfway. You feel it in your knees, not your motivation.",
      "Back at your own gym. The machines remember nothing.",
      "You added weight. Small. You noticed anyway.",
      "A long day. You went at nine at night.",
      "You almost skipped, and then did not.",
      "Two friends, one of them faster than you.",
      "Rest. Legitimate this time.",
      "You meant to go. You did not go.",
      "First miss behind you. Today is the one that decides.",
      "Back in. Shorter, worse, still a session.",
      "Routine, nearly boring.",
      "Your body asks for it before your calendar does.",
      "You went early and had the place to yourself.",
      "Walked. Stretched. Did not count the day.",
      "Day twenty-nine. You stopped checking the counter.",
      "Thirty days. The bag has a spot by the door now.",
    ],
  },

  sleep: {
    cue: "When the half-ten alarm goes off",
    floor: "even if it is only the phone going on the shelf",
    predicate: "be off your phone and in bed",
    obstacles: {
      collision: {
        prose:
          "A call with people three timezones away is set for ten at night, half an hour before lights out. You cannot move theirs and they cannot move yours.",
        labels: [
          "Take the call in bed. Deal with the rest later.",
          "Phone on the shelf the second it ends. Lights off by half eleven.",
          "Wind-down moves to straight after the call, every night this week.",
        ],
      },
      "context-break": {
        prose:
          "You have guests for a week. Your room is where everyone sits, and the lights go off when the house decides, not when you do.",
        labels: [
          "Give up on the bedtime until the house is yours again.",
          "Phone out of the room at the same hour, however late the house is.",
          "Anchor it to the last person leaving the kitchen, not the clock.",
        ],
      },
      "first-miss": {
        prose:
          "You were on your phone until one last night — the first slip in three weeks. One bad night barely registers. It is the second consecutive one that rebuilds the old habit.",
        labels: [
          "Write off this week. Restart the routine Monday.",
          "Tonight, phone across the room. That is all.",
          "Make it half eleven, not half ten. Something you will actually hit.",
        ],
      },
    },
    beats: [
      "Lights out at eleven. You lay there, proud and awake.",
      "Phone on the shelf. You reached for it twice.",
      "Asleep by midnight. A win you would rather not round down.",
      "A late call is being booked into your wind-down hour.",
      "You woke before the alarm and distrusted it.",
      "You stayed up. It was worth it.",
      "Reset night. In bed early, mind loud.",
      "Week two. The eleven o'clock feeling arrives on schedule.",
      "Charger in the hallway. It helped more than it should.",
      "One scroll, forty minutes. You know exactly how it happened.",
      "Asleep fast. You do not know why and would like to.",
      "Guests arriving. Your room is the living room now.",
      "Slept badly, woke early, did not make it worse.",
      "A nap you will pay for tonight.",
      "Halfway. The dark feels less like waiting.",
      "Up at six without resentment. That is new.",
      "Something at work followed you into bed.",
      "You read instead of scrolled. Paper, no backlight.",
      "Late, but you chose it.",
      "Woke at eight anyway. Annoying. Good.",
      "In bed by eleven. No negotiation.",
      "Midnight came and went with the phone in your hand.",
      "Short night behind you. Tonight is the one that counts.",
      "Phone across the room again. Grudgingly.",
      "Asleep by twenty past. Close enough.",
      "You went to bed before the house did.",
      "Out late, back late, no guilt budget spent.",
      "Early. Dull. Correct.",
      "You stopped setting the wind-down alarm. You did not need it.",
      "Thirty nights. Bed is for sleeping, mostly.",
    ],
  },

  "screen-time": {
    cue: "After dinner, when the phone goes in the drawer",
    floor: "even if it is only the hour before bed",
    predicate: "stay off it",
    obstacles: {
      collision: {
        prose:
          "A group chat you genuinely need goes off during the one phone-free hour you protect. Twenty-two messages, and your name in three of them.",
        labels: [
          "Pick it up and stay in it. The hour is gone anyway.",
          "One reply, then the phone goes back in the drawer.",
          "Move the phone-free hour to after dinner, permanently.",
        ],
      },
      "context-break": {
        prose:
          "You are travelling. The phone is the ticket, the map, the translator, and the only thing to do in a queue.",
        labels: [
          "Suspend the rule for the trip. It does not apply here.",
          "No phone in bed. Everything else is allowed this week.",
          "New rule for the week: phone for tools, not for feeds.",
        ],
      },
      "first-miss": {
        prose:
          "You scrolled in bed until one last night, for the first time in three weeks. One night undoes nothing measurable. Two consecutive ones reinstall the habit.",
        labels: [
          "Do a clean reset. New week, new rules, Monday.",
          "Tonight the phone charges in the hallway. Nothing else changes.",
          "Allow fifteen minutes in bed, on purpose, and hold the rest.",
        ],
      },
    },
    beats: [
      "Phone in a drawer after eight. You checked the drawer.",
      "Four unlocks before noon. Yesterday it was fourteen.",
      "You deleted one app and felt briefly heroic.",
      "A group chat is going off inside your protected hour.",
      "You answered nothing for two hours and nothing broke.",
      "The phone won, from ten until one.",
      "Walked without it. Took a while to stop patting your pocket.",
      "Week two. The reaching is a reflex, not a decision.",
      "Notifications off for everything but calls.",
      "You picked it up to check the time and lost twenty minutes.",
      "A whole evening with it face-down across the room.",
      "Travel day. The phone is the map, the ticket and the clock.",
      "Airport. You used it for exactly what you needed.",
      "Back home, and the old habit is waiting at the door.",
      "Halfway. Screen time down a third. You checked, on your phone.",
      "Someone sent something urgent. It was not.",
      "You read a book for an hour. It was hard for ten minutes.",
      "Drawer by eight without a reminder.",
      "Scrolled in bed. Knew it. Did it.",
      "Out with people, phone untouched for three hours.",
      "The Sunday dread scroll. You stopped at fifteen minutes.",
      "In bed, lights off, phone on. Until one.",
      "One bad night behind you. Tonight sets the pattern.",
      "Drawer. Eight o'clock. No ceremony.",
      "You noticed boredom and let it stay.",
      "Phone for music, nothing else.",
      "A long scroll you chose on purpose.",
      "The pocket-pat is gone.",
      "Four unlocks before noon again. It is just true now.",
      "Thirty days. The drawer is where it lives.",
    ],
  },

  study: {
    cue: "After you close your laptop for the day",
    floor: "even if it is only twenty minutes",
    predicate: "sit down with it",
    obstacles: {
      collision: {
        prose:
          "A submission you had forgotten is due tomorrow, and it takes exactly the hour you study in. It is not optional and it is not interesting.",
        labels: [
          "Drop today's block. The submission is the priority.",
          "Twenty minutes first, then the submission.",
          "Study moves to the first hour of the morning, from now on.",
        ],
      },
      "context-break": {
        prose:
          "You are at your parents' for the week. No desk, no door that closes, and somebody in every room.",
        labels: [
          "Nothing this week. You will pick it up when you are back.",
          "Thirty minutes at the kitchen table, headphones on.",
          "Anchor it to right after breakfast, before the house wakes up.",
        ],
      },
      "first-miss": {
        prose:
          "You skipped yesterday — the first skip in three weeks. A single missed day leaves the habit curve essentially untouched. A second one in a row does not.",
        labels: [
          "Reset the streak properly. Start again Monday.",
          "Twenty minutes today. Any chapter, any quality.",
          "Five days a week instead of seven. Write it down.",
        ],
      },
    },
    beats: [
      "Forty minutes, one chapter, no music. It worked.",
      "You sat down and reread the same page twice.",
      "Hard, then suddenly not. You stayed past the timer.",
      "A deadline for something else is landing on your study block.",
      "Twenty minutes in the gap before dinner. Counted.",
      "Library. Three hours and a headache.",
      "Day off. You thought about it, which is not the same.",
      "Week two. The chair is familiar and the work is not.",
      "You found a gap you did not know you had.",
      "Phone in another room. The hour got longer and better.",
      "Notes that will make sense to you in March.",
      "You are at your parents' for the week. No desk, no door.",
      "Kitchen table, headphones, thirty minutes between things.",
      "You read without taking notes and let that count.",
      "Halfway. The backlog is smaller and still there.",
      "Back at your desk. It felt bigger than it was.",
      "You explained it out loud to nobody and understood it.",
      "Tired. Did twenty minutes. Did not do more.",
      "Finished early, left the page marked.",
      "Two hours, then a real break.",
      "Nothing. Planned nothing.",
      "The block came and you let it pass.",
      "One skipped day behind you. Today is the hinge.",
      "Back at the table. Worse session, correct decision.",
      "The hour went by without being watched.",
      "You stopped needing the timer to start.",
      "Library again. Someone recognised you.",
      "Light review. Twenty minutes.",
      "Day twenty-nine. You know where you left off without checking.",
      "Thirty days. The chair means work now.",
    ],
  },

  money: {
    cue: "Before you sleep, with the day's receipts open",
    floor: "even if it is only one number",
    predicate: "keep track of it",
    obstacles: {
      collision: {
        prose:
          "A close friend's birthday dinner is on Saturday and it will cost about a third of what you capped the week at. Not going has its own kind of price.",
        labels: [
          "Go, spend, do not log it. This week does not count.",
          "Go, and log it the same night — over cap and honest.",
          "Move the cap to monthly and keep the logging daily.",
        ],
      },
      "context-break": {
        prose:
          "You are travelling for a week. Every meal is bought, nothing is cooked, and the categories you built do not fit anything you are spending on.",
        labels: [
          "Stop tracking until you are home. It is all noise.",
          "One number a day, written in a note. Nothing more.",
          "Set a trip budget tonight and log against it daily.",
        ],
      },
      "first-miss": {
        prose:
          "You did not log yesterday — the first gap in three weeks. One missing day is recoverable and barely matters. Two in a row is how tracking quietly dies.",
        labels: [
          "Start the sheet clean from the first of next month.",
          "Reconstruct yesterday from your texts and move on.",
          "Log weekly, not daily. A sheet you keep beats one you abandon.",
        ],
      },
    },
    beats: [
      "You logged every rupee. Four minutes, and it stung.",
      "Two coffees, written down. Still two coffees.",
      "You moved the transfer to the first of the month.",
      "A friend's dinner is landing in the week you capped.",
      "You cooked and told nobody it was a budget decision.",
      "A spend you planned, enjoyed and recorded.",
      "You read the statement properly for once.",
      "Week two. The logging is boring, which is a good sign.",
      "One subscription cancelled. Twelve minutes, three hundred a month.",
      "You wanted something and waited a day. Then did not want it.",
      "Numbers added up on the first try.",
      "Travel week. Every meal is bought and nothing is cooked.",
      "You set a daily cap for the trip and mostly kept it.",
      "Back, and the card statement is a story.",
      "Halfway. The number is smaller than last month's number.",
      "A bill you forgot. It fits, barely.",
      "You said no to something and it was awkward for nine seconds.",
      "Groceries, list, no detour down the snack aisle.",
      "Spent on purpose.",
      "Over by four hundred. Logged it anyway.",
      "Transferred before spending, not after.",
      "You bought things and did not write them down.",
      "One unlogged day behind you. Today decides whether it becomes a habit.",
      "You reconstructed yesterday from the texts. Close enough.",
      "Four minutes. No sting.",
      "You checked the balance without bracing first.",
      "A planned spend, no guilt attached.",
      "The sheet is current and quietly honest.",
      "Day twenty-nine. You know the number without opening the app.",
      "Thirty days. The money still goes somewhere — but you chose where.",
    ],
  },

  food: {
    cue: "When you get home, before you sit down",
    floor: "even if it is only eggs",
    predicate: "cook something",
    obstacles: {
      collision: {
        prose:
          "A team lunch gets booked on the day you had planned to cook, and the food in your fridge has two days left in it.",
        labels: [
          "Go to the lunch and order in tonight. Write the week off.",
          "Go, and still cook tonight. Eggs if that is all there is.",
          "Cooking moves to the evenings you are definitely home. Pick them now.",
        ],
      },
      "context-break": {
        prose:
          "You are travelling. Every meal is a platform, a menu or whatever is open, and there is no kitchen anywhere in the week.",
        labels: [
          "Eat whatever is there. The plan resumes when you are home.",
          "One decent thing a day. Fruit counts. That is the floor.",
          "Breakfast becomes the meal you control, wherever you are.",
        ],
      },
      "first-miss": {
        prose:
          "You ordered in twice yesterday and the food you had planned is still in the fridge. First slip in three weeks. One day changes almost nothing; two in a row changes the default.",
        labels: [
          "Reset the whole plan. Shop Sunday, start Monday.",
          "Cook something from the freezer tonight. Low effort counts.",
          "Four nights a week, not seven. Make the plan match the week.",
        ],
      },
    },
    beats: [
      "You cooked. It took longer than ordering and cost less.",
      "Lunch packed the night before. Smug all morning.",
      "You ate badly at four and well at eight.",
      "A team lunch is landing on the day you planned to cook.",
      "Eggs and whatever was left. It counted.",
      "You shopped with a list and used most of it.",
      "Cooked twice, ate three times.",
      "Week two. The fridge is organised and so, briefly, are you.",
      "You wanted to order and ate what was there instead.",
      "A real breakfast. You had forgotten it changes the day.",
      "Nothing notable. The best kind of food day.",
      "Travelling. Every meal is a station platform or a menu.",
      "You found fruit in an airport and treated it as a victory.",
      "Home, empty fridge, one shop away from fine.",
      "Halfway. You are cooking four nights a week without planning to.",
      "Late meeting, late dinner, decent dinner.",
      "You ate standing up and noticed that you did.",
      "Dal and rice. Twenty minutes. No complaints.",
      "Ordered in, enjoyed it, no accounting.",
      "Cooked for someone else, which is easier.",
      "Prep for the week. Forty minutes, music on.",
      "You ordered twice and skipped the meal you had planned.",
      "One off day behind you. Today is where it turns.",
      "Something simple from the freezer. Still cooking.",
      "You ate at a table.",
      "The shop list writes itself now.",
      "Went out, and it felt like a choice.",
      "Cooked, ate, cleaned, did not think about it.",
      "Day twenty-nine. The fridge has a shape.",
      "Thirty days. You cook. It is not an event any more.",
    ],
  },

  relationships: {
    cue: "After you eat, before the evening gets away",
    floor: "even if it is only a two-minute voice note",
    predicate: "reach out",
    obstacles: {
      collision: {
        prose:
          "Work runs two hours long on the evening you had kept for them, and by the time you are free it is late where they are.",
        labels: [
          "Leave it. They will understand — and they will.",
          "A two-minute voice note before you sleep.",
          "Move it to Sunday morning and keep it there every week.",
        ],
      },
      "context-break": {
        prose:
          "They are travelling, and the hour that used to work for both of you is the middle of their night for the next ten days.",
        labels: [
          "Wait until they are back and life is normal again.",
          "Voice notes, whenever. No live call needed.",
          "Find the one overlapping hour and book it for the whole trip.",
        ],
      },
      "first-miss": {
        prose:
          "You meant to call yesterday and did not — the first miss in three weeks. One skipped day has no measurable effect. The second consecutive one is where staying in touch stops being a habit.",
        labels: [
          "Leave it until the weekend and do it properly.",
          "Call today. Five minutes is a call.",
          "Twice a week instead of daily. Something you will keep.",
        ],
      },
    },
    beats: [
      "You called. Eleven minutes. Both of you surprised.",
      "You texted first, for once.",
      "Nothing today, and you felt the gap.",
      "Work is running late on the evening you kept for them.",
      "A two-minute voice note instead of nothing.",
      "A long call, no agenda.",
      "You asked a real question and listened to the answer.",
      "Week two. You stopped drafting the message before sending it.",
      "You remembered something they said and asked about it.",
      "A call you nearly cancelled and are glad you did not.",
      "Easy. Short. Fine.",
      "They are travelling. The time difference eats your usual hour.",
      "You left a voice note at a stupid hour. They replied at another.",
      "Caught up properly. Forty minutes.",
      "Halfway. The silence between calls is shorter.",
      "You said the thing you had been circling.",
      "They called you first. That is the whole entry.",
      "Short, warm, unremarkable.",
      "You forgot, and remembered at midnight.",
      "You met in person. It was different, and better.",
      "A photo instead of a sentence. It worked.",
      "You meant to call and did not, and knew it.",
      "One missed day behind you. Today sets what this is.",
      "A short call. Apologised for nothing.",
      "You reached out before you were asked to.",
      "The reaching out stopped needing a reason.",
      "Three people, one evening, no phone.",
      "Checked in on someone you had not thought about in months.",
      "Day twenty-nine. The habit has their voice in it now.",
      "Thirty days. You are in touch. Plainly.",
    ],
  },

  craft: {
    cue: "After your first coffee, before you open anything else",
    floor: "even if it is only fifteen minutes",
    predicate: "do the work",
    obstacles: {
      collision: {
        prose:
          "Something genuinely urgent lands on the hour you keep for this. It will take the whole hour and it cannot wait until tomorrow.",
        labels: [
          "Skip today. The work will still be there.",
          "Ten minutes before you start the urgent thing.",
          "Move the hour to first thing tomorrow, and leave it there.",
        ],
      },
      "context-break": {
        prose:
          "You are away from your desk, your tools and the room where this happens, for the better part of a week.",
        labels: [
          "Pause it. Pick it up when you are back at your desk.",
          "Fifteen minutes a day with whatever you have on you.",
          "Re-anchor it to the first coffee of the day, anywhere.",
        ],
      },
      "first-miss": {
        prose:
          "The hour came yesterday and you spent it elsewhere — the first time in three weeks. One empty day leaves the habit almost intact. Two consecutive ones are the real break.",
        labels: [
          "Draw a line. Clean start on Monday.",
          "Fifteen minutes today, however bad.",
          "Four days a week, not every day. Make the promise true.",
        ],
      },
    },
    beats: [
      "Twenty-five minutes. Bad work, but work.",
      "You sat down before deciding whether you wanted to.",
      "It went somewhere. You stopped while it still had somewhere to go.",
      "Something urgent is landing on the hour you kept for this.",
      "Ten minutes in a gap. Ten minutes is not zero.",
      "A long session. You lost track of time once.",
      "Did not touch it. Thought about it twice.",
      "Week two. The warm-up is shorter.",
      "You threw out yesterday's and were glad to have had it.",
      "Early morning, before anyone needed anything.",
      "Dull, steady, forward.",
      "You are away from your desk, your tools and your room.",
      "Notes on a phone, on a train. Not the same. Still the practice.",
      "Back. The work waited, as it does.",
      "Halfway. There is a body of it now, not just an intention.",
      "Something clicked that you had been forcing for a week.",
      "You stopped early and did not negotiate about it.",
      "Tired. The minimum version. Done.",
      "A good hour. Rare, and noted.",
      "You showed someone. It survived being seen.",
      "Rest, deliberately.",
      "The hour came. You spent it elsewhere.",
      "One empty day behind you. Today is the one that matters.",
      "Fifteen minutes, badly. The chain is intact.",
      "Back to normal length.",
      "You stopped announcing it and just did it.",
      "A long one. It went well enough to continue.",
      "Light. Reading rather than making.",
      "Day twenty-nine. You do not bargain with the start any more.",
      "Thirty days. There is a thing here that was not here before.",
    ],
  },
};

// ---------------------------------------------------------------------------
// Classification
// ---------------------------------------------------------------------------

/**
 * Keyword sets, tested in the order declared below — the first hit wins.
 *
 * Order is doing real work here. `screen-time` goes first because a sentence
 * like "stop checking Slack in bed" names both a device and a bed, and the
 * device is the actual subject. `craft` is last and also the default, so it
 * never needs to match anything.
 */
const KEYWORDS: [Category, string[]][] = [
  [
    "screen-time",
    [
      "phone", "screen", "scroll", "scrolling", "doomscroll", "instagram",
      "insta", "twitter", "tiktok", "reddit", "youtube", "netflix", "slack",
      "whatsapp", "social media", "notifications", "doom", "feed", "feeds",
      "binge", "tv", "online", "internet",
    ],
  ],
  [
    "sleep",
    [
      // "asleep" is listed separately because the word boundaries that stop
      // "fit" matching inside "profit" also stop "sleep" matching inside
      // "asleep" — and "be asleep by eleven" is how people actually say this.
      "sleep", "asleep", "sleeping", "bed", "bedtime", "lights out", "wake",
      "waking", "awake", "insomnia", "nap", "snooze", "rested", "early night",
      "early riser", "night owl",
    ],
  ],
  [
    "fitness",
    [
      "gym", "run", "running", "jog", "workout", "work out", "exercise",
      "train", "training", "lift", "lifting", "weights", "walk", "walking",
      "steps", "yoga", "swim", "cycle", "cycling", "cardio", "fit", "fitter",
      "fitness", "pushups", "push-ups", "marathon", "5k", "10k", "stretch",
    ],
  ],
  [
    "food",
    [
      "eat", "eating", "food", "cook", "cooking", "meal", "meals", "diet",
      "sugar", "junk", "snack", "snacking", "breakfast", "lunch", "dinner",
      "protein", "water", "hydrate", "alcohol", "drinking", "smoke", "smoking",
      "cigarette", "vape", "coffee", "caffeine", "takeout", "order in",
    ],
  ],
  [
    "money",
    [
      "money", "spend", "spending", "save", "saving", "savings", "budget",
      "expense", "expenses", "invest", "investing", "debt", "loan", "emi",
      "rupees", "rupee", "dollars", "subscription", "subscriptions",
      "shopping", "overspend", "credit card",
    ],
  ],
  [
    "study",
    [
      "study", "studying", "read", "reading", "book", "books", "learn",
      "learning", "revise", "revision", "exam", "exams", "course", "class",
      "lecture", "leetcode", "dsa", "gre", "gate", "upsc", "notes",
      "homework", "assignment", "syllabus", "semester",
    ],
  ],
  [
    "relationships",
    [
      "call", "calling", "mother", "mom", "mum", "dad", "father", "parents",
      "family", "friend", "friends", "wife", "husband", "partner",
      "girlfriend", "boyfriend", "in touch", "text back", "reply", "lonely",
      "people",
    ],
  ],
  [
    "craft",
    [
      "write", "writing", "journal", "journaling", "guitar", "piano", "music",
      "draw", "drawing", "paint", "painting", "code", "coding", "build",
      "project", "practice", "practise", "craft", "art", "blog", "meditate",
      "meditation", "sing", "language", "duolingo", "side project",
    ],
  ],
];

/** Pre-compiled, because this runs on every fallback and regexes are not free. */
const MATCHERS: [Category, RegExp][] = KEYWORDS.map(([category, words]) => [
  category,
  // Word boundaries, so "cardio" does not match inside another word and
  // "ordering" does not quietly become "order in".
  new RegExp(`\\b(${words.map(escape).join("|")})\\b`, "i"),
]);

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function classify(goal: string): Category {
  for (const [category, matcher] of MATCHERS) {
    if (matcher.test(goal ?? "")) return category;
  }
  // See the note on `craft`: it is the catch-all, not a failure case.
  return "craft";
}

// ---------------------------------------------------------------------------
// Chips
// ---------------------------------------------------------------------------

/**
 * What already eats this person's time, appended to the day-4 collision. A
 * collision is defined by what collides with it, so this is where a chip earns
 * its place; anywhere else it would be decoration.
 */
const EATS_TINT: Record<NonNullable<Chips["eats"]>, string> = {
  commute: "The commute has already taken its cut of today.",
  shifts: "Your shift does not care which day of the plan it is.",
  placements: "Placement season does not pause for a thirty-day plan.",
  caregiving: "Someone else's needs arrived first, the way they do.",
  nothing: "",
};

/**
 * Where this person lives, appended to the day-12 context break. Habits are
 * context-bound, and for most people the binding context is the house.
 */
const HOME_TINT: Record<NonNullable<Chips["home"]>, string> = {
  family: "In a full house, the room is never only yours.",
  alone: "Nobody else will notice either way, which is its own problem.",
  hostel: "A shared room makes a private routine a public one.",
  pg: "A rented room and a shared kitchen set most of the terms.",
};

function tint(archetype: Archetype, chips?: Chips): string {
  if (!chips) return "";
  if (archetype === "collision" && chips.eats) return EATS_TINT[chips.eats] ?? "";
  if (archetype === "context-break" && chips.home) return HOME_TINT[chips.home] ?? "";
  return "";
}

// ---------------------------------------------------------------------------
// The second draft
// ---------------------------------------------------------------------------

/**
 * Goal sentences almost always open by announcing that they are a goal. The
 * announcement is the part with no information in it, so it comes off before we
 * bolt a cue onto the front.
 */
const PREAMBLE =
  /^\s*(i\s+(really\s+)?(just\s+)?(want|need|have|wish|would like|'d like|hope|plan|intend|am going|'m going|will|should|must|aim)\s*(to|and)?\s*|my goal is( to)?\s*|trying to\s*|want to\s*|goal:\s*)/i;

/** The goal with the announcement stripped and the full stop taken off. */
function predicateOf(goal: string, entry: Entry): string {
  const bare = (goal ?? "")
    .trim()
    .replace(PREAMBLE, "")
    .replace(/[.!]+\s*$/, "")
    .trim();
  if (!bare) return entry.predicate;
  // ponytail: lowercasing only the first character is wrong for a sentence that
  // opens on a proper noun ("Slack every evening" -> "slack every evening").
  // Fixing it properly needs a name list; the LLM path already handles this and
  // this is the fallback, so it stays a known rough edge rather than a feature.
  return bare[0].toLowerCase() + bare.slice(1);
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * A complete, valid Script for any goal sentence, with no network and no LLM.
 *
 * Guarantees, because the callers downstream assume them rather than check:
 * three obstacles in ARCHETYPES order on their PARK_DAYS, three options each
 * keyed a/b/c, exactly RUN_DAYS textures, and a non-empty second draft.
 */
export function fallbackScript(goal: string, chips?: Chips): Script {
  const entry = LIBRARY[classify(goal)];

  const obstacles: Obstacle[] = ARCHETYPES.map((archetype) => {
    const written = entry.obstacles[archetype];
    const extra = tint(archetype, chips);
    const options: Option[] = written.labels.map((label, i) => ({
      key: "abc"[i],
      label,
      tactic: TACTIC_SLOTS[archetype][i],
    }));
    return {
      archetype,
      day: PARK_DAYS[archetype],
      prose: extra ? `${written.prose} ${extra}` : written.prose,
      options,
    };
  });

  const textures = entry.beats
    .slice(0, RUN_DAYS)
    .map((beat, i) => `Day ${i + 1}. ${WEEKDAYS[i % 7]}. ${beat}`);
  // Only fires if a beats array above is short by a typo. One line to keep a
  // prose mistake from becoming a contract violation three files away.
  while (textures.length < RUN_DAYS) {
    const day = textures.length + 1;
    textures.push(`Day ${day}. ${WEEKDAYS[(day - 1) % 7]}. It happened, quietly.`);
  }

  return {
    obstacles,
    textures,
    secondDraft: `${entry.cue}, ${predicateOf(goal, entry)} — ${entry.floor}.`,
  };
}
