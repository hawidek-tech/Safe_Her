import type { ServiceCategory } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { lookupHash, normalizePhone } from '../utils/crypto.js';
import { smsAdapter } from '../integrations/sms/index.js';
import { activate, cancel, resolve, getActiveEvent } from './emergency.service.js';
import { SAFETY, asLang, t, type Lang, EMERGENCY_NUMBERS } from './safetyContent.js';

/**
 * Feature-phone access (USSD + SMS). No GPS is assumed: feature-phone alerts never include location.
 * USSD follows the common aggregator convention (Africa's Talking style): the gateway POSTs
 * sessionId, serviceCode, phoneNumber and the cumulative `text` ("1*2*1"); we reply with
 * "CON ..." to continue or "END ..." to close. Responses are kept under ~180 characters.
 * NOTE: am/om/ti prompts are drafts pending native-speaker review.
 */

const L = {
  menu: {
    en: 'SafeHer\n1 Alert my trusted contacts\n2 Safety information\n3 Support services\n0 Exit',
    am: 'SafeHer\n1 የታመኑ ሰዎቼን አሳውቅ\n2 የደህንነት መረጃ\n3 የድጋፍ አገልግሎቶች\n0 ውጣ',
    om: 'SafeHer\n1 Namoota amanu beeksisi\n2 Odeeffannoo nageenyaa\n3 Tajaajila deeggarsaa\n0 Ba\'i',
    ti: 'SafeHer\n1 ንዝኣምኖም ሰባት ኣፍልጥ\n2 ሓበሬታ ድሕንነት\n3 ኣገልግሎታት ደገፍ\n0 ውጻእ',
  },
  confirm: {
    en: 'Send an alert to your trusted contacts now?\n1 Yes, send\n2 No',
    am: 'አሁን ለታመኑ ሰዎችዎ ማንቂያ ይላክ?\n1 አዎ ላክ\n2 አይ',
    om: 'Amma namoota amantaniif akeekkachiisa ergamuu?\n1 Eeyyee ergi\n2 Lakki',
    ti: 'ሕጂ ንዝኣመንኩምዎም ሰባት መጠንቀቕታ ይለኣኽ?\n1 እወ ስደድ\n2 ኣይፋል',
  },
  sent: {
    en: (n: number) => `Alert started. SafeHer is notifying ${n} trusted contact(s). No location is shared from this phone. Police: ${EMERGENCY_NUMBERS.police}`,
    am: (n: number) => `ማንቂያ ተጀምሯል። SafeHer ለ${n} የታመኑ ሰዎች እያሳወቀ ነው። ከዚህ ስልክ አካባቢ አይጋራም። ፖሊስ፦ ${EMERGENCY_NUMBERS.police}`,
    om: (n: number) => `Akeekkachiisni jalqabeera. SafeHer namoota ${n} beeksisaa jira. Bilbila kanaan bakki hin qoodamu. Poolisii: ${EMERGENCY_NUMBERS.police}`,
    ti: (n: number) => `መጠንቀቕታ ተጀሚሩ። SafeHer ን${n} ሰባት የፍልጥ ኣሎ። ካብዚ ስልኪ ቦታ ኣይካፈልን። ፖሊስ፦ ${EMERGENCY_NUMBERS.police}`,
  },
  noContacts: {
    en: `You have no trusted contacts yet. Add them in the SafeHer app or website. In danger call ${EMERGENCY_NUMBERS.police}.`,
    am: `ገና የታመኑ ሰዎች አላከሉም። በSafeHer መተግበሪያ ወይም ድረ-ገጽ ያክሉ። አደጋ ላይ ከሆኑ ${EMERGENCY_NUMBERS.police} ይደውሉ።`,
    om: `Ammaaf namoota amantan hin galchine. App ykn marsariitii SafeHer irratti galchaa. Balaa keessa yoo jirtan ${EMERGENCY_NUMBERS.police} bilbilaa.`,
    ti: `ገና ዝኣመንኩምዎም ሰባት ኣይወሰኽኩምን። ኣብ SafeHer ወስኹ። ኣብ ሓደጋ እንተሎኹም ${EMERGENCY_NUMBERS.police} ደውሉ።`,
  },
  unregistered: {
    en: `This number is not registered with SafeHer. Register online to set up trusted contacts. In danger call ${EMERGENCY_NUMBERS.police} (police) or ${EMERGENCY_NUMBERS.ambulance} (ambulance).`,
    am: `ይህ ቁጥር በSafeHer አልተመዘገበም። የታመኑ ሰዎችን ለማዘጋጀት ይመዝገቡ። አደጋ ላይ ከሆኑ ${EMERGENCY_NUMBERS.police} (ፖሊስ) ወይም ${EMERGENCY_NUMBERS.ambulance} ይደውሉ።`,
    om: `Lakkoofsi kun SafeHer irratti hin galmoofne. Galmaa'aa. Balaa keessa yoo jirtan ${EMERGENCY_NUMBERS.police} ykn ${EMERGENCY_NUMBERS.ambulance} bilbilaa.`,
    ti: `እዚ ቁጽሪ ኣብ SafeHer ኣይተመዝገበን። ተመዝገቡ። ኣብ ሓደጋ እንተሎኹም ${EMERGENCY_NUMBERS.police} ወይ ${EMERGENCY_NUMBERS.ambulance} ደውሉ።`,
  },
  notSent: {
    en: 'No alert was sent. Stay safe. Dial again any time.',
    am: 'ምንም ማንቂያ አልተላከም። ደህና ይሁኑ። በማንኛውም ጊዜ እንደገና ይደውሉ።',
    om: 'Akeekkachiisni hin ergamne. Nagaan turaa. Yeroo kamiyyuu irra deebi\'aa bilbilaa.',
    ti: 'መጠንቀቕታ ኣይተለኣኸን። ደሓን ኩኑ። ኣብ ዝኾነ እዋን ደጊምኩም ደውሉ።',
  },
  infoMenu: {
    en: 'Safety information\n1 In danger now\n2 Safety planning\n3 Your rights\n4 After sexual violence',
    am: 'የደህንነት መረጃ\n1 አሁን አደጋ ላይ\n2 የደህንነት እቅድ\n3 መብቶችዎ\n4 ከወሲባዊ ጥቃት በኋላ',
    om: 'Odeeffannoo nageenyaa\n1 Amma balaa keessa\n2 Karoora nageenyaa\n3 Mirga keessan\n4 Miidhaa saalaa booda',
    ti: 'ሓበሬታ ድሕንነት\n1 ሕጂ ኣብ ሓደጋ\n2 መደብ ድሕንነት\n3 መሰላትኩም\n4 ድሕሪ ጾታዊ ዓመጽ',
  },
  servicesMenu: {
    en: 'Support services\n1 Health\n2 Legal\n3 Counselling\n4 Shelter\n5 Crisis centre\n6 Social support\n7 Emergency',
    am: 'የድጋፍ አገልግሎቶች\n1 ጤና\n2 ሕግ\n3 ምክር\n4 መጠለያ\n5 የቀውስ ማዕከል\n6 ማህበራዊ ድጋፍ\n7 አስቸኳይ',
    om: 'Tajaajila deeggarsaa\n1 Fayyaa\n2 Seeraa\n3 Gorsa\n4 Bakka jireenyaa\n5 Giddugala rakkoo\n6 Deeggarsa hawaasaa\n7 Ariifachiisaa',
    ti: 'ኣገልግሎታት ደገፍ\n1 ጥዕና\n2 ሕጊ\n3 ምኽሪ\n4 መዕቈቢ\n5 ማእከል ቅልውላው\n6 ማሕበራዊ ደገፍ\n7 ህጹጽ',
  },
  none: { en: 'No services listed yet for this category.', am: 'ለዚህ ዘርፍ ገና አገልግሎት አልተዘረዘረም።', om: 'Ramaddii kanaaf tajaajilli hin galmoofne.', ti: 'ን እዚ ዓይነት ገና ኣገልግሎት ኣይተዘርዘረን።' },
  invalid: { en: 'Invalid choice. Please dial again.', am: 'ትክክል ያልሆነ ምርጫ። እንደገና ይደውሉ።', om: 'Filannoo dogoggoraa. Irra deebi\'aa bilbilaa.', ti: 'ጌጋ ምርጫ። ደጊምኩም ደውሉ።' },
  bye: { en: 'Thank you. Stay safe.', am: 'እናመሰግናለን። ደህና ይሁኑ።', om: 'Galatoomaa. Nagaan turaa.', ti: 'የቐንየልና። ደሓን ኩኑ።' },
};

