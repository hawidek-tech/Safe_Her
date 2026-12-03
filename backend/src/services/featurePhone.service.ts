import type { ReportCategory, ServiceCategory } from '@prisma/client';
import { prisma } from '../db/prisma.js';
import { env } from '../config/env.js';
import { lookupHash, normalizePhone } from '../utils/crypto.js';
import { smsAdapter } from '../integrations/sms/index.js';
import { activate, cancel, resolve, getActiveEvent } from './emergency.service.js';
import { createKeypadReport, lookupAnonymous } from './reports.service.js';
import { requestCallback } from './safety.service.js';
import { SAFETY, asLang, t, type Lang, EMERGENCY_NUMBERS } from './safetyContent.js';
import { ApiError } from '../utils/http.js';

/**
 * Feature-phone access: USSD, SMS and IVR (voice menu).
 * - No GPS is assumed: keypad-phone alerts NEVER include a location.
 * - USSD follows the aggregator convention (sessionId, serviceCode, phoneNumber, cumulative `text`
 *   such as "1*4*2"); replies start with "CON " (continue) or "END " (close), <= ~180 characters.
 * - SMS replies never contain report descriptions or locations.
 * NOTE: am/om/ti prompts are drafts pending native-speaker review.
 */

type D = Record<Lang, string>;
type DF = Record<Lang, (...a: string[]) => string>;

