/**
 * SafeHer Kids educational content (bundled, works offline).
 * DRAFT — must be reviewed by child-safety specialists before production.
 * Rules followed: no request for personal details or disclosures, no graphic content, never blames the child,
 * never encourages confronting anyone, always points to a trusted adult.
 * Only English exists so far; other languages fall back to English with a visible note.
 */
import type { Lang } from '../i18n';

export type AgeGroup = 'young' | 'middle' | 'teen';
export type GameId = 'safeOrUnsafe' | 'myBody' | 'trustedAdult' | 'whatWouldYouDo' | 'digital' | 'plan';
export const GAME_IDS: GameId[] = ['safeOrUnsafe', 'myBody', 'trustedAdult', 'whatWouldYouDo', 'digital', 'plan'];
export const GAME_EMOJI: Record<GameId, string> = { safeOrUnsafe: '🚦', myBody: '🙌', trustedAdult: '🧑‍🏫', whatWouldYouDo: '🤔', digital: '📱', plan: '🗺️' };

export interface Option { text: string; good: boolean; feedback: string }
export interface Question { emoji: string; prompt: string; ages: AgeGroup[]; options: Option[] }
/** Safe-or-unsafe items: the answer key; option labels come from the interface dictionary. */
export interface SafeItem { emoji: string; prompt: string; ages: AgeGroup[]; answer: 'safe' | 'unsafe'; explain: string }

export interface KidsContent {
  intros: Record<Exclude<GameId, 'plan'>, string>;
  safeOrUnsafe: SafeItem[];
  myBody: Question[];
  trustedAdult: Question[];
  whatWouldYouDo: Question[];
  digital: Question[];
  unsureFeedback: string;
  parent: { title: string; points: string[] }[];
}

const ALL: AgeGroup[] = ['young', 'middle', 'teen'];
const OLDER: AgeGroup[] = ['middle', 'teen'];

