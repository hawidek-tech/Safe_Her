import { asLang, SAFETY, t, type Lang } from '../safetyContent.js';

/**
 * Curated, rule-based assistant. Default provider and the safety fallback for the AI provider.
 * Every answer here is pre-written (no generation), so it cannot invent services or give
 * unsafe advice. am/om/ti text is draft translation pending native-speaker review.
 */

export interface Suggestion {
  labelKey: string;
  to: string;
}

interface Intent {
  id: string;
  keywords: string[];
  reply: Record<Lang, string>;
  suggestions: Suggestion[];
}

const INTENTS: Intent[] = [
  {
    id: 'sos',
    keywords: ['sos', 'emergency', 'alert', 'danger', 'button', 'አስቸኳይ', 'ማንቂያ', 'አደጋ', 'balaa', 'akeekkachiisa', 'ariifachiisaa', 'ሓደጋ', 'ህጹጽ'],
    reply: {
      en: 'SOS sends an alert to the trusted contacts you chose. Press and hold the SOS button (or tap it three times quickly). You decide whether your location is included. SafeHer does not contact police automatically — call 991 if you need police.',
      am: 'SOS ለመረጧቸው የታመኑ ሰዎች ማንቂያ ይልካል። የSOS ቁልፍን ተጭነው ይያዙ (ወይም በፍጥነት ሦስት ጊዜ ይንኩ)። አካባቢዎ ይካተት እንደሆነ እርስዎ ይወስናሉ። SafeHer ፖሊስን በራሱ አያገኝም — ፖሊስ ካስፈለገ 991 ይደውሉ።',
      om: "SOS namoota amantan filattaniif akeekkachiisa erga. Qabduu SOS dhiibaa qabadhaa (ykn si'a sadii dafaa tuqaa). Bakki keessan akka dabalatu isin murteessitu. SafeHer ofumaan poolisii hin qunnamu — poolisii yoo barbaaddan 991 bilbilaa.",
      ti: 'SOS ንዝመረጽኩምዎም ዝእመኑ ሰባት መጠንቀቕታ ይሰድድ። መጠወቒ SOS ጸቒጥኩም ሓዙ (ወይ ብቕልጡፍ ሰለስተ ግዜ ጠውቑ)። ቦታኹም ይካተት እንተኾይኑ ንስኹም ትውስኑ። SafeHer ብገዛእ ርእሱ ፖሊስ ኣይረክብን — ፖሊስ እንተደሊኹም 991 ደውሉ።',
    },
    suggestions: [{ labelKey: 'nav.emergency', to: '/dashboard/emergency' }, { labelKey: 'nav.contacts', to: '/dashboard/contacts' }],
  },
  {
    id: 'report',
    keywords: ['report', 'reporting', 'complain', 'tell someone', 'ሪፖርት', 'ጥቆማ', 'gabaas', 'ጸብጻብ'],
    reply: {
      en: 'Reporting is your choice — there is no pressure. A SafeHer report is confidential: it is not sent to police or any organisation unless you choose to share it in a referral. You can report anonymously and only share what you want. You will get a reference code.',
      am: 'ሪፖርት ማድረግ የእርስዎ ምርጫ ነው — ምንም ጫና የለም። የSafeHer ሪፖርት ሚስጥራዊ ነው፤ በሪፈራል ለማጋራት ካልመረጡ በቀር ለፖሊስም ሆነ ለማንኛውም ድርጅት አይላክም። ማንነትዎን ሳይገልጹ ሪፖርት ማድረግና የፈለጉትን ብቻ ማጋራት ይችላሉ። የማጣቀሻ ኮድ ያገኛሉ።',
      om: "Gabaasuun filannoo keessani — dhiibbaan hin jiru. Gabaasni SafeHer iccitiidha: yoo riferaalaan qooduu filattan malee poolisii ykn dhaabbata kamiifuu hin ergamu. Maqaa malee gabaasuu fi waan barbaaddan qofa qooduu dandeessu. Koodii wabii ni argattu.",
      ti: 'ጸብጻብ ምቕራብ ናይ ባዕልኹም ምርጫ እዩ — ጸቕጢ የለን። ጸብጻብ SafeHer ምስጢራዊ እዩ፤ ብሪፈራል ከተካፍሉ እንተዘይመሪጽኩም ንፖሊስ ወይ ንዝኾነ ትካል ኣይለኣኽን። ስምኩም ከይገለጽኩም ጸብጻብ ከተቕርቡን ዝደለኹምዎ ጥራይ ከተካፍሉን ትኽእሉ። ኮድ መወከሲ ክትረኽቡ ኢኹም።',
    },
    suggestions: [{ labelKey: 'nav.newReport', to: '/dashboard/reports/new' }, { labelKey: 'nav.reports', to: '/dashboard/reports' }],
  },
  {
    id: 'services',
    keywords: ['service', 'organisation', 'organization', 'support', 'help near', 'find', 'directory', 'shelter', 'safe house', 'counsel', 'lawyer', 'legal', 'health', 'clinic', 'hospital', 'አገልግሎት', 'ድርጅት', 'መጠለያ', 'ሕግ', 'ጤና', 'ምክር', 'tajaajila', 'dhaabbata', 'seera', 'fayyaa', 'gorsa', 'ኣገልግሎት', 'ትካል', 'መዕቈቢ', 'ሕጊ', 'ጥዕና', 'ምኽሪ'],
    reply: {
      en: 'The Support Services directory lists organisations by category: healthcare, legal help, counselling, shelters, crisis centres, social support and emergency services. Only listings marked "Verified" have been checked by SafeHer. Listings marked "Demo" are examples, not real organisations.',
      am: 'የድጋፍ አገልግሎቶች ማውጫ ድርጅቶችን በዘርፍ ይዘረዝራል፦ ጤና፣ የሕግ ድጋፍ፣ ምክር፣ መጠለያ፣ የቀውስ ማዕከላት፣ ማህበራዊ ድጋፍና አስቸኳይ አገልግሎቶች። "የተረጋገጠ" የተባሉት ብቻ በSafeHer ተፈትሸዋል። "ማሳያ" የተባሉት እውነተኛ ድርጅቶች አይደሉም።',
      om: "Galmeen Tajaajila Deeggarsaa dhaabbilee ramaddiidhaan tarreessa: fayyaa, gargaarsa seeraa, gorsa, bakka jireenyaa, giddugala rakkoo, deeggarsa hawaasaa fi tajaajila ariifachiisaa. Kanneen \"Mirkanaa'e\" jedhaman qofatu SafeHer'n sakatta'ame. Kanneen \"Fakkeenya\" jedhaman dhaabbilee dhugaa miti.",
      ti: 'መዝገብ ኣገልግሎታት ደገፍ ትካላት ብዓይነት ይዝርዝር፦ ጥዕና፣ ሕጋዊ ሓገዝ፣ ምኽሪ፣ መዕቈቢ፣ ማእከላት ቅልውላው፣ ማሕበራዊ ደገፍን ህጹጽ ኣገልግሎትን። "ዝተረጋገጸ" ዝተባህሉ ጥራይ ብSafeHer ተፈቲሾም። "ኣብነት" ዝተባህሉ ናይ ሓቂ ትካላት ኣይኮኑን።',
    },
    suggestions: [{ labelKey: 'nav.services', to: '/dashboard/services' }],
  },
  {
    id: 'referral',
    keywords: ['referral', 'refer', 'connect me', 'request help', 'ሪፈራል', 'ማገናኘት', 'riferaal', 'walqunnamsiisi', 'ሪፈራል'],
    reply: {
      en: 'A referral asks an organisation to contact or assist you. Before sending, SafeHer shows exactly what will be shared, and nothing is shared without your consent. Your reports are not attached unless you tick that option. You can withdraw a referral at any time.',
      am: 'ሪፈራል አንድ ድርጅት እንዲያገኝዎ ወይም እንዲረዳዎ ይጠይቃል። ከመላኩ በፊት SafeHer በትክክል ምን እንደሚጋራ ያሳያል፤ ያለእርስዎ ፈቃድ ምንም አይጋራም። ያንን አማራጭ ካልመረጡ ሪፖርቶችዎ አይያያዙም። በማንኛውም ጊዜ ሪፈራሉን መሰረዝ ይችላሉ።',
      om: "Riferaalli dhaabbanni tokko akka isin qunnamu ykn isin gargaaru gaafata. Osoo hin ergin dura SafeHer waan qoodamu sirriitti agarsiisa; hayyama keessan malee homtuu hin qoodamu. Filannoo sana yoo hin filanne gabaasni keessan hin maxxanfamu. Yeroo kamiyyuu riferaala deebisuu dandeessu.",
      ti: 'ሪፈራል ሓደ ትካል ክረኽበኩም ወይ ክሕግዘኩም ይሓትት። ቅድሚ ምልኣኹ SafeHer እንታይ ከም ዝካፈል ብልክዕ የርኢ፤ ብዘይ ፍቓድኩም ዋላ ሓንቲ ኣይካፈልን። ነቲ ምርጫ እንተዘይመሪጽኩም ጸብጻባትኩም ኣይተሓሓዙን። ኣብ ዝኾነ እዋን ሪፈራል ክትስሕቡ ትኽእሉ።',
    },
    suggestions: [{ labelKey: 'nav.services', to: '/dashboard/services' }, { labelKey: 'nav.referrals', to: '/dashboard/referrals' }],
  },
  {
    id: 'privacy',
    keywords: ['privacy', 'private', 'secret', 'safe to use', 'quick exit', 'hide', 'history', 'monitor', 'ግላዊ', 'ሚስጥር', 'ደብቅ', 'iccitii', 'dhoks', 'ምስጢር', 'ሕቡእ'],
    reply: {
      en: 'Your reports, contacts and location are encrypted and only shared with your consent. "Quick Exit" (or pressing Esc twice) immediately leaves SafeHer for a neutral page — but it does not erase your browser history or protect against monitoring software. If someone checks your device, consider using a private window or a trusted person\'s phone.',
      am: 'ሪፖርቶችዎ፣ የሚያምኗቸው ሰዎችና አካባቢዎ ተመስጥረዋል፤ በፈቃድዎ ብቻ ይጋራሉ። "ፈጣን መውጫ" (ወይም Esc ሁለት ጊዜ) ወዲያውኑ ወደ ገለልተኛ ገጽ ይወስድዎታል — ነገር ግን የአሳሽ ታሪክዎን አያጠፋም፤ ከክትትል ሶፍትዌርም አይከላከልም። መሣሪያዎን የሚፈትሽ ሰው ካለ የግል መስኮት ወይም የሚያምኑት ሰው ስልክ ይጠቀሙ።',
      om: "Gabaasni, namoonni amantan fi bakki keessan iccitiidhaan kuufamu; hayyama keessaniin qofa qoodamu. \"Ba'iinsa Ariifachiisaa\" (ykn Esc si'a lama) battaluma gara fuula giddu-galeessaatti isin geessa — garuu seenaa barbaadduu hin haqu, sooftiweerii hordoffii irraas hin eegu. Namni meeshaa keessan sakatta'u yoo jiraate foddaa dhuunfaa ykn bilbila nama amantanii fayyadamaa.",
      ti: 'ጸብጻባትኩም፣ ዝእመኑ ሰባትኩምን ቦታኹምን ብምስጢር ይዕቀቡ፤ ብፍቓድኩም ጥራይ ይካፈሉ። "ቅልጡፍ መውጽኢ" (ወይ Esc ክልተ ግዜ) ብቕጽበት ናብ ገለልተኛ ገጽ የውጽኣኩም — ግን ታሪኽ መርበብ ኣይድምስስን፤ ካብ ሶፍትዌር ክትትል እውን ኣይከላኸልን። መሳርሒኹም ዝፍትሽ ሰብ እንተሎ ብሕታዊ መስኮት ወይ ስልኪ ዝእመን ሰብ ተጠቐሙ።',
    },
    suggestions: [{ labelKey: 'nav.privacy', to: '/privacy' }, { labelKey: 'nav.settings', to: '/dashboard/settings' }],
  },
  {
    id: 'contacts',
    keywords: ['contact', 'trusted', 'family', 'friend', 'ሰዎች', 'ቤተሰብ', 'ጓደኛ', 'maatii', 'hiriyaa', 'qunnamtii', 'ስድራ', 'ዓርኪ'],
    reply: {
      en: 'Trusted contacts are people who receive your SOS alerts. You can add up to five, choose how each is notified, and decide who may receive your location. Contacts never see your reports.',
      am: 'የታመኑ ሰዎች የSOS ማንቂያዎን የሚቀበሉ ናቸው። እስከ አምስት ማከል፣ እያንዳንዳቸው እንዴት እንደሚያውቁ መምረጥ፣ እና አካባቢዎን ማን እንደሚያገኝ መወሰን ይችላሉ። ሪፖርቶችዎን በፍጹም አያዩም።',
      om: "Namoonni amantan akeekkachiisa SOS keessan kan fudhataniidha. Hanga shanii galchuu, tokkoon tokkoon isaanii akkamitti akka beeksifaman filachuu, fi eenyu bakka keessan akka argatu murteessuu dandeessu. Gabaasa keessan gonkumaa hin argan.",
      ti: 'ዝእመኑ ሰባት መጠንቀቕታ SOS ዝቕበሉ እዮም። ክሳብ ሓሙሽተ ክትውስኹ፣ ነፍሲ ወከፎም ብኸመይ ከም ዝሕበሩ ክትመርጹ፣ ቦታኹም መን ከም ዝረክብ ክትውስኑ ትኽእሉ። ጸብጻባትኩም ፈጺሞም ኣይርእዩን።',
    },
    suggestions: [{ labelKey: 'nav.contacts', to: '/dashboard/contacts' }],
  },
  {
    id: 'featurephone',
    keywords: ['ussd', 'sms', 'feature phone', 'no internet', 'offline', 'basic phone', 'ኢንተርኔት', 'interneetii', 'ኢንተርነት'],
    reply: {
      en: 'Without internet you can still read the saved safety information in SafeHer. Alerts, location sharing and referrals need a connection. On a basic phone, SafeHer is designed to work by SMS (send HELP) and USSD — these need a telecom partner and are shown as a simulation in this version.',
      am: 'ያለ ኢንተርኔት በSafeHer የተቀመጠውን የደህንነት መረጃ ማንበብ ይችላሉ። ማንቂያ፣ አካባቢ ማጋራትና ሪፈራል ግንኙነት ይፈልጋሉ። በመደበኛ ስልክ SafeHer በSMS (HELP ይላኩ) እና በUSSD እንዲሠራ ተዘጋጅቷል — እነዚህ የቴሌኮም አጋር ይፈልጋሉ፤ በዚህ ስሪት እንደ ማሳያ ቀርበዋል።',
      om: "Interneetii malee odeeffannoo nageenyaa kuufame SafeHer keessatti dubbisuu dandeessu. Akeekkachiisni, bakka qooduu fi riferaalli walqunnamtii barbaadu. Bilbila salphaa irratti SafeHer SMS (HELP ergaa) fi USSD'n akka hojjetu qophaa'e — kunniin michuu telekoomii barbaadu; gosa kana keessatti fakkeenyaan agarsiifamu.",
      ti: 'ብዘይ ኢንተርነት ኣብ SafeHer ዝተዓቀበ ሓበሬታ ድሕንነት ከተንብቡ ትኽእሉ። መጠንቀቕታ፣ ምክፋል ቦታን ሪፈራልን ርክብ የድልዮም። ኣብ ቀሊል ስልኪ SafeHer ብSMS (HELP ስደዱ)ን USSDን ክሰርሕ ተዳልዩ — እዚኦም መሻርኽቲ ቴሌኮም የድልዮም፤ ኣብዚ ስሪት ከም ኣብነት ቀሪቦም።',
    },
    suggestions: [{ labelKey: 'nav.offline', to: '/safety' }, { labelKey: 'nav.simulator', to: '/simulator' }],
  },
  {
    id: 'voice',
    keywords: ['voice', 'phrase', 'speak', 'microphone', 'listen', 'ድምፅ', 'ማይክሮፎን', 'sagalee', 'ድምጺ'],
    reply: {
      en: 'Voice activation listens for your private phrase only while SafeHer is open and you have switched listening on — a visible indicator shows when the microphone is active. Phones do not allow websites to listen in the background. SafeHer never records conversations without your separate consent.',
      am: 'የድምፅ ማስጀመሪያ የግል ሐረግዎን የሚያዳምጠው SafeHer ክፍት ሆኖ ማዳመጥን ሲያበሩ ብቻ ነው — ማይክሮፎኑ ሲሠራ የሚታይ ምልክት አለ። ስልኮች ድረ-ገጾች ከበስተጀርባ እንዲያዳምጡ አይፈቅዱም። SafeHer ያለ ተለየ ፈቃድዎ ንግግርን በፍጹም አይቀዳም።',
      om: "Kaasaan sagaleen jecha keessan isa dhuunfaa kan dhaggeeffatu SafeHer banamee dhaggeeffachuu yoo kaaftan qofa — maaykiroofoonni yoo hojjetu mallattoon mul'atu ni jira. Bilbilli marsariitiin duubaan akka dhaggeeffatu hin hayyamu. SafeHer hayyama addaa keessan malee haasaa gonkumaa hin waraabu.",
      ti: 'ምጅማር ብድምጺ ንብሕታዊ ሓረግኩም ዝሰምዖ SafeHer ክፉት ኮይኑ ምስማዕ ምስ ኣበራኹም ጥራይ እዩ — ማይክሮፎን ክሰርሕ ከሎ ዝርአ ምልክት ኣሎ። ስልክታት መርበባት ብድሕሪት ክሰምዑ ኣየፍቅዱን። SafeHer ብዘይ ፍሉይ ፍቓድኩም ዘረባ ፈጺሙ ኣይቀድሕን።',
    },
    suggestions: [{ labelKey: 'nav.settings', to: '/dashboard/settings' }],
  },
  {
    id: 'health',
    keywords: ['rape', 'sexual', 'pregnan', 'hiv', 'pep', '72', 'አስገድዶ', 'ወሲባዊ', 'እርግዝና', 'saal', 'ulfa', 'ጾታዊ', 'ጥንሲ'],
    reply: {
      en: SAFETY.health72.en + ' You can find health facilities in Support Services.',
      am: SAFETY.health72.am + ' የጤና ተቋማትን በድጋፍ አገልግሎቶች ውስጥ ማግኘት ይችላሉ።',
      om: SAFETY.health72.om + ' Dhaabbilee fayyaa Tajaajila Deeggarsaa keessatti argachuu dandeessu.',
      ti: SAFETY.health72.ti + ' ትካላት ጥዕና ኣብ ኣገልግሎታት ደገፍ ክትረኽቡ ትኽእሉ።',
    },
    suggestions: [{ labelKey: 'nav.services', to: '/dashboard/services?category=HEALTHCARE' }],
  },
  {
    id: 'plan',
    keywords: ['plan', 'leave', 'prepare', 'escape', 'ዕቅድ', 'እቅድ', 'karoora', 'መደብ'],
    reply: { en: SAFETY.plan.en, am: SAFETY.plan.am, om: SAFETY.plan.om, ti: SAFETY.plan.ti },
    suggestions: [{ labelKey: 'nav.safetyPlan', to: '/dashboard/safety-plan' }, { labelKey: 'nav.offline', to: '/safety' }],
  },
  {
    id: 'digital',
    keywords: ['online', 'phone hacked', 'hacked', 'photos', 'images', 'picture', 'sextortion', 'stalk', 'tracking me', 'spy', 'password', 'facebook', 'telegram', 'tiktok', 'ኦንላይን', 'ፎቶ', 'ምስል', 'suuraa', 'ስእሊ'],
    reply: {
      en: 'Online abuse is real abuse and it is not your fault. The Digital safety page explains stalking, harassment, image abuse, sextortion and account safety. Changing passwords or blocking someone can alert them, so plan changes with a support worker if you think you are being watched. SafeHer never asks you to upload intimate images.',
      am: 'የኢንተርኔት ጥቃት እውነተኛ ጥቃት ነው፤ የእርስዎ ጥፋት አይደለም። የዲጂታል ደህንነት ገጽ ስለ ማሳደድ፣ ትንኮሳ፣ የምስል ጥቃት፣ ወሲባዊ ማስፈራሪያና የመለያ ደህንነት ያብራራል። የይለፍ ቃል መቀየር ወይም ማገድ ሊያሳውቀው ይችላል፤ ክትትል እየተደረገብዎ ከሆነ ከድጋፍ ባለሙያ ጋር ያቅዱ። SafeHer የግል ምስሎችን እንዲጭኑ በፍጹም አይጠይቅም።',
      om: "Miidhaan interneetii miidhaa dhugaati, dogoggora keessan miti. Fuulli Nageenya dijitaalaa waa'ee hordoffii, dararaa, miidhaa suuraa fi nageenya herregaa ibsa. Jecha icciitii jijjiiruun ykn dhorkuun isa beeksisuu danda'a; yoo hordofamtan hojjetaa deeggarsaa waliin karoorfadhaa. SafeHer suuraa dhuunfaa akka galchitan gonkumaa hin gaafatu.",
      ti: 'ዓመጽ ኢንተርነት ናይ ሓቂ ዓመጽ እዩ፤ ናትኩም ጌጋ ኣይኮነን። ገጽ ዲጂታላዊ ድሕንነት ብዛዕባ ክትትል፣ ምትንኻፍ፣ ዓመጽ ስእልን ድሕንነት ሕሳብን ይገልጽ። ቃል ምሕላፍ ምቕያር ወይ ምእጋድ ከፍልጦ ይኽእል፤ ክትትል እንተሃልዩ ምስ ሰራሕተኛ ደገፍ መደቡ። SafeHer ብሕታዊ ስእልታት ክትጽዕኑ ፈጺሙ ኣይሓትትን።',
    },
    suggestions: [{ labelKey: 'nav.digitalSafety', to: '/digital-safety' }],
  },
  {
    id: 'responder',
    keywords: ['responder', 'volunteer', 'someone to come', 'come to me', 'ምላሽ ሰጪ', 'በጎ ፈቃደኛ', 'tola ooltuu', 'deebii kennaa', 'ወለንተኛ', 'መላሲ'],
    reply: {
      en: 'If you turn it on in Settings, your SOS can also ask ONE trained, verified responder near you. Only verified people are asked, they see your area only after accepting, and their access ends when the alert closes. In this demo responders are fictional, so nobody will actually come. In danger, call 991.',
      am: 'በቅንብሮች ውስጥ ካበሩት SOSዎ በአቅራቢያዎ ያለ አንድ የሰለጠነ የተረጋገጠ ምላሽ ሰጪም ሊጠይቅ ይችላል። የሚጠየቁት የተረጋገጡ ብቻ ናቸው፤ አካባቢዎን የሚያዩት ከተቀበሉ በኋላ ብቻ ነው፤ ማንቂያው ሲዘጋ መዳረሻቸው ያበቃል። በዚህ ማሳያ ምላሽ ሰጪዎቹ ምናባዊ ናቸው። አደጋ ላይ ከሆኑ 991 ይደውሉ።',
      om: "Qindaa'ina keessatti yoo bantan, SOS keessan deebii kennaa leenji'e fi mirkanaa'e TOKKO isin bira jiru gaafachuu danda'a. Kan mirkanaa'an qofatu gaafatama; erga fudhatanii booda qofa naannoo keessan argu; akeekkachiisni yoo cufamu seensi isaanii dhaabata. Fakkeenya kana keessatti deebii kennitoonni kan uumamaniidha. Balaa keessa yoo jirtan 991 bilbilaa.",
      ti: 'ኣብ ቅጥዒታት እንተኣበርኩሞ፣ SOS ኩም ኣብ ቀረባኹም ዘሎ ሓደ ዝሰልጠነን ዝተረጋገጸን መላሲ እውን ክሓትት ይኽእል። ዝሕተቱ ዝተረጋገጹ ጥራይ እዮም፤ ከባቢኹም ዝርእዩ ድሕሪ ምቕባል ጥራይ እዩ፤ መጠንቀቕታ ምስ ተዓጽወ ምእታዎም ይውዳእ። ኣብዚ ኣብነት መለስቲ ምናባውያን እዮም። ኣብ ሓደጋ እንተሎኹም 991 ደውሉ።',
    },
    suggestions: [{ labelKey: 'nav.settings', to: '/dashboard/settings' }, { labelKey: 'nav.emergency', to: '/dashboard/emergency' }],
  },
  {
    id: 'blame',
    keywords: ['my fault', 'deserve', 'ashamed', 'shame', 'ጥፋቴ', 'ሀፍረት', 'dogoggora koo', 'qaanii', 'ጌጋይ', 'ሕፍረት'],
    reply: {
      en: SAFETY.rights.en + ' If you would like to talk to someone, counselling services are listed in Support Services.',
      am: SAFETY.rights.am + ' ከሰው ጋር መነጋገር ከፈለጉ የምክር አገልግሎቶች በድጋፍ አገልግሎቶች ውስጥ ተዘርዝረዋል።',
      om: SAFETY.rights.om + ' Nama waliin dubbachuu yoo barbaaddan, tajaajilli gorsaa Tajaajila Deeggarsaa keessatti tarreeffameera.',
      ti: SAFETY.rights.ti + ' ምስ ሰብ ክትዛረቡ እንተደሊኹም ኣገልግሎታት ምኽሪ ኣብ ኣገልግሎታት ደገፍ ተዘርዚሮም ኣለዉ።',
    },
    suggestions: [{ labelKey: 'nav.services', to: '/dashboard/services?category=COUNSELLING' }],
  },
];

