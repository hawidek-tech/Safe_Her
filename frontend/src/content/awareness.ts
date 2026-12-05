/**
 * GBV awareness content (bundled so it works offline).
 * DRAFT: must be reviewed by GBV and legal specialists before production. Only English exists so far;
 * other languages fall back to English with a visible note until a reviewed translation is added here.
 * Examples are deliberately non-graphic.
 */
import type { Lang } from '../i18n';

export interface AwarenessContent {
  types: { id: string; emoji: string; title: string; body: string; example: string }[];
  signs: { emoji: string; text: string }[];
  prevent: { emoji: string; text: string }[];
  after: string[];
  rights: { title: string; body: string }[];
  quiz: { q: string; answer: boolean; explain: string }[];
  scenarios: { situation: string; options: { text: string; good: boolean; feedback: string }[] }[];
}

const en: AwarenessContent = {
  types: [
    { id: 'physical', emoji: '✋', title: 'Physical violence', body: 'Hurting someone’s body — hitting, pushing, slapping, kicking, or using an object to hurt them.', example: 'A husband pushes his wife against the wall when he is angry about dinner.' },
    { id: 'sexual', emoji: '🚫', title: 'Sexual violence', body: 'Any sexual act or touching without free and clear agreement. Being married does not give anyone the right to force sex.', example: 'A man keeps touching a co-worker after she has said no.' },
    { id: 'emotional', emoji: '💬', title: 'Emotional or psychological abuse', body: 'Insulting, threatening, frightening or humiliating someone, or making them feel worthless.', example: 'A boyfriend calls his girlfriend stupid in front of others and says nobody else would want her.' },
    { id: 'economic', emoji: '💰', title: 'Economic abuse', body: 'Controlling someone’s money or work so they cannot be independent.', example: 'A man takes all of his wife’s wages and gives her no money for food or transport.' },
    { id: 'digital', emoji: '📱', title: 'Digital violence', body: 'Using phones, the internet or social media to harass, threaten, track or shame someone.', example: 'Someone shares private photos of a girl in a group chat without her permission.' },
    { id: 'harassment', emoji: '🗣️', title: 'Harassment', body: 'Unwanted comments, gestures, following or attention that make someone feel unsafe — in the street, at school or at work.', example: 'A group of men shout comments at a girl every day on her way to school.' },
    { id: 'marriage', emoji: '💍', title: 'Forced and child marriage', body: 'Making someone marry without their full and free agreement, or marrying a child. It is harmful and against the law in Ethiopia.', example: 'A family arranges for their 14-year-old daughter to leave school and marry.' },
  ],
  signs: [
    { emoji: '🚪', text: 'Controlling where someone goes or who they see.' },
    { emoji: '👥', text: 'Stopping someone from seeing friends or family.' },
    { emoji: '😠', text: 'Threatening, shouting at or humiliating someone.' },
    { emoji: '💰', text: 'Taking or controlling someone’s money.' },
    { emoji: '📱', text: 'Checking someone’s phone or tracking their location without agreement.' },
    { emoji: '🖼️', text: 'Sharing private images without consent, or threatening to.' },
    { emoji: '⛓️', text: 'Pressuring or forcing someone into marriage or sexual activity.' },
  ],
  prevent: [
    { emoji: '🤝', text: 'Respect other people’s personal boundaries.' },
    { emoji: '⚖️', text: 'Teach equality and mutual respect at home and at school.' },
    { emoji: '✅', text: 'Understand consent: it must be free, clear, and can be taken back at any time.' },
    { emoji: '💭', text: 'Challenge harmful stereotypes about what women and men “should” do.' },
    { emoji: '❤️', text: 'Encourage healthy relationships built on trust, not control.' },
    { emoji: '👂', text: 'Listen to and support people who ask for help.' },
    { emoji: '🛑', text: 'Never blame the person who was harmed.' },
    { emoji: '🏘️', text: 'Talk about safety in your community and know where help is.' },
    { emoji: '🧒', text: 'Teach children that their body belongs to them and they can tell a trusted adult.' },
  ],
  after: [
    'Move to a safer place if you can.',
    'Contact someone you trust.',
    'Get medical care if you need it. After sexual violence, care within 72 hours can help prevent HIV and pregnancy.',
    'Talk to a trained counsellor or support worker for emotional support.',
    'Learn about legal and support services available to you.',
    'Decide whether you want to report. It is your choice, and you can get care without reporting.',
    'Keep evidence only if it is safe and you want to — for example, not washing clothes or saving messages.',
  ],
  rights: [
    { title: 'Dignity', body: 'You have the right to be treated with respect, whatever happened.' },
    { title: 'Safety', body: 'You have the right to live free from violence and threats.' },
    { title: 'Privacy', body: 'Your story and your information belong to you.' },
    { title: 'Informed decisions', body: 'You have the right to clear information so you can choose what to do next.' },
    { title: 'Seeking support', body: 'You have the right to health care, counselling and legal help.' },
    { title: 'Control over sharing', body: 'Your information should only be shared with your consent, and you should know who will see it.' },
  ],
  quiz: [
    { q: 'If someone is married, their partner can never be accused of forcing sex.', answer: false, explain: 'Sex without free agreement is violence, also within marriage.' },
    { q: 'Checking a partner’s phone and controlling who they talk to can be a form of abuse.', answer: true, explain: 'Constant monitoring and control are warning signs of abuse.' },
    { q: 'If a person was harmed, it is partly their fault for what they wore or where they went.', answer: false, explain: 'Violence is always the responsibility of the person who chooses to harm. It is never the survivor’s fault.' },
    { q: 'You can get medical care after violence even if you do not report to police.', answer: true, explain: 'Health care is your right whether or not you report.' },
    { q: 'Sharing someone’s private photos without permission is harmless if it is “just a joke”.', answer: false, explain: 'It is digital violence and can cause serious harm.' },
  ],
  scenarios: [
    {
      situation: 'Your friend tells you her husband takes all her money and gets angry when she visits her family. She asks you not to tell anyone.',
      options: [
        { text: 'Listen, believe her and tell her it is not her fault. Share where she could get support, if she wants it.', good: true, feedback: 'Yes. Listening without judging and letting her decide is the most helpful thing.' },
        { text: 'Tell her she should try harder to make him happy.', good: false, feedback: 'This blames her. Abuse is never the survivor’s fault.' },
        { text: 'Go and confront her husband yourself.', good: false, feedback: 'This could put both of you in danger. Let her decide what is safe.' },
      ],
    },
    {
      situation: 'Someone you met online asks you to send private photos and says they will share your messages if you refuse.',
      options: [
        { text: 'Send the photos so they stop.', good: false, feedback: 'Threats usually continue. You do not have to send anything.' },
        { text: 'Do not send anything, save the messages, block them and tell someone you trust.', good: true, feedback: 'Yes. Saving evidence (if safe), blocking and getting support protect you.' },
        { text: 'Keep it secret because it is embarrassing.', good: false, feedback: 'This is not your fault. Telling a trusted person or a support service can help.' },
      ],
    },
  ],
};

export const AWARENESS: Partial<Record<Lang, AwarenessContent>> = { en };

export function awarenessFor(lang: Lang): { content: AwarenessContent; fallback: boolean } {
  const c = AWARENESS[lang];
  return c ? { content: c, fallback: false } : { content: en, fallback: true };
}