const CATEGORIES: ServiceCategory[] = ['HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY'];
const LANG_BY_KEY: Record<string, Lang> = { '1': 'en', '2': 'om', '3': 'am', '4': 'ti' };
const LANG_MENU = 'SafeHer\n1 English\n2 Afaan Oromoo\n3 አማርኛ\n4 ትግርኛ';

async function findUserByPhone(raw: string) {
  const phone = normalizePhone(raw);
  if (!phone) return null;
  return prisma.user.findUnique({ where: { phoneHash: lookupHash(phone) } });
}

async function servicesText(category: ServiceCategory, lang: Lang) {
  const orgs = await prisma.supportOrganization.findMany({
    where: { category, OR: [{ verificationStatus: 'VERIFIED' }, { isDemo: true, verificationStatus: { not: 'SUSPENDED' } }] },
    orderBy: [{ isDemo: 'asc' }, { name: 'asc' }],
    take: 3,
  });
  if (!orgs.length) return L.none[lang];
  return orgs.map((o) => `${o.isDemo ? '[DEMO] ' : ''}${o.name}${o.phone ? ' ' + o.phone : ''}`).join('\n').slice(0, 175);
}

async function triggerAlert(phoneNumber: string, lang: Lang, trigger: 'USSD' | 'SMS') {
  const user = await findUserByPhone(phoneNumber);
  if (!user) return L.unregistered[lang];
  const contacts = await prisma.emergencyContact.count({ where: { userId: user.id, isActive: true } });
  if (!contacts) return L.noContacts[lang];
  // Feature phones: never assume GPS, so no location is shared.
  await activate(user.id, { trigger, shareLocation: false });
  return L.sent[lang](contacts);
}