const L = {
  menu: {
    en: 'SafeHer\n1 Emergency help\n2 Request a call back\n3 Find support\n4 Report (anonymous)\n5 Report status\n6 Safety info\n0 Exit',
    am: 'SafeHer\n1 አስቸኳይ እርዳታ\n2 መልሰው ይደውሉልኝ\n3 ድጋፍ ፈልግ\n4 ሪፖርት (ስም-አልባ)\n5 የሪፖርት ሁኔታ\n6 የደህንነት መረጃ\n0 ውጣ',
    om: "SafeHer\n1 Gargaarsa ariifachiisaa\n2 Naaf deebisaa bilbilaa\n3 Deeggarsa barbaadi\n4 Gabaasa (maqaa malee)\n5 Haala gabaasaa\n6 Odeeffannoo nageenyaa\n0 Ba'i",
    ti: 'SafeHer\n1 ህጹጽ ሓገዝ\n2 ተመሊስኩም ደውሉለይ\n3 ደገፍ ድለ\n4 ጸብጻብ (ብዘይ ስም)\n5 ኩነታት ጸብጻብ\n6 ሓበሬታ ድሕንነት\n0 ውጻእ',
  } as D,
  confirm: {
    en: 'Send an alert to your trusted contacts now?\n1 Yes, send\n2 No',
    am: 'አሁን ለታመኑ ሰዎችዎ ማንቂያ ይላክ?\n1 አዎ ላክ\n2 አይ',
    om: 'Amma namoota amantaniif akeekkachiisa ergamuu?\n1 Eeyyee ergi\n2 Lakki',
    ti: 'ሕጂ ንዝኣመንኩምዎም ሰባት መጠንቀቕታ ይለኣኽ?\n1 እወ ስደድ\n2 ኣይፋል',
  } as D,
  sent: {
    en: (n) => `Alert started. SafeHer is notifying ${n} trusted contact(s). No location is shared from this phone. Police: ${EMERGENCY_NUMBERS.police}`,
    am: (n) => `ማንቂያ ተጀምሯል። SafeHer ለ${n} የታመኑ ሰዎች እያሳወቀ ነው። ከዚህ ስልክ አካባቢ አይጋራም። ፖሊስ፦ ${EMERGENCY_NUMBERS.police}`,
    om: (n) => `Akeekkachiisni jalqabeera. SafeHer namoota ${n} beeksisaa jira. Bilbila kanaan bakki hin qoodamu. Poolisii: ${EMERGENCY_NUMBERS.police}`,
    ti: (n) => `መጠንቀቕታ ተጀሚሩ። SafeHer ን${n} ሰባት የፍልጥ ኣሎ። ካብዚ ስልኪ ቦታ ኣይካፈልን። ፖሊስ፦ ${EMERGENCY_NUMBERS.police}`,
  } as DF,
  noContacts: {
    en: `You have no trusted contacts yet. Choose 2 for a call back, or call ${EMERGENCY_NUMBERS.police} if in danger.`,
    am: `ገና የታመኑ ሰዎች የሉዎትም። ለመልሶ ጥሪ 2 ይምረጡ፣ አደጋ ላይ ከሆኑ ${EMERGENCY_NUMBERS.police} ይደውሉ።`,
    om: `Ammaaf namoota amantan hin qabdan. Bilbila deebiitiif 2 filadhaa, balaa keessa yoo jirtan ${EMERGENCY_NUMBERS.police} bilbilaa.`,
    ti: `ገና ዝእመኑ ሰባት የብልኩምን። ንመልሲ ጻውዒት 2 ምረጹ፣ ኣብ ሓደጋ እንተሎኹም ${EMERGENCY_NUMBERS.police} ደውሉ።`,
  } as D,
  unregistered: {
    en: `This number has no SafeHer contacts. Choose 2 for a call back. In danger call ${EMERGENCY_NUMBERS.police} or ${EMERGENCY_NUMBERS.ambulance}.`,
    am: `ይህ ቁጥር የSafeHer ሰዎች የሉትም። ለመልሶ ጥሪ 2 ይምረጡ። አደጋ ላይ ከሆኑ ${EMERGENCY_NUMBERS.police} ወይም ${EMERGENCY_NUMBERS.ambulance} ይደውሉ።`,
    om: `Lakkoofsi kun namoota SafeHer hin qabu. Bilbila deebiitiif 2 filadhaa. Balaa keessa yoo jirtan ${EMERGENCY_NUMBERS.police} ykn ${EMERGENCY_NUMBERS.ambulance} bilbilaa.`,
    ti: `እዚ ቁጽሪ ሰባት SafeHer የብሉን። ንመልሲ ጻውዒት 2 ምረጹ። ኣብ ሓደጋ እንተሎኹም ${EMERGENCY_NUMBERS.police} ወይ ${EMERGENCY_NUMBERS.ambulance} ደውሉ።`,
  } as D,
  notSent: {
    en: 'No alert was sent. Stay safe. Dial again any time.',
    am: 'ምንም ማንቂያ አልተላከም። ደህና ይሁኑ። በማንኛውም ጊዜ እንደገና ይደውሉ።',
    om: "Akeekkachiisni hin ergamne. Nagaan turaa. Yeroo kamiyyuu irra deebi'aa bilbilaa.",
    ti: 'መጠንቀቕታ ኣይተለኣኸን። ደሓን ኩኑ። ኣብ ዝኾነ እዋን ደጊምኩም ደውሉ።',
  } as D,
  callbackMenu: {
    en: 'Call back about:\n1 Urgent help\n2 Support or advice',
    am: 'የመልሶ ጥሪ ጉዳይ፦\n1 አስቸኳይ እርዳታ\n2 ድጋፍ ወይም ምክር',
    om: 'Bilbila deebii waa\'ee:\n1 Gargaarsa ariifachiisaa\n2 Deeggarsa ykn gorsa',
    ti: 'መልሲ ጻውዒት ብዛዕባ፦\n1 ህጹጽ ሓገዝ\n2 ደገፍ ወይ ምኽሪ',
  } as D,
  callbackDone: {
    en: 'Call back requested. A trained person will call this number. If unsafe to talk, do not answer — dial again later.',
    am: 'የመልሶ ጥሪ ተጠይቋል። የሰለጠነ ሰው ወደዚህ ቁጥር ይደውላል። መናገር ደህና ካልሆነ አይመልሱ — በኋላ እንደገና ይደውሉ።',
    om: "Bilbilli deebii gaafatameera. Namni leenji'e lakkoofsa kanatti bilbila. Dubbachuun nagaa yoo hin taane hin deebisinaa — booda irra deebi'aa bilbilaa.",
    ti: 'መልሲ ጻውዒት ተሓቲቱ። ዝሰልጠነ ሰብ ናብዚ ቁጽሪ ክድውል እዩ። ምዝራብ ውሑስ እንተዘይኮይኑ ኣይትመልሱ — ደሓር ደጊምኩም ደውሉ።',
  } as D,
  reportMenu: {
    en: 'What happened?\n1 Domestic\n2 Sexual\n3 Harassment\n4 Child abuse\n5 Trafficking\n6 Emotional\n7 Economic\n8 Other',
    am: 'ምን ተፈጠረ?\n1 የቤት ውስጥ\n2 ወሲባዊ\n3 ትንኮሳ\n4 በህጻናት ላይ\n5 የሰዎች ዝውውር\n6 ስሜታዊ\n7 ኢኮኖሚያዊ\n8 ሌላ',
    om: "Maaltu ta'e?\n1 Mana keessaa\n2 Saalaa\n3 Dararaa\n4 Daa'imman\n5 Daldala namaa\n6 Miiraa\n7 Diinagdee\n8 Kan biraa",
    ti: 'እንታይ ኣጋጢሙ?\n1 ውሽጢ ገዛ\n2 ጾታዊ\n3 ምትንኻፍ\n4 ቆልዑ\n5 ምስግጋር ሰባት\n6 ስምዒታዊ\n7 ቁጠባዊ\n8 ካልእ',
  } as D,
  reportConfirm: {
    en: 'Send an anonymous report? Only the type is saved. It is not sent to police.\n1 Yes\n2 No',
    am: 'ስም-አልባ ሪፖርት ይላክ? የሚቀመጠው ዓይነቱ ብቻ ነው። ለፖሊስ አይላክም።\n1 አዎ\n2 አይ',
    om: 'Gabaasa maqaa malee ergaa? Gosa qofatu kuufama. Poolisiif hin ergamu.\n1 Eeyyee\n2 Lakki',
    ti: 'ብዘይ ስም ጸብጻብ ይለኣኽ? ዓይነቱ ጥራይ ይዕቀብ። ንፖሊስ ኣይለኣኽን።\n1 እወ\n2 ኣይፋል',
  } as D,
  reportDone: {
    en: (ref, pin) => `Report received. Ref ${ref} PIN ${pin}. Keep them private to check status (option 5). You are not alone.`,
    am: (ref, pin) => `ሪፖርቱ ደርሷል። ማጣቀሻ ${ref} ፒን ${pin}። ሁኔታውን ለማየት (5) በሚስጥር ይያዙ። ብቻዎን አይደሉም።`,
    om: (ref, pin) => `Gabaasni gaheera. Wabii ${ref} PIN ${pin}. Haala ilaaluuf (5) iccitiin qabadhaa. Isin qofa miti.`,
    ti: (ref, pin) => `ጸብጻብ በጺሑ። መወከሲ ${ref} ፒን ${pin}። ኩነታት ንምርኣይ (5) ብምስጢር ሓዙ። በይንኹም ኣይኮንኩምን።`,
  } as DF,
  enterRef: { en: 'Enter your 8-digit report reference:', am: 'ባለ 8 አሃዝ የሪፖርት ማጣቀሻ ያስገቡ፦', om: 'Wabii gabaasaa lakkoofsa 8 galchaa:', ti: 'ባለ 8 ቁጽሪ መወከሲ ጸብጻብ ኣእትዉ፦' } as D,
  enterPin: { en: 'Enter your 6-digit PIN:', am: 'ባለ 6 አሃዝ ፒን ያስገቡ፦', om: 'PIN lakkoofsa 6 galchaa:', ti: 'ባለ 6 ቁጽሪ ፒን ኣእትዉ፦' } as D,
  status: {
    en: (s) => `Report status: ${s}`,
    am: (s) => `የሪፖርት ሁኔታ፦ ${s}`,
    om: (s) => `Haala gabaasaa: ${s}`,
    ti: (s) => `ኩነታት ጸብጻብ፦ ${s}`,
  } as DF,
  statusNames: {
    en: 'RECEIVED=Received|UNDER_REVIEW=Under review|SUPPORT_OFFERED=Support offered|CLOSED=Closed',
    am: 'RECEIVED=ደርሷል|UNDER_REVIEW=በግምገማ ላይ|SUPPORT_OFFERED=ድጋፍ ቀርቧል|CLOSED=ተዘግቷል',
    om: "RECEIVED=Gaheera|UNDER_REVIEW=Sakatta'amaa jira|SUPPORT_OFFERED=Deeggarsi dhiyaateera|CLOSED=Cufameera",
    ti: 'RECEIVED=በጺሑ|UNDER_REVIEW=ኣብ ግምገማ|SUPPORT_OFFERED=ደገፍ ቀሪቡ|CLOSED=ተዓጽዩ',
  } as D,
  notFound: { en: 'No report matches. Check the numbers and try again later.', am: 'የሚዛመድ ሪፖርት የለም። ቁጥሮቹን ያረጋግጡ።', om: 'Gabaasni walsimu hin jiru. Lakkoofsota mirkaneessaa.', ti: 'ዝሰማማዕ ጸብጻብ የለን። ቁጽርታት ኣረጋግጹ።' } as D,
  infoMenu: {
    en: 'Safety information\n1 In danger now\n2 Safety planning\n3 Your rights\n4 After sexual violence',
    am: 'የደህንነት መረጃ\n1 አሁን አደጋ ላይ\n2 የደህንነት እቅድ\n3 መብቶችዎ\n4 ከወሲባዊ ጥቃት በኋላ',
    om: 'Odeeffannoo nageenyaa\n1 Amma balaa keessa\n2 Karoora nageenyaa\n3 Mirga keessan\n4 Miidhaa saalaa booda',
    ti: 'ሓበሬታ ድሕንነት\n1 ሕጂ ኣብ ሓደጋ\n2 መደብ ድሕንነት\n3 መሰላትኩም\n4 ድሕሪ ጾታዊ ዓመጽ',
  } as D,
  servicesMenu: {
    en: 'Find support\n1 Health\n2 Legal\n3 Psychosocial\n4 Shelter\n5 Crisis centre\n6 Social\n7 Emergency\n8 GBV organisations',
    am: 'ድጋፍ ፈልግ\n1 ጤና\n2 ሕግ\n3 ሥነ-ልቦና\n4 መጠለያ\n5 የቀውስ ማዕከል\n6 ማህበራዊ\n7 አስቸኳይ\n8 የፆታ ጥቃት ድርጅቶች',
    om: 'Deeggarsa barbaadi\n1 Fayyaa\n2 Seeraa\n3 Xiinsammuu\n4 Bakka jireenyaa\n5 Giddugala rakkoo\n6 Hawaasaa\n7 Ariifachiisaa\n8 Dhaabbilee GBV',
    ti: 'ደገፍ ድለ\n1 ጥዕና\n2 ሕጊ\n3 ስነ-ኣእምሮ\n4 መዕቈቢ\n5 ማእከል ቅልውላው\n6 ማሕበራዊ\n7 ህጹጽ\n8 ትካላት ጾታዊ ዓመጽ',
  } as D,
  none: { en: 'No services listed yet for this category.', am: 'ለዚህ ዘርፍ ገና አገልግሎት አልተዘረዘረም።', om: 'Ramaddii kanaaf tajaajilli hin galmoofne.', ti: 'ንእዚ ዓይነት ገና ኣገልግሎት ኣይተዘርዘረን።' } as D,
  invalid: { en: 'Invalid choice. Please dial again.', am: 'ትክክል ያልሆነ ምርጫ። እንደገና ይደውሉ።', om: "Filannoo dogoggoraa. Irra deebi'aa bilbilaa.", ti: 'ጌጋ ምርጫ። ደጊምኩም ደውሉ።' } as D,
  bye: { en: 'Thank you. Stay safe.', am: 'እናመሰግናለን። ደህና ይሁኑ።', om: 'Galatoomaa. Nagaan turaa.', ti: 'የቐንየልና። ደሓን ኩኑ።' } as D,
};

