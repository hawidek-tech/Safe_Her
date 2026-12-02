/**
 * Curated, short safety content used by USSD, SMS and the assistant's fallback mode.
 * Critical guidance comes from here, not from generative AI.
 * IMPORTANT: Amharic, Afaan Oromoo and Tigrinya strings are draft translations and must be
 * reviewed by native speakers with GBV-sector expertise before production use.
 * Emergency numbers are Ethiopia's widely published short codes; confirm locally before launch.
 */
export type Lang = 'en' | 'am' | 'om' | 'ti';
export const LANGS: Lang[] = ['en', 'am', 'om', 'ti'];
export const asLang = (l?: string): Lang => (LANGS.includes(l as Lang) ? (l as Lang) : 'en');

export const EMERGENCY_NUMBERS = { police: '991', ambulance: '907', fire: '939' };

type Dict = Record<Lang, string>;

export const SAFETY = {
  inDanger: {
    en: 'If you are in danger now: move to a safer place if you can, call 991 (police) or 907 (ambulance), or use SOS to alert your trusted contacts.',
    am: 'አሁን አደጋ ላይ ከሆኑ፦ ከቻሉ ወደ ደህንነቱ የተጠበቀ ቦታ ይሂዱ፣ 991 (ፖሊስ) ወይም 907 (አምቡላንስ) ይደውሉ፣ ወይም የታመኑ ሰዎችዎን ለማሳወቅ SOS ይጠቀሙ።',
    om: 'Amma balaa keessa yoo jirtan: yoo dandeessan gara bakka nagaa deemaa, 991 (poolisii) ykn 907 (ambulaansii) bilbilaa, ykn namoota amantan beeksisuuf SOS fayyadamaa.',
    ti: 'ሕጂ ኣብ ሓደጋ እንተሎኹም፦ እንተኽኢልኩም ናብ ውሑስ ቦታ ኪዱ፣ 991 (ፖሊስ) ወይ 907 (ኣምቡላንስ) ደውሉ፣ ወይ ንዝኣመንኩምዎም ሰባት ንምሕባር SOS ተጠቐሙ።',
  } as Dict,
  plan: {
    en: 'Safety planning: keep important documents, some money and a charged phone ready; agree a code word with someone you trust; know the nearest safe place.',
    am: 'የደህንነት እቅድ፦ አስፈላጊ ሰነዶችን፣ ትንሽ ገንዘብና የተሞላ ስልክ ያዘጋጁ፤ ከሚያምኑት ሰው ጋር ሚስጥራዊ ቃል ይስማሙ፤ በአቅራቢያ ያለ ደህና ቦታ ይወቁ።',
    om: "Karoora nageenyaa: galmeewwan barbaachisoo, maallaqa xiqqaa fi bilbila chaarjii qabu qopheessaa; nama amantan waliin jecha iccitii walii galaa; bakka nagaa dhihoo jiru beekaa.",
    ti: 'መደብ ድሕንነት፦ ኣገደስቲ ሰነዳት፣ ቁሩብ ገንዘብን ዝተመልአ ስልክን ኣዳልዉ፤ ምስ እትኣምንዎ ሰብ ምስጢራዊ ቃል ተሰማምዑ፤ ኣብ ቀረባ ዘሎ ውሑስ ቦታ ፍለጡ።',
  } as Dict,
  rights: {
    en: 'Violence is never your fault. You have the right to health care, legal help and to be treated with respect. You decide whether and when to report.',
    am: 'ጥቃት በፍጹም የእርስዎ ጥፋት አይደለም። የጤና አገልግሎት፣ የሕግ ድጋፍ የማግኘትና በክብር የመስተናገድ መብት አለዎት። ሪፖርት ማድረግ አለማድረግን እርስዎ ይወስናሉ።',
    om: "Miidhaan yoomiyyuu dogoggora keessan miti. Tajaajila fayyaa, gargaarsa seeraa argachuu fi kabajaan qabamuuf mirga qabdu. Gabaasuu fi yeroo gabaastan isin murteessitu.",
    ti: 'ዓመጽ ፈጺሙ ናትኩም ጌጋ ኣይኮነን። ናይ ጥዕና ኣገልግሎት፣ ሕጋዊ ሓገዝን ብኽብሪ ምትሓዝን መሰል ኣለኩም። ጸብጻብ ምቕራብ ዘይምቕራብ ንስኹም ትውስኑ።',
  } as Dict,
  health72: {
    en: 'After sexual violence, getting to a health facility within 72 hours helps prevent HIV and pregnancy. Care is available even if you do not report to police.',
    am: 'ከወሲባዊ ጥቃት በኋላ በ72 ሰዓት ውስጥ ጤና ተቋም መድረስ ኤች.አይ.ቪና እርግዝናን ለመከላከል ይረዳል። ለፖሊስ ሪፖርት ባያደርጉም ሕክምና ማግኘት ይችላሉ።',
    om: "Miidhaa saalaa booda sa'aatii 72 keessatti dhaabbata fayyaa geessuun HIV fi ulfa ittisuuf gargaara. Poolisitti gabaasuu baattanis tajaajila argachuu dandeessu.",
    ti: 'ድሕሪ ጾታዊ ዓመጽ ኣብ ውሽጢ 72 ሰዓት ናብ ትካል ጥዕና ምብጻሕ ኤች.ኣይ.ቪን ጥንሲን ንምክልኻል ይሕግዝ። ንፖሊስ ጸብጻብ እንተዘይኣቕረብኩም እውን ክንክን ክትረኽቡ ትኽእሉ።',
  } as Dict,
};

export const t = (d: Dict, l: Lang) => d[l] ?? d.en;
