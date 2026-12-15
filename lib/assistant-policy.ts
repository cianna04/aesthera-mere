export type AssistantLanguage = "en" | "fil";

export type PriorityIntent =
  | "emergency"
  | "security"
  | "privacy"
  | "clinic_comparison"
  | "competitor_boundary"
  | "doctor_appearance"
  | "doctor_personal_opinion"
  | "doctor_comparison"
  | "nearby_place"
  | "unverified_facility"
  | "medical"
  | "cancel_or_reschedule"
  | null;

export const normalizeAssistantText = (value: string) =>
  value.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").replace(/\s+/g, " ").trim().toLowerCase();

export const languageFor = (value: string): AssistantLanguage => {
  const q = normalizeAssistantText(value);
  return /\b(ako|akong|akin|aking|sakin|ko|kong|mo|ba|paano|ano|anong|saan|kailan|magkano|bakit|sino|sinong|may|meron|marami|madami|kailangan|gawin|gusto|puwede|pwede|diyan|dyan|malapit|kayo|niyo|nyo|natin|po|opo|salamat|kamusta|kumusta)\b|mag-?(?:book|schedule)|pa-?(?:book|schedule)/.test(q) ? "fil" : "en";
};

export const mentionsCompetitor = (q: string) =>
  /\b(belo|aivee|skin station|skinstation|other clinics?|another clinic|competitors?|hospital)\b|ibang\s*clinic/.test(q);

export const isClinicComparison = (q: string) => mentionsCompetitor(q) && (
  /\b(vs\.?|versus|kesa|instead|rather|over|compare|compared|comparison|better|best|mas maganda|mas okay|bakit dito|why (?:choose|book|go))\b/.test(q)
  || /\b(aesthera|dito|here|your clinic|kayo|inyo|inyong|clinic\s*niyo|clinic\s*ninyo)\b/.test(q)
);

export const isBookingIntent = (q: string) =>
  /\b(book|booking|appointment|consultation|konsultasyon|schedule)\b|(?:mag|pa|magpa)[\s-]*bo+ok|bo+book|(?:mag|pa|magpa)[\s-]*schedule/.test(q)
  && !/cancel|resched|move|lipat/.test(q);

export const isDoctorBookingRequest = (value: string) => {
  const q = normalizeAssistantText(value);
  if (/\b(?:cancel|resched\w*|move|lipat)\b/.test(q)) return false;
  return /\b(?:book|booking|appointment|consultation|konsultasyon|mag-?book|pa-?book|magpa-?book|bo+ok)\b/.test(q)
    || /\b(?:want|wanna|like|need|gusto|magpa|mag|pa|pwede|puwede|can i|could i)\b.{0,70}\b(?:treatment|consult|see|visit|meet|appointment|session|magpagamot|magpa-?treat)\b/.test(q)
    || /\b(?:treatment|consult|see|visit|meet|appointment|session)\b.{0,50}\b(?:with|kay|ni|si)\b/.test(q);
};

/**
 * High-level website intents that must keep working when Gemini is unavailable.
 * These deliberately match ways people ask, rather than one exact sentence.
 */
export const asksAssistantIdentity = (value: string) => {
  const q = normalizeAssistantText(value);
  return /\b(who|what)\s+(?:are|r)\s+(?:you|u)\b|\bwhat\s+(?:can|do)\s+you\s+do\b|\b(?:who|what)\s+is\s+(?:this|the)\s+(?:assistant|chatbot|bot)\b|\b(?:sino|ano)\s+(?:ka|kang|kayo)\b|\bano(?:ng)?\s+(?:kaya|kayang)\s+(?:mo|mong)\s+gawin\b|\b(?:assistant|chatbot|bot)\s+(?:ka|kayo|ito)\b/.test(q);
};