const SERVICE_CATS: ServiceCategory[] = ['HEALTHCARE', 'LEGAL', 'COUNSELLING', 'SHELTER', 'CRISIS_CENTRE', 'SOCIAL_SUPPORT', 'EMERGENCY', 'GBV_ORGANIZATION'];
const REPORT_CATS: ReportCategory[] = ['DOMESTIC_VIOLENCE', 'SEXUAL_VIOLENCE', 'HARASSMENT', 'CHILD_ABUSE', 'TRAFFICKING', 'PSYCHOLOGICAL_ABUSE', 'ECONOMIC_ABUSE', 'OTHER'];
const LANG_BY_KEY: Record<string, Lang> = { '1': 'en', '2': 'om', '3': 'am', '4': 'ti' };
const LANG_MENU = 'SafeHer\n1 English\n2 Afaan Oromoo\n3 አማርኛ\n4 ትግርኛ';
const SAFETY_KEYS: Record<string, keyof typeof SAFETY> = { '1': 'inDanger', '2': 'plan', '3': 'rights', '4': 'health72' };

const statusName = (lang: Lang, s: string) => Object.fromEntries(L.statusNames[lang].split('|').map((p) => p.split('=')))[s] ?? s;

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
  return orgs.map((o) => `${o.isDemo ? '[DEMO] ' : ''}${o.name.replace(/^Demo: /, '')}${o.phone ? ' ' + o.phone : ''}`).join('\n').slice(0, 175);
}