const en: KidsContent = {
  intros: {
    safeOrUnsafe: 'Look at each picture. Is it safe, not safe, or are you not sure?',
    myBody: 'Your body belongs to you. Let’s learn what that means.',
    trustedAdult: 'A trusted adult is a grown-up who listens, keeps you safe and helps you.',
    whatWouldYouDo: 'Read the story and choose what you would do.',
    digital: 'Can you spot the safe choice online?',
  },
  unsureFeedback: 'It is OK not to be sure. When you are not sure, ask a grown-up you trust.',
  safeOrUnsafe: [
    { emoji: '🧑‍🍼', prompt: 'Your grandmother helps you wash your hair at bath time.', ages: ['young'], answer: 'safe', explain: 'Caring grown-ups sometimes help you stay clean and healthy. You can always say if something feels wrong.' },
    { emoji: '🍬', prompt: 'A stranger offers you sweets and asks you to come with them to their car.', ages: ALL, answer: 'unsafe', explain: 'Never go anywhere with someone you don’t know. Say no, move away and tell a trusted grown-up.' },
    { emoji: '🤫', prompt: 'Someone says, “This touching game is our secret. Don’t tell anyone.”', ages: ALL, answer: 'unsafe', explain: 'Secrets about touching are never OK. You can always tell a trusted grown-up, even if someone said not to.' },
    { emoji: '🎁', prompt: 'Your family plans a surprise party for your mother and asks you to keep it secret until Sunday.', ages: ['young', 'middle'], answer: 'safe', explain: 'A surprise is a happy secret that will be shared soon. Secrets that make you feel scared or confused are not OK.' },
    { emoji: '🩺', prompt: 'A nurse checks you at the clinic while your parent is in the room.', ages: ALL, answer: 'safe', explain: 'Doctors and nurses may need to check you, with a trusted grown-up there. You can ask questions.' },
    { emoji: '🚶‍♀️', prompt: 'An older student keeps following you home after school and won’t stop when you ask.', ages: OLDER, answer: 'unsafe', explain: 'Being followed when you asked them to stop is not OK. Walk with friends and tell a trusted adult.' },
    { emoji: '🏃', prompt: 'You play football with your friends in the schoolyard.', ages: ['young', 'middle'], answer: 'safe', explain: 'Playing with friends where grown-ups can see you is safe and fun!' },
    { emoji: '💌', prompt: 'A teacher sends you private messages at night and asks you not to tell your parents.', ages: OLDER, answer: 'unsafe', explain: 'Adults should not ask you to keep private messages secret from your family. Tell another trusted adult.' },
  ],
  myBody: [
    { emoji: '🙌', prompt: 'Who does your body belong to?', ages: ALL, options: [
      { text: 'Me!', good: true, feedback: 'Yes! Your body belongs to you.' },
      { text: 'Whoever is older than me', good: false, feedback: 'No — even older people must respect your body.' },
    ] },
    { emoji: '✋', prompt: 'If a hug or touch makes you feel uncomfortable, can you say “No”?', ages: ALL, options: [
      { text: 'Yes, I can say no', good: true, feedback: 'Yes. You can say “No”, even to people you know. You can give a high-five or wave instead.' },
      { text: 'No, I must always accept', good: false, feedback: 'You do not have to accept touch that feels wrong. You can say no and move away.' },
    ] },
    { emoji: '🙈', prompt: 'Some parts of your body are private — the parts covered by underwear. Who should touch them?', ages: ALL, options: [
      { text: 'Nobody, except to keep me clean or healthy — like a parent at bath time or a doctor with my parent there', good: true, feedback: 'Right. And if anyone else tries, say no, get away and tell a trusted adult.' },
      { text: 'Anyone who says it is a game', good: false, feedback: 'No. That is not a game. Say no, get away and tell a trusted adult.' },
    ] },
    { emoji: '💔', prompt: 'If someone touched you in a way that was not OK, whose fault is it?', ages: ALL, options: [
      { text: 'Never mine — it is the fault of the person who did it', good: true, feedback: 'Yes. It is never your fault. Telling a trusted adult is brave and right.' },
      { text: 'Mine, because I didn’t stop it', good: false, feedback: 'It is never your fault, even if you could not say no or get away. Please tell a trusted adult.' },
    ] },
    { emoji: '🗝️', prompt: 'What is a good way to handle a secret that makes you feel worried or scared?', ages: ALL, options: [
      { text: 'Tell a trusted adult', good: true, feedback: 'Yes. Unsafe secrets should always be shared with a safe adult.' },
      { text: 'Keep it forever', good: false, feedback: 'Worrying secrets are too heavy to carry alone. Telling a trusted adult is the right thing.' },
    ] },
    { emoji: '🤝', prompt: 'Your friend says “no” when you want to borrow her bag. What do you do?', ages: OLDER, options: [
      { text: 'Respect her “no”', good: true, feedback: 'Yes! Everyone’s “no” deserves respect — including yours.' },
      { text: 'Take it anyway', good: false, feedback: 'Respecting other people’s “no” is part of keeping everyone safe.' },
    ] },
  ],
  trustedAdult: [
    { emoji: '🧑‍🏫', prompt: 'Which of these could be a trusted adult?', ages: ALL, options: [
      { text: 'A parent or caregiver who looks after you', good: true, feedback: 'Yes — a caring parent or caregiver can be a trusted adult.' },
      { text: 'A teacher or school counsellor', good: true, feedback: 'Yes — teachers and school counsellors are there to help.' },
      { text: 'Someone you only met online', good: false, feedback: 'People you only know online are not trusted adults. Choose someone you know in real life.' },
    ] },
    { emoji: '👂', prompt: 'What makes a grown-up a trusted adult?', ages: ALL, options: [
      { text: 'They listen to me and help keep me safe', good: true, feedback: 'Exactly. A trusted adult listens, believes you and helps.' },
      { text: 'They give me lots of presents and ask me to keep secrets', good: false, feedback: 'Presents plus secrets can be a warning sign. A trusted adult never asks for unsafe secrets.' },
    ] },
    { emoji: '🔁', prompt: 'You tell a grown-up something worrying, but they don’t listen. What next?', ages: ALL, options: [
      { text: 'Tell another trusted adult, and keep telling until someone helps', good: true, feedback: 'Yes! If one adult doesn’t listen, tell another one.' },
      { text: 'Give up and stay quiet', good: false, feedback: 'Please don’t give up. You deserve help — try another trusted adult.' },
    ] },
    { emoji: '🧑‍⚕️', prompt: 'Who else can help children stay safe?', ages: OLDER, options: [
      { text: 'A trusted relative, a health worker, or a child protection worker', good: true, feedback: 'Yes. Many people’s job is to help keep children safe.' },
      { text: 'Nobody outside my home can help', good: false, feedback: 'Many people outside your home can help — at school, at a clinic or at a child protection office.' },
    ] },
  ],
  whatWouldYouDo: [
    { emoji: '😢', prompt: 'Some children keep calling your classmate bad names every day. What could you do?', ages: ALL, options: [
      { text: 'Be kind to your classmate and tell a teacher', good: true, feedback: 'Kind and brave! Telling a teacher can stop bullying.' },
      { text: 'Join in so they don’t pick on you', good: false, feedback: 'Joining in hurts your classmate. Being kind and telling an adult helps.' },
    ] },
    { emoji: '😟', prompt: 'A grown-up at a gathering wants you to sit on their lap and it feels wrong.', ages: ALL, options: [
      { text: 'Say “No thank you”, move away and go to a trusted adult', good: true, feedback: 'Yes. Listen to your feelings — you can say no and move away.' },
      { text: 'Stay because it would be rude to say no', good: false, feedback: 'It is not rude to keep yourself safe. You can say no.' },
    ] },
    { emoji: '😠', prompt: 'Someone says they will hurt you if you tell anyone what they did.', ages: ALL, options: [
      { text: 'Tell a trusted adult anyway — threats are used to keep children quiet', good: true, feedback: 'Yes. Telling a trusted adult is the way to get safe. It is not your fault.' },
      { text: 'Stay quiet forever', good: false, feedback: 'You deserve help. Trusted adults can help keep you safe.' },
    ] },
    { emoji: '👫', prompt: 'Your friends dare you to do something that you know is unsafe.', ages: OLDER, options: [
      { text: 'Say no and suggest something else', good: true, feedback: 'Great choice. Real friends respect your “no”.' },
      { text: 'Do it so they think you are cool', good: false, feedback: 'You don’t have to do unsafe things to fit in.' },
    ] },
    { emoji: '💬', prompt: 'A friend tells you an older person is touching them and they feel scared.', ages: OLDER, options: [
      { text: 'Believe them, tell them it’s not their fault, and help them tell a trusted adult', good: true, feedback: 'Yes. Don’t try to deal with the older person yourself — get a trusted adult to help.' },
      { text: 'Go and confront the older person yourself', good: false, feedback: 'That could put you in danger. The safest thing is to tell a trusted adult.' },
    ] },
  ],
  digital: [
    { emoji: '🔐', prompt: 'Which password is strongest?', ages: ALL, options: [
      { text: 'A long sentence only you know, like “Blue-mango-runs-fast-7”', good: true, feedback: 'Yes! Long and unusual passwords are hardest to guess.' },
      { text: '123456', good: false, feedback: 'That is one of the easiest passwords to guess.' },
      { text: 'Your name', good: false, feedback: 'Names are easy to guess. Use a long phrase instead.' },
    ] },
    { emoji: '👤', prompt: 'Someone you don’t know online asks for your home address. What do you do?', ages: ALL, options: [
      { text: 'Don’t share it, and tell a trusted adult', good: true, feedback: 'Right. Keep private information private.' },
      { text: 'Share it — they seem nice', good: false, feedback: 'People online are not always who they say. Never share where you live.' },
    ] },
    { emoji: '📩', prompt: 'You get a message: “You won a phone! Click this link and type your password.”', ages: OLDER, options: [
      { text: 'Don’t click — it’s probably a trick. Show a trusted adult', good: true, feedback: 'Yes. Messages that ask for passwords are usually scams.' },
      { text: 'Click quickly before the prize is gone', good: false, feedback: 'This is a common trick to steal accounts. Don’t click.' },
    ] },
    { emoji: '🖼️', prompt: 'Someone online asks you to send a private photo of yourself.', ages: OLDER, options: [
      { text: 'Say no, block them, and tell a trusted adult', good: true, feedback: 'Yes. Nobody should ask you for private photos. It is not your fault if someone asks.' },
      { text: 'Send it if they promise to delete it', good: false, feedback: 'Photos can be copied and shared. Say no, block and tell a trusted adult.' },
    ] },
    { emoji: '🚫', prompt: 'An account keeps sending you mean messages. What helps?', ages: ['middle', 'teen'], options: [
      { text: 'Block and report the account, keep the messages, tell a trusted adult', good: true, feedback: 'Exactly. Blocking, reporting and telling an adult protect you.' },
      { text: 'Send mean messages back', good: false, feedback: 'That can make it worse. Block, report and get help.' },
    ] },
    { emoji: '💔', prompt: 'Someone threatens to share a private photo of you unless you send more.', ages: ['teen'], options: [
      { text: 'Don’t send anything; save the messages, block, and tell a trusted adult or support service', good: true, feedback: 'Yes. This is a crime by the other person — it is not your fault, and help is available.' },
      { text: 'Send more so they stop', good: false, feedback: 'Threats usually continue. Get help from a trusted adult instead.' },
    ] },
  ],
  parent: [
    { title: 'Teaching personal boundaries', points: [
      'Use correct, simple names for body parts so children can explain clearly.',
      'Teach that their body belongs to them and they can say no — even to relatives.',
      'Explain the difference between happy surprises and unsafe secrets.',
      'Respect a child’s “no” to hugs and kisses; offer a wave or high-five instead.',
    ] },
    { title: 'Warning signs adults should know', points: [
      'Sudden changes in behaviour, sleep, appetite or school performance.',
      'Fear of a particular person or place, or not wanting to go home.',
      'An adult or older child giving special gifts, attention or secret messages.',
      'Age-inappropriate sexual knowledge or behaviour.',
      'These signs can have other causes — stay calm and seek professional advice.',
    ] },
    { title: 'Listening without blaming', points: [
      'Stay calm. Listen more than you speak.',
      'Say: “I believe you. It is not your fault. Thank you for telling me.”',
      'Do not ask leading questions or make the child repeat details.',
      'Do not promise to keep it secret — explain you will get help to keep them safe.',
    ] },
    { title: 'Responding when a child asks for help', points: [
      'Make sure the child is safe now.',
      'Do not confront the person the child named — this can put the child at risk.',
      'Seek medical care if needed.',
      'Contact a child protection service, a women and children’s affairs office, a health facility or a GBV organisation for guidance.',
      'In immediate danger, call 991.',
    ] },
  ],
};

export const KIDS: Partial<Record<Lang, KidsContent>> = { en };

export function kidsFor(lang: Lang): { content: KidsContent; fallback: boolean } {
  const c = KIDS[lang];
  return c ? { content: c, fallback: false } : { content: en, fallback: true };
}

/** Private, positive rewards — earned by finishing games, never by disclosing anything. */
export function rewardsFor(done: GameId[]) {
  return {
    star: done.length >= 1,
    learner: done.length >= 3,
    kindness: done.includes('whatWouldYouDo'),
    champion: GAME_IDS.every((g) => done.includes(g)),
  };
}