/** Pure function of the USSD state string. Returns full gateway response ("CON ..."/"END ..."). */
export async function handleUssd(params: { phoneNumber: string; text: string }): Promise<string> {
  const parts = (params.text ?? '').split('*').filter((p) => p !== '');
  if (parts.length === 0) return `CON ${LANG_MENU}`;
  const lang = LANG_BY_KEY[parts[0]];
  if (!lang) return `END ${L.invalid.en}`;
  const [, a, b] = parts;
  if (a === undefined) return `CON ${L.menu[lang]}`;
  switch (a) {
    case '0':
      return `END ${L.bye[lang]}`;
    case '1':
      if (b === undefined) return `CON ${L.confirm[lang]}`;
      if (b === '1') return `END ${await triggerAlert(params.phoneNumber, lang, 'USSD')}`;
      return `END ${L.notSent[lang]}`;
    case '2': {
      if (b === undefined) return `CON ${L.infoMenu[lang]}`;
      const map: Record<string, keyof typeof SAFETY> = { '1': 'inDanger', '2': 'plan', '3': 'rights', '4': 'health72' };
      const key = map[b];
      return key ? `END ${t(SAFETY[key], lang)}` : `END ${L.invalid[lang]}`;
    }
    case '3': {
      if (b === undefined) return `CON ${L.servicesMenu[lang]}`;
      const cat = CATEGORIES[Number(b) - 1];
      return cat ? `END ${await servicesText(cat, lang)}` : `END ${L.invalid[lang]}`;
    }
    default:
      return `END ${L.invalid[lang]}`;
  }
}

const KEYWORDS: Record<string, { action: 'HELP' | 'INFO' | 'SERVICES' | 'CANCEL' | 'SAFE'; lang: Lang }> = {
  HELP: { action: 'HELP', lang: 'en' },
  SOS: { action: 'HELP', lang: 'en' },
  'እርዳታ': { action: 'HELP', lang: 'am' },
  GARGAARSA: { action: 'HELP', lang: 'om' },
  'ሓገዝ': { action: 'HELP', lang: 'ti' },
  INFO: { action: 'INFO', lang: 'en' },
  SERVICES: { action: 'SERVICES', lang: 'en' },
  CANCEL: { action: 'CANCEL', lang: 'en' },
  SAFE: { action: 'SAFE', lang: 'en' },
};

export const SMS_HELP_TEXT =
  'SafeHer SMS: send HELP (or SOS / እርዳታ / GARGAARSA / ሓገዝ) to alert your trusted contacts. INFO for safety tips, SERVICES for support, SAFE when you are safe, CANCEL to cancel an alert.';

/** Inbound SMS keyword handler. Replies via the configured SMS adapter and returns the reply text. */
export async function handleInboundSms(params: { from: string; text: string }) {
  const word = (params.text ?? '').trim().split(/\s+/)[0]?.toUpperCase() ?? '';
  const kw = KEYWORDS[word] ?? KEYWORDS[(params.text ?? '').trim().split(/\s+/)[0] ?? ''];
  const user = await findUserByPhone(params.from);
  const lang = asLang(kw?.lang !== 'en' ? kw?.lang : user?.preferredLanguage);
  let reply: string;
  switch (kw?.action) {
    case 'HELP':
      reply = await triggerAlert(params.from, lang, 'SMS');
      break;
    case 'INFO':
      reply = t(SAFETY.inDanger, lang);
      break;
    case 'SERVICES':
      reply = await servicesText('CRISIS_CENTRE', lang);
      break;
    case 'CANCEL':
    case 'SAFE': {
      if (!user) {
        reply = L.unregistered[lang];
        break;
      }
      const active = await getActiveEvent(user.id);
      if (!active) {
        reply = 'SafeHer: you have no active alert.';
        break;
      }
      if (kw.action === 'CANCEL') await cancel(user.id, active.id);
      else await resolve(user.id, active.id);
      reply = kw.action === 'CANCEL' ? 'SafeHer: your alert was cancelled and your contacts were told.' : 'SafeHer: glad you are safe. Your contacts were told.';
      break;
    }
    default:
      reply = SMS_HELP_TEXT;
  }
  const normalized = normalizePhone(params.from);
  const sendResult = normalized ? await smsAdapter.send(normalized, reply) : { status: 'FAILED' as const };
  return { reply, replyStatus: sendResult.status, simulated: smsAdapter.simulated };
}