async function triggerAlert(phoneNumber: string, lang: Lang, trigger: 'USSD' | 'SMS' | 'IVR') {
  const user = await findUserByPhone(phoneNumber);
  if (!user) return L.unregistered[lang];
  const contacts = await prisma.emergencyContact.count({ where: { userId: user.id, isActive: true } });
  if (!contacts) return L.noContacts[lang];
  // Feature phones: never assume GPS, so no location is shared.
  await activate(user.id, { trigger, shareLocation: false });
  return L.sent[lang](String(contacts));
}

async function callback(phoneNumber: string, lang: Lang, topic: 'EMERGENCY' | 'SUPPORT' | 'REPORT', channel: 'USSD' | 'SMS' | 'IVR') {
  try {
    await requestCallback({ phone: phoneNumber, language: lang, topic, channel });
    return L.callbackDone[lang];
  } catch {
    return L.invalid[lang];
  }
}

async function checkStatus(lang: Lang, ref: string, pin: string) {
  try {
    const r = await lookupAnonymous(ref, pin);
    return L.status[lang](statusName(lang, r.status));
  } catch (e) {
    return e instanceof ApiError && e.status === 429 ? L.invalid[lang] : L.notFound[lang];
  }
}

/** Pure function of the USSD state string. Returns the full gateway response ("CON …"/"END …"). */
export async function handleUssd(params: { phoneNumber: string; text: string }): Promise<string> {
  const parts = (params.text ?? '').split('*').filter((p) => p !== '');
  if (parts.length === 0) return `CON ${LANG_MENU}`;
  const lang = LANG_BY_KEY[parts[0]];
  if (!lang) return `END ${L.invalid.en}`;
  const [, a, b, c] = parts;
  if (a === undefined) return `CON ${L.menu[lang]}`;
  switch (a) {
    case '0':
      return `END ${L.bye[lang]}`;
    case '1':
      if (b === undefined) return `CON ${L.confirm[lang]}`;
      return b === '1' ? `END ${await triggerAlert(params.phoneNumber, lang, 'USSD')}` : `END ${L.notSent[lang]}`;
    case '2':
      if (b === undefined) return `CON ${L.callbackMenu[lang]}`;
      if (b !== '1' && b !== '2') return `END ${L.invalid[lang]}`;
      return `END ${await callback(params.phoneNumber, lang, b === '1' ? 'EMERGENCY' : 'SUPPORT', 'USSD')}`;
    case '3': {
      if (b === undefined) return `CON ${L.servicesMenu[lang]}`;
      const cat = SERVICE_CATS[Number(b) - 1];
      return cat ? `END ${await servicesText(cat, lang)}` : `END ${L.invalid[lang]}`;
    }
    case '4': {
      if (b === undefined) return `CON ${L.reportMenu[lang]}`;
      const cat = REPORT_CATS[Number(b) - 1];
      if (!cat) return `END ${L.invalid[lang]}`;
      if (c === undefined) return `CON ${L.reportConfirm[lang]}`;
      if (c !== '1') return `END ${L.bye[lang]}`;
      const r = await createKeypadReport(cat, 'USSD');
      return `END ${L.reportDone[lang](r.numericRef, r.pin)}`;
    }
    case '5':
      if (b === undefined) return `CON ${L.enterRef[lang]}`;
      if (c === undefined) return `CON ${L.enterPin[lang]}`;
      return `END ${await checkStatus(lang, b, c)}`;
    case '6': {
      if (b === undefined) return `CON ${L.infoMenu[lang]}`;
      const key = SAFETY_KEYS[b];
      return key ? `END ${t(SAFETY[key], lang)}` : `END ${L.invalid[lang]}`;
    }
    default:
      return `END ${L.invalid[lang]}`;
  }
}

