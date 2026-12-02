/** English / Bangla strings for the volunteer-facing pages (FR-01: no barrier to reporting). */
const STRINGS = {
  en: {
    hello: (name) => `Hi ${name}`,
    title: 'How deep is the water?',
    textLabel: 'Describe the water in your own words',
    textHint: 'Any way you like: "knee deep", "1.5 feet", "rickshaw can barely pass"…',
    examples: 'Examples',
    locationLabel: 'Where? (optional)',
    locationHint: 'Road, landmark or area, e.g. "in front of the mosque"',
    gps: 'Use my location',
    gpsOn: 'Location added',
    gpsRemove: 'Remove',
    gpsError: 'Could not get your location. You can still send the report.',
    understood: 'We understood',
    understoodNothing: "We couldn't read a water level yet. That's OK — the coordinator will check it.",
    confidence: 'Confidence',
    send: 'Send report',
    sending: 'Sending…',
    sentTitle: 'Thank you! Report sent.',
    sendAnother: 'Send another report',
    myReports: 'My recent reports',
    back: 'Back to report form',
    invalidLink: 'This report link is not valid. Please ask the coordinator for a new link.',
    loading: 'Loading…',
    none: 'No reports yet.',
    language: 'বাংলা',
  },
  bn: {
    hello: (name) => `হ্যালো ${name}`,
    title: 'পানি কতটা গভীর?',
    textLabel: 'নিজের ভাষায় পানির অবস্থা লিখুন',
    textHint: 'যেভাবে খুশি: "হাঁটু পানি", "১.৫ ফুট", "রিকশা কোনোরকমে যাচ্ছে"…',
    examples: 'উদাহরণ',
    locationLabel: 'কোথায়? (ঐচ্ছিক)',
    locationHint: 'রাস্তা, পরিচিত জায়গা বা এলাকা, যেমন "মসজিদের সামনে"',
    gps: 'আমার লোকেশন দিন',
    gpsOn: 'লোকেশন যোগ হয়েছে',
    gpsRemove: 'সরান',
    gpsError: 'লোকেশন পাওয়া যায়নি। তবুও রিপোর্ট পাঠাতে পারবেন।',
    understood: 'আমরা বুঝেছি',
    understoodNothing: 'এখনো পানির উচ্চতা বোঝা যায়নি। সমস্যা নেই — সমন্বয়কারী দেখে নেবেন।',
    confidence: 'নিশ্চয়তা',
    send: 'রিপোর্ট পাঠান',
    sending: 'পাঠানো হচ্ছে…',
    sentTitle: 'ধন্যবাদ! রিপোর্ট পাঠানো হয়েছে।',
    sendAnother: 'আরেকটি রিপোর্ট পাঠান',
    myReports: 'আমার সাম্প্রতিক রিপোর্ট',
    back: 'রিপোর্ট ফর্মে ফিরে যান',
    invalidLink: 'এই লিংকটি সঠিক নয়। সমন্বয়কারীর কাছ থেকে নতুন লিংক নিন।',
    loading: 'লোড হচ্ছে…',
    none: 'এখনো কোনো রিপোর্ট নেই।',
    language: 'English',
  },
};

export const EXAMPLES = ['Knee deep', 'Water up to my ankles', 'Rickshaw can barely pass', 'About 1.5 feet', 'Road closed, too deep', 'হাঁটু পানি'];

const LANG_KEY = 'hdw.lang';

export function loadLang() {
  try {
    return window.localStorage.getItem(LANG_KEY) === 'bn' ? 'bn' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLang(lang) {
  try {
    window.localStorage.setItem(LANG_KEY, lang);
  } catch {
    /* ignore */
  }
}

export const t = (lang) => STRINGS[lang] || STRINGS.en;