const CRISIS = [
  'kill', 'hurting me', 'hitting me', 'beating', 'right now', 'help me', 'scared', 'suicide', 'end my life', 'he is here', 'locked',
  'ይገድለኛል', 'እየደበደበኝ', 'እርዱኝ', 'ፈርቻለሁ', 'raaw', 'na ajjeesa', 'na gargaaraa', 'sodaadheera', 'ይቐትለኒ', 'ሓግዙኒ', 'ፈሪሐ',
];

const GENERIC: Record<Lang, string> = {
  en: 'I can help you understand SafeHer: how SOS works, how to report confidentially, finding support services, referrals, privacy and safety information. What would you like to know? I am not a counsellor, lawyer or doctor, and I cannot contact anyone for you.',
  am: 'SafeHerን እንዲረዱ ልረዳዎ እችላለሁ፦ SOS እንዴት እንደሚሠራ፣ በሚስጥር እንዴት ሪፖርት እንደሚደረግ፣ የድጋፍ አገልግሎቶችን ማግኘት፣ ሪፈራል፣ ግላዊነትና የደህንነት መረጃ። ምን ማወቅ ይፈልጋሉ? እኔ አማካሪ፣ ጠበቃ ወይም ሐኪም አይደለሁም፤ ማንንም ላገኝልዎ አልችልም።',
  om: "SafeHer akka hubattan isin gargaaruu nan danda'a: SOS akkamitti akka hojjetu, iccitiidhaan akkamitti akka gabaastan, tajaajila deeggarsaa argachuu, riferaala, dhuunfaa fi odeeffannoo nageenyaa. Maal beekuu barbaaddu? Ani gorsaa, abukaatoo ykn ogeessa fayyaa miti; nama kamiyyuu isiniif qunnamuu hin danda'u.",
  ti: 'SafeHer ንክትርድኡ ክሕግዘኩም እኽእል፦ SOS ብኸመይ ከም ዝሰርሕ፣ ብምስጢር ብኸመይ ጸብጻብ ከም ዝቐርብ፣ ኣገልግሎታት ደገፍ ምርካብ፣ ሪፈራል፣ ብሕታውነትን ሓበሬታ ድሕንነትን። እንታይ ክትፈልጡ ትደልዩ? ኣነ ኣማኻሪ፣ ጠበቓ ወይ ሓኪም ኣይኮንኩን፤ ንዝኾነ ሰብ ክረኽበልኩም ኣይክእልን።',
};