// ---------------------------------------------------------------- SMS

type SmsAction = 'HELP' | 'INFO' | 'SERVICES' | 'CANCEL' | 'SAFE' | 'CALLBACK' | 'REPORT' | 'STATUS';
const BUILT_IN: Record<string, { action: SmsAction; lang: Lang }> = {
  HELP: { action: 'HELP', lang: 'en' },
  SOS: { action: 'HELP', lang: 'en' },
  'እርዳታ': { action: 'HELP', lang: 'am' },
  GARGAARSA: { action: 'HELP', lang: 'om' },
  'ሓገዝ': { action: 'HELP', lang: 'ti' },
  INFO: { action: 'INFO', lang: 'en' },
  SERVICES: { action: 'SERVICES', lang: 'en' },
  CANCEL: { action: 'CANCEL', lang: 'en' },
  SAFE: { action: 'SAFE', lang: 'en' },
  CALLBACK: { action: 'CALLBACK', lang: 'en' },
  CALL: { action: 'CALLBACK', lang: 'en' },
  REPORT: { action: 'REPORT', lang: 'en' },
  STATUS: { action: 'STATUS', lang: 'en' },
};

/** Built-in keywords plus SMS_EMERGENCY_KEYWORDS from configuration (all map to HELP). */
export function smsKeywords() {
  const extra = env.SMS_EMERGENCY_KEYWORDS.split(',').map((k) => k.trim().toUpperCase()).filter(Boolean);
  return { ...BUILT_IN, ...Object.fromEntries(extra.map((k) => [k, { action: 'HELP' as const, lang: 'en' as Lang }])) };
}

