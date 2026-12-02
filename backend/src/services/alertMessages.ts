/**
 * SMS texts sent to emergency contacts. Kept short (single SMS segment where possible),
 * contain no details about violence, and never include report content.
 * NOTE: am/om/ti strings need native-speaker review before production use.
 */
type Lang = 'en' | 'am' | 'om' | 'ti';

const T = {
  alert: {
    en: (who: string) => `SafeHer alert: ${who} has asked for help. Please try to reach them now.`,
    am: (who: string) => `SafeHer ማንቂያ፦ ${who} እርዳታ ጠይቀዋል። እባክዎ አሁን ያግኟቸው።`,
    om: (who: string) => `Akeekkachiisa SafeHer: ${who} gargaarsa gaafataniiru. Maaloo amma isaan qunnamaa.`,
    ti: (who: string) => `መጠንቀቕታ SafeHer፦ ${who} ሓገዝ ሓቲቶም። በጃኹም ሕጂ ርኸብዎም።`,
  },
  location: {
    en: (url: string) => ` Location (temporary link): ${url}`,
    am: (url: string) => ` አካባቢ (ጊዜያዊ ሊንክ)፦ ${url}`,
    om: (url: string) => ` Bakka (liinkii yeroo): ${url}`,
    ti: (url: string) => ` ቦታ (ግዝያዊ ሊንክ)፦ ${url}`,
  },
  cancel: {
    en: (who: string) => `SafeHer update: ${who} cancelled the earlier alert.`,
    am: (who: string) => `SafeHer ማሻሻያ፦ ${who} ቀደም ያለውን ማንቂያ ሰርዘዋል።`,
    om: (who: string) => `Odeeffannoo SafeHer: ${who} akeekkachiisa duraa haqaniiru.`,
    ti: (who: string) => `ሓበሬታ SafeHer፦ ${who} ዝቐደመ መጠንቀቕታ ሰሪዞም።`,
  },
  resolve: {
    en: (who: string) => `SafeHer update: ${who} has marked themselves as safe.`,
    am: (who: string) => `SafeHer ማሻሻያ፦ ${who} ደህና መሆናቸውን አሳውቀዋል።`,
    om: (who: string) => `Odeeffannoo SafeHer: ${who} nagaa ta'uu isaanii beeksisaniiru.`,
    ti: (who: string) => `ሓበሬታ SafeHer፦ ${who} ደሓን ምዃኖም ሓቢሮም።`,
  },
  someone: {
    en: 'someone who trusts you',
    am: 'እርስዎን የሚያምኑ ሰው',
    om: 'nama isin amanu',
    ti: 'ዝኣምነኩም ሰብ',
  },
};

const lang = (l: string): Lang => (['en', 'am', 'om', 'ti'].includes(l) ? (l as Lang) : 'en');

export const alertText = (l: string, who: string | null, url?: string) =>
  T.alert[lang(l)](who ?? T.someone[lang(l)]) + (url ? T.location[lang(l)](url) : '');
export const cancelText = (l: string, who: string | null) => T.cancel[lang(l)](who ?? T.someone[lang(l)]);
export const resolveText = (l: string, who: string | null) => T.resolve[lang(l)](who ?? T.someone[lang(l)]);