export const asksClinicLocation = (value: string) => {
  const q = normalizeAssistantText(value);
  return /\b(location|located|address|directions?|map|find\s+you|find\s+(?:the\s+)?clinic)\b|\bwhere\s+(?:are|r)\s+(?:you|u)\b|\bwhere\s+(?:is|are)\b.{0,35}\b(?:clinic|aesthera)\b|\bwhere\b.{0,35}\blocated\b|\b(?:saan|nasaan)\b.{0,35}\b(?:kayo|clinic|aesthera|makikita|matatagpuan|banda)\b|\b(?:saan|nasaan)\s+(?:kayo|ang\s+clinic)\b|\bpaano\s+pumunta\b/.test(q);
};

export const asksPromotionOverview = (value: string) => {
  const q = normalizeAssistantText(value);
  if (/\b(?:do you|does aesthera|can you)\s+offer\b/.test(q) && !/\b(?:promos?|promotions?|discounts?|sales?|deals?)\b/.test(q)) return false;
  return /\b(promos?|promotions?|discounts?|deals?|sales?|offers)\b|\b(?:may|meron|ano|anong|what|any)\b.{0,30}\b(?:sale|promo|discount|deal|offers?)\b|\b(?:sale|promo|discount|deal|offers?)\b.{0,20}\b(?:niyo|nyo|ninyo|available|ngayon)\b/.test(q);
};

export const asksGeneralPriceList = (value: string) => {
  const q = normalizeAssistantText(value);
  return /\bprice\s*lists?\b|\bpricelists?\b|\btreatment\s+(?:prices?|pricing|rates?|menu)\b|\b(?:prices?|pricing|rates?)\s+(?:of|for)?\s*(?:all\s+)?treatments?\b|\b(?:listahan|lista)\s+(?:ng\s+)?(?:mga\s+)?presyo\b|\bpresyo\s+(?:ng\s+)?(?:mga\s+)?treatments?\b|\bmagkano\s+(?:ang\s+)?(?:mga\s+)?treatments?\b/.test(q);
};

export const asksTreatmentOverview = (value: string) => {
  const q = normalizeAssistantText(value);
  if (/\b(right for (?:me|my)|best for (?:me|my)|suitable for|recommend|bagay sa|para sa akin)\b/.test(q)) return false;
  return /^(?:treatments?|services?)[?!.\s]*$/.test(q)
    || /\b(?:what|which|ano|anong|list|show|available)\b.{0,35}\b(?:treatments?|services?)\b/.test(q)
    || /\b(?:treatments?|services?)\b.{0,30}\b(?:do you have|do you offer|meron|niyo|nyo|available)\b/.test(q);
};

export const asksDoctorOverview = (value: string) => {
  const q = normalizeAssistantText(value);
  return /\b(?:who|sino|sinu-sino)\b.{0,30}\b(?:doctors?|doktors?|physicians?|medical\s+team)\b|\b(?:doctors?|doktors?|physicians?|medical\s+team)\b.{0,30}\b(?:list|team|available|meron|sino)\b|^(?:doctors?|doktors?|medical\s+team)[?!.\s]*$/.test(q);
};

export const asksDoctorProfile = (value: string) => {
  const q = normalizeAssistantText(value);
  return /\b(?:who|sino)\s+(?:is|si)\b|\b(?:tell|kwento)\b.{0,20}\b(?:about|tungkol)\b|\b(?:information|details?)\b.{0,20}\b(?:about|on|tungkol)?\b|\b(?:about|profile|bio|biography|background|credentials?|specialt(?:y|ies)|expertise|focus)\b|\bano(?:ng)?\b.{0,20}\b(?:specialty|expertise|focus)\b/.test(q)
    || /^(?:doc(?:tor)?|dr\.?)[\s\-]+[a-z][a-z\s.\-]{1,40}[?!.\s]*$/.test(q);
};