export const SMS_HELP_TEXT =
  'SafeHer SMS: HELP to alert your contacts, CALLBACK for a call back, REPORT to report anonymously, STATUS <ref> <pin>, INFO for safety tips, SERVICES for support, SAFE or CANCEL to end an alert.';

/** Inbound SMS keyword handler. Replies via the configured SMS adapter and returns the reply text. */
export async function handleInboundSms(params: { from: string; text: string }) {
  const words = (params.text ?? '').trim().split(/\s+/);
  const first = words[0] ?? '';
  const kws = smsKeywords();
  const kw = kws[first.toUpperCase()] ?? kws[first];
  const user = await findUserByPhone(params.from);
  const lang = asLang(kw && kw.lang !== 'en' ? kw.lang : user?.preferredLanguage);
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
    case 'CALLBACK':
      reply = await callback(params.from, lang, 'SUPPORT', 'SMS');
      break;
    case 'REPORT': {
      const cat = REPORT_CATS[Number(words[1]) - 1];
      if (!cat) {
        reply = `${L.reportMenu[lang].replace(/\n/g, ' ')} — reply REPORT <number>`.slice(0, 300);
        break;
      }
      const r = await createKeypadReport(cat, 'SMS');
      reply = L.reportDone[lang](r.numericRef, r.pin);
      break;
    }
    case 'STATUS':
      reply = words[1] && words[2] ? await checkStatus(lang, words[1], words[2]) : 'SafeHer: send STATUS <ref> <pin>';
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

// ---------------------------------------------------------------- IVR (voice menu)

const IVR = {
  language: 'SafeHer. For English press 1. Afaan Oromoo, press 2. Amharic, press 3. Tigrinya, press 4.',
  main: {
    en: 'Press 1 to alert your trusted contacts. Press 2 to request a call back. Press 3 to hear safety information. Press 9 to repeat.',
    am: 'የታመኑ ሰዎችዎን ለማሳወቅ 1 ይጫኑ። መልሶ እንዲደወልልዎ 2 ይጫኑ። የደህንነት መረጃ ለመስማት 3 ይጫኑ። ለመድገም 9 ይጫኑ።',
    om: "Namoota amantan beeksisuuf 1 tuqaa. Bilbila deebii gaafachuuf 2 tuqaa. Odeeffannoo nageenyaa dhaggeeffachuuf 3 tuqaa. Irra deebi'uuf 9 tuqaa.",
    ti: 'ንዝእመኑ ሰባት ንምሕባር 1 ጠውቑ። መልሲ ጻውዒት ንምሕታት 2 ጠውቑ። ሓበሬታ ድሕንነት ንምስማዕ 3 ጠውቑ። ንምድጋም 9 ጠውቑ።',
  } as D,
  confirm: {
    en: 'To send an alert to your trusted contacts, press 1. To go back, press 2.',
    am: 'ለታመኑ ሰዎችዎ ማንቂያ ለመላክ 1 ይጫኑ። ለመመለስ 2 ይጫኑ።',
    om: 'Namoota amantaniif akeekkachiisa erguuf 1 tuqaa. Deebi\'uuf 2 tuqaa.',
    ti: 'ንዝእመኑ ሰባት መጠንቀቕታ ንምልኣኽ 1 ጠውቑ። ንምምላስ 2 ጠውቑ።',
  } as D,
};

/**
 * IVR menu state machine (provider-neutral). `digits` is the cumulative DTMF path like USSD ("3*1*1").
 * Returns what the voice platform should say and whether to gather another digit.
 * A real provider (e.g. Africa's Talking Voice) needs a thin adapter translating this to its XML.
 * SafeWord recognition during a call is NOT implemented: it would require provider speech
 * recognition on the live call and is documented as future work.
 */
export async function handleIvr(params: { phoneNumber: string; digits: string }) {
  const parts = (params.digits ?? '').split('*').filter(Boolean);
  if (!parts.length) return { say: IVR.language, gather: true };
  const lang = LANG_BY_KEY[parts[0]];
  if (!lang) return { say: IVR.language, gather: true };
  const [, a, b] = parts;
  if (a === undefined || a === '9') return { say: IVR.main[lang], gather: true };
  if (a === '1') {
    if (b === undefined) return { say: IVR.confirm[lang], gather: true };
    if (b === '1') return { say: await triggerAlert(params.phoneNumber, lang, 'IVR'), gather: false };
    return { say: IVR.main[lang], gather: true };
  }
  if (a === '2') return { say: await callback(params.phoneNumber, lang, 'EMERGENCY', 'IVR'), gather: false };
  if (a === '3') return { say: `${t(SAFETY.inDanger, lang)} ${t(SAFETY.plan, lang)}`, gather: false };
  return { say: IVR.main[lang], gather: true };
}
