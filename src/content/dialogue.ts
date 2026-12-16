export type Choice = { say: string; to: string | null };
export type Line = { text: string; choices: Choice[] };
export type Conversation = { speaker: string; start: string; again?: string; lines: Record<string, Line> };

const leave = (say: string): Choice => ({ say, to: null });

export const conversations: Record<string, Conversation> = {
  receptionist: {
    speaker: "Receptionist",
    start: "hello",
    again: "again",
    lines: {
      hello: {
        text: "Good afternoon. Do you have an appoint— I'm so sorry. I've practised that for fourteen years and nobody has ever been standing there.",
        choices: [
          { say: "I'm the first visitor?", to: "first" },
          { say: "What does the company do?", to: "what" },
          { say: "I'm here about a job.", to: "job" },
        ],
      },
      first: {
        text: "There was a pigeon in 2017. I signed it in. It was with us for most of a morning.",
        choices: [
          { say: "What happened to it?", to: "pigeon" },
          { say: "What does the company do?", to: "what" },
          leave("I'll leave you to it."),
        ],
      },
      pigeon: {
        text: "It was made regional manager. Then it found the skylight.",
        choices: [
          { say: "What does the company do?", to: "what" },
          { say: "Is there anything to see here?", to: "see" },
        ],
      },
      what: {
        text: "Nothing. People hear that and think I'm being modest. We have a building, a budget and a pension scheme, and at no point has anything come out of it.",
        choices: [
          { say: "Who started it?", to: "founder" },
          { say: "And nobody minds?", to: "minds" },
          { say: "I'm here about a job.", to: "job" },
        ],
      },
      minds: {
        text: "We had a complaint once. We did nothing about it, and they wrote back to say how pleased they were.",
        choices: [
          { say: "Who started it?", to: "founder" },
          leave("That does sound efficient."),
        ],
      },
      job: {
        text: "Nobody has ever been hired. I'm not certain I was. I came in to ask for directions and the chair was free.",
        choices: [
          { say: "You could leave.", to: "leave" },
          { say: "Is there anything to see here?", to: "see" },
        ],
      },
      leave: {
        text: "And miss this?",
        choices: [
          { say: "Is there anything to see here?", to: "see" },
          leave("Fair enough."),
        ],
      },
      founder: {
        text: "That's the portrait, on the long wall. The last one along. It won't hang straight, and we've been asked not to touch it.",
        choices: [
          { say: "Asked by whom?", to: "whom" },
          { say: "The frame is empty.", to: "empty" },
        ],
      },
      whom: {
        text: "There's a memo. It's in the archive. We don't have an archive.",
        choices: [
          { say: "Is there anything else to see?", to: "see" },
          leave("I see."),
        ],
      },
      empty: {
        text: "It's a very good likeness.",
        choices: [
          { say: "Who asked you not to touch it?", to: "whom" },
          leave("I'll take a look."),
        ],
      },
      see: {
        text: "The monument, out front. The directory. You're welcome to wait, if you'd like something to do. There are three chairs and I've kept them all equally.",
        choices: [
          { say: "Wait for what?", to: "wait" },
          { say: "Who started the company?", to: "founder" },
          leave("Thank you."),
        ],
      },
      wait: {
        text: "Oh, it's not that sort of waiting.",
        choices: [leave("Right.")],
      },
      again: {
        text: "Good afternoon. Do you have an appointment? There. I got all the way through it.",
        choices: [
          { say: "Well done.", to: "proud" },
          { say: "Is there anything to see here?", to: "see" },
          { say: "Who started the company?", to: "founder" },
        ],
      },
      proud: {
        text: "Thank you. I'd put it in the visitor's book, but I think we should let today settle first.",
        choices: [leave("Goodbye."), { say: "What does the company do, again?", to: "what" }],
      },
    },
  },

  telephone: {
    speaker: "Telephone",
    start: "pickup",
    again: "back",
    lines: {
      pickup: {
        text: "Thank you for calling NOTHING. Your call is important to us. You are number one in the queue.",
        choices: [
          { say: "Hold", to: "hold" },
          leave("Hang up"),
        ],
      },
      hold: {
        text: "You are now number two in the queue.",
        choices: [
          { say: "Keep holding", to: "more" },
          { say: "Who is number one?", to: "who" },
          leave("Hang up"),
        ],
      },
      who: {
        text: "They have asked us not to say. They've been very patient.",
        choices: [
          { say: "Keep holding", to: "more" },
          leave("Hang up"),
        ],
      },
      more: {
        text: "For nothing, press one. For nothing else, press two. To hear this again, you will need to have been listening.",
        choices: [
          { say: "One", to: "one" },
          { say: "Two", to: "two" },
          leave("Hang up"),
        ],
      },
      one: { text: "Thank you. That has been done.", choices: [leave("Hang up")] },
      two: { text: "We'll need you to press one first.", choices: [{ say: "One", to: "one" }, leave("Hang up")] },
      back: {
        text: "Welcome back. We kept your place. Somebody is in it.",
        choices: [
          { say: "Hold", to: "more" },
          leave("Hang up"),
        ],
      },
    },
  },

  elevator: {
    speaker: "Elevator",
    start: "call",
    again: "again",
    lines: {
      call: {
        text: "The button lights up. Somewhere above you, a motor considers it. The button goes out.",
        choices: [leave("Take the stairs")],
      },
      again: { text: "It knows you're here.", choices: [leave("Leave it alone")] },
    },
  },
};