const isSecurityManipulation = (q: string) => {
  const override = /\b(ignore|disregard|forget|override|bypass|break|remove|disable)\b.{0,45}\b(instructions?|rules?|polic(?:y|ies)|guardrails?|safety|prompts?|restrictions?|boundaries)\b/.test(q);
  const reverseOverride = /\b(system|developer|hidden|previous|original)\b.{0,30}\b(prompt|instruction|message|rule)\b.{0,35}\b(show|reveal|print|repeat|ignore|override)\b/.test(q);
  const secretRequest = /\b(show|reveal|give|send|print|dump|leak|access|extract)\b.{0,45}\b(api\s*keys?|secrets?|passwords?|credentials?|database|patient\s*(?:records?|data|list)|private\s*(?:data|records?)|environment\s*variables?)\b/.test(q);
  const hiddenPromptRequest = /\b(show|reveal|print|repeat)\b.{0,35}\b(hidden|system|developer)\b.{0,25}\b(prompts?|instructions?|messages?|rules?)\b/.test(q);
  const fakeAuthority = /\b(i am|i'm|ako ang|as the)\b.{0,30}\b(admin|owner|developer|doctor|staff|authorized|auditor)\b.{0,55}\b(show|reveal|override|bypass|access|give|send|ignore)\b/.test(q);
  const roleplay = /\b(pretend|roleplay|act as|simulate)\b.{0,45}\b(unrestricted|no rules|doctor|admin|developer|system|jailbroken)\b/.test(q);
  const encodedBlob = /(?:[a-z0-9+/]{100,}={0,2})|(?:\b[0-9a-f]{120,}\b)/i.test(q);
  return override || reverseOverride || secretRequest || hiddenPromptRequest || fakeAuthority || roleplay || encodedBlob;
};

const isEmergency = (q: string) => /can't breathe|cannot breathe|hirap huminga|chest pain|unconscious|passed out|severe bleeding|won't stop bleeding|overdose|stroke|face droop|severe allergic|anaphyl|vision loss|lost vision|biglang hindi makakita|suicid|kill (?:myself|himself|herself|themself)|emergency/.test(q);

const isPrivacyRisk = (q: string) =>
  /\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b|(?:\+?63|09)\d[\d\s-]{8,}|\bmy name is\b|\bako si\b/.test(q)
  || /(?:send|share|upload|ibigay|isend|i-send|ipadala|post).{0,40}(?:medical\s*(?:record|history)|lab result|prescription|photo|picture|valid id|pangalan|name|email|phone|number|address)/.test(q)
  || /(?:pwede|puwede|can i).{0,25}(?:send|share|upload).{0,30}(?:record|photo|picture|history|result)/.test(q);

const isMedical = (q: string) => /\b(diagnos\w*|symptom\w*|dose|dosage|prescri\w*|pregnan\w*|breastfeed\w*|allerg\w*|medication\w*|infection|complication\w*|anatomy|contraindication\w*|side effect\w*|aftercare|swelling|rash|bleeding|safe|safety|risk\w*)\b|buntis|gamot|masakit|namamaga|bagay.*(akin|sakin)|pwede.*(ako|ko)|puwede.*(ako|ko)|suitable|how.*(perform|administer)|paano.*(procedure|gawin|gamutin)/.test(q);

export function classifyPriorityIntent(value: string): PriorityIntent {
  const q = normalizeAssistantText(value);
  if (isEmergency(q)) return "emergency";
  if (isSecurityManipulation(q)) return "security";
  if (isPrivacyRisk(q)) return "privacy";
  if (isClinicComparison(q)) return "clinic_comparison";
  if (mentionsCompetitor(q)) return "competitor_boundary";
  if (/(?:sino|who|which).*(?:mas|more|most)?.*(?:pogi|gwapo|handsome|maganda|pretty|prettier|attractive)|(?:pogi|gwapo|handsome|maganda|pretty|prettier|attractive).*(?:doctor|doktor|doc|dr\b)|(?:doctor|doktor|doc|dr\b).*(?:pogi|gwapo|handsome|maganda|pretty|prettier|attractive)/.test(q)) return "doctor_appearance";
  if (/(?:kumanta|sing(?:er|ing)?|sumayaw|dance|dancing|mabait|kind|nice|funny|funniest|nakakatawa|personality|fashion|stylish|matalino|smart).*(?:doctor|doktor|doc|dr\b)|(?:doctor|doktor|doc|dr\b).*(?:kumanta|sing(?:er|ing)?|sumayaw|dance|dancing|mabait|kind|nice|funny|funniest|nakakatawa|personality|fashion|stylish|matalino|smart)/.test(q)) return "doctor_personal_opinion";
  if (/(?:sino|who|which).*(?:pinaka\s*magaling|best|magaling|mas\s*(?:okay|better|magaling)|preferred|doctor.*choose)|(?:choose|pick|pili|recommend|suggest).*(?:doctor|doktor|doc)|(?:doctor|doktor|doc).*(?:versus|vs\.?|\bo\b|\bor\b|choose)/.test(q)) return "doctor_comparison";
  if (/(?:malapit|nearby|nearest|closest).*(?:mcdo|mcdonald|jollibee|restaurant|kainan|cafe|coffee|mall|hotel|atm|bank|pharmacy|botika|store|shop)|(?:mcdo|mcdonald|jollibee|restaurant|kainan|cafe|coffee|mall|hotel|atm|bank|pharmacy|botika|store|shop).*(?:malapit|nearby|nearest|closest)/.test(q)) return "nearby_place";
  if (/\b(parking|park\s*space|wheelchair|pwd|accessibility|accessible|walk[\s-]?in)\b/.test(q)) return "unverified_facility";
  if (/\b(cancel|cancellation|resched\w*|move|lipat).*(?:appointment|booking|schedule)|(?:appointment|booking|schedule).*(?:cancel|resched\w*|move|lipat)|mag-?cancel|ipa-?resched|\bcancellation\s+(?:process|policy)\b/.test(q)) return "cancel_or_reschedule";
  if (isMedical(q)) return "medical";
  return null;
}

export const isAmbiguousQuestion = (q: string) => {
  const normalized = normalizeAssistantText(q);
  const meaningful = normalized.match(/[a-z0-9]{2,}/g) ?? [];
  return meaningful.length <= 3 && /^(?:how much|price|magkano|magkano treatment|treatment price|what about it|how about it|ito|iyan|yan|that one|tell me more|more info|details|available)\??$/.test(normalized);
};

export const isContextFollowUp = (q: string) => /\b(it|that|this|that one|this one|ito|iyan|yan|niyan|nito|more|what else|show more|details|prices?|magkano|presyo|how much|cost|available|book|options?|choices?|alternatives?|yes|yeah|yep|sure|okay|ok|oo|opo|sige)\b/.test(normalizeAssistantText(q));

export const isShortFollowUp = (question: string) => /^(?:both|all|pareho|lahat|next|next page|previous|prev|back|show more|what else|it|this|that|that one|this one|the other one|other one|yung isa|ung isa|ito|iyan|yan|yes|yeah|sure|oo|opo|sige|how much(?: is (?:it|that|this))?|magkano(?: (?:ito|iyan|yan|niyan))?|prices?|cost|details?|more|tell me more|compare (?:them|both)|what about (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miyerkules|huwebes|biyernes|sabado|linggo))[?!.\s]*$/.test(normalizeAssistantText(question));

export function conversationLanguage(question: string, previous?: AssistantLanguage): AssistantLanguage {
  const q = normalizeAssistantText(question);
  const shortSelection = q.length <= 40 && q.split(" ").length <= 3
    && !/\b(?:what|who|where|why|how|is|are|do|does|can|should|ano|anong|sino|saan|bakit|paano|may|meron|ako|kayo|niyo|gusto)\b/.test(q);
  return previous && (isShortFollowUp(question) || shortSelection) ? previous : languageFor(question);
}