export const isCrisis = (text: string) => {
  const s = text.toLowerCase();
  return CRISIS.some((k) => s.includes(k));
};

export function crisisReply(lang: Lang) {
  return { reply: t(SAFETY.inDanger, lang), suggestions: [{ labelKey: 'nav.emergency', to: '/dashboard/emergency' }] };
}

export function curatedReply(text: string, langRaw: string) {
  const lang = asLang(langRaw);
  const s = text.toLowerCase();
  const scored = INTENTS.map((i) => ({ i, score: i.keywords.filter((k) => s.includes(k.toLowerCase())).length }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const crisis = isCrisis(text);
  if (crisis) {
    const c = crisisReply(lang);
    const extra = scored[0]?.i;
    return {
      reply: c.reply + (extra && extra.id !== 'sos' ? `\n\n${extra.reply[lang]}` : ''),
      suggestions: [...c.suggestions, ...(extra?.suggestions ?? [])].slice(0, 3),
      crisis: true,
      intent: 'crisis',
    };
  }
  const best = scored[0]?.i;
  if (!best) return { reply: GENERIC[lang], suggestions: [{ labelKey: 'nav.services', to: '/dashboard/services' }, { labelKey: 'nav.newReport', to: '/dashboard/reports/new' }], crisis: false, intent: 'generic' };
  return { reply: best.reply[lang], suggestions: best.suggestions, crisis: false, intent: best.id };
}

/** Text used to ground the generative provider (so it repeats curated facts, not invented ones). */
export const CURATED_FACTS = INTENTS.map((i) => `- ${i.id}: ${i.reply.en}`).join('\n');
