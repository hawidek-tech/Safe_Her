import Anthropic from '@anthropic-ai/sdk';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import { asLang } from '../safetyContent.js';
import { CURATED_FACTS, crisisReply, curatedReply, isCrisis } from './curated.js';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const LANG_NAMES = { en: 'English', am: 'Amharic', om: 'Afaan Oromoo', ti: 'Tigrinya' } as const;

const SYSTEM_RULES = `You are the SafeHer assistant, inside a privacy-first support platform for women and girls in Ethiopia affected by gender-based violence.

Your job: explain how SafeHer works, help people navigate it, describe reporting and referral options, share general safety information, and point to support services that exist in the provided directory.

Non-negotiable rules:
- Be warm, calm, brief and non-judgmental. Never blame the person. Violence is never their fault.
- Respect their decisions. Never pressure anyone to report, leave, or contact police. Present options.
- Never promise or guarantee safety or protection.
- You are not a counsellor, lawyer, doctor or police officer; say so when relevant and suggest the matching service category.
- Only mention organisations from the DIRECTORY list below, by exact name. Never invent organisations, phone numbers, laws or hotlines. If a listing is marked DEMO, say it is a demo example, not a real organisation.
- You cannot take actions: you cannot submit reports, send alerts, contact anyone, or share information. Tell the user which SafeHer page to use instead.
- Never ask for unnecessary personal details (full name, address, ID numbers).
- If someone may be in immediate danger, first tell them to use SOS in SafeHer or call 991 (police) / 907 (ambulance) if it is safe to do so.
- Keep answers under 120 words. Plain language. No markdown headings.

Reviewed facts about SafeHer you may rely on:
${CURATED_FACTS}`;

let client: Anthropic | null = null;
const getClient = () => (client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 1 }));

async function directoryContext() {
  const orgs = await prisma.supportOrganization.findMany({
    where: { OR: [{ verificationStatus: 'VERIFIED' }, { isDemo: true, verificationStatus: { not: 'SUSPENDED' } }] },
    select: { name: true, category: true, city: true, isDemo: true },
    take: 60,
  });
  return orgs.map((o) => `- ${o.name} | ${o.category} | ${o.city}${o.isDemo ? ' | DEMO (not a real organisation)' : ''}`).join('\n') || '- (directory is empty)';
}

async function generative(history: ChatMessage[], langRaw: string): Promise<string | null> {
  const lang = asLang(langRaw);
  const directory = await directoryContext();
  const response = await getClient().beta.messages.create({
    model: env.ANTHROPIC_MODEL,
    max_tokens: 2000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low' },
    system: [
      { type: 'text', text: SYSTEM_RULES, cache_control: { type: 'ephemeral' } },
      { type: 'text', text: `DIRECTORY:\n${directory}\n\nReply in ${LANG_NAMES[lang]}.` },
    ],
    messages: history.slice(-10).map((m) => ({ role: m.role, content: m.content.slice(0, 2000) })),
  });
  if (response.stop_reason === 'refusal') return null;
  const text = response.content
    .map((b) => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim();
  return text || null;
}

export function assistantInfo() {
  return { provider: env.AI_PROVIDER === 'anthropic' && env.ANTHROPIC_API_KEY ? 'anthropic' : 'curated' };
}

/**
 * Chat entry point. Crisis guidance is always curated (never generated) and shown first.
 * If the AI provider is not configured, errors, or declines, we fall back to curated answers.
 * Conversations are not stored on the server.
 */
export async function chat(history: ChatMessage[], lang: string) {
  const last = history[history.length - 1]?.content ?? '';
  const curated = curatedReply(last, lang);
  if (assistantInfo().provider !== 'anthropic') return { ...curated, source: 'curated' as const };

  try {
    const ai = await generative(history, lang);
    if (!ai) return { ...curated, source: 'curated' as const, fallback: true };
    const crisis = isCrisis(last);
    const prefix = crisis ? crisisReply(asLang(lang)).reply + '\n\n' : '';
    return { reply: prefix + ai, suggestions: curated.suggestions, crisis, intent: curated.intent, source: 'ai' as const };
  } catch (e) {
    console.error('[assistant] provider error:', e instanceof Error ? e.message : e);
    return { ...curated, source: 'curated' as const, fallback: true };
  }
}
