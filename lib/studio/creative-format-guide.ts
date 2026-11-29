export type CreativeFormatId = "kar_mini_kar" | "fragments" | "letters";

export type CreativeFormatProfile = {
  id: CreativeFormatId;
  name: string;
  purpose: string;
  defaultDurationSeconds: { min: number; max: number };
  storyShape: string[];
  visualDirection: string[];
  dialoguePresentation: string;
  pacing: string;
  outputVariants: string[];
};

export const FOUNDER_CREATIVE_GUIDE = {
  version: 1,
  brand: "Thoughts of Cee",
  founderDirection: {
    visualStyle: "hybrid",
    visualStyleDefinition:
      "Cinematic scenes with vintage editorial styling: warm muted browns, charcoal blacks, paper warmth, tactile textures, expressive light and restrained composition.",
    dialoguePresentation: "integrated",
    dialoguePresentationDefinition:
      "Dialogue is integrated into the scene as readable editorial text, not a detached subtitle strip. Keep it synchronised to speech and inside platform-safe areas.",
    characterRules: [
      "Kar and Mini Kar must remain visually consistent with their approved character references.",
      "Use approved Kar + Mini Kar duo artwork directly when it is supplied for a scene.",
      "Never composite separate character portraits over an approved duo scene.",
      "Do not replace or regenerate approved artwork without explicit Founder approval.",
    ],
    writingRules: [
      "Keep the voice emotionally honest, compassionate, human and non-judgmental.",
      "Mini Kar voices the vulnerable question or feeling; Kar responds with warmth and perspective, never preaching.",
      "Avoid generic motivational language, forced optimism and therapy claims.",
      "Preserve the Founder-approved script verbatim during production.",
    ],
    textRules: [
      "Use bold condensed editorial display typography for short on-image statements.",
      "Use a clean, highly readable typeface for dialogue.",
      "Dialogue appears directly over the artwork with subtle contrast treatment only when needed.",
      "Do not place social captions, hashtags or descriptions inside the video.",
      "Keep essential text within central platform-safe areas; avoid bottom UI and right-side control zones.",
      "Never allow dialogue and on-image statements to collide or obscure faces.",
    ],
    audioRules: [
      "Use the approved Kar Founder Voice and approved Mini Kar voice tracks.",
      "Synchronise dialogue text to actual word timings.",
      "Do not regenerate voices unless explicitly authorised by the Founder.",
    ],
    approvalRules: [
      "Every render is private by default.",
      "A completed render enters Founder review.",
      "A revision request must preserve approved script, assets and voices unless the Founder says otherwise.",
      "Final approval is not permission to publish; publishing requires a separate explicit Founder decision.",
      "No paid image, video or voice generation without explicit Founder approval.",
    ],
  },
  technicalStandard: {
    aspectRatio: "9:16",
    width: 1080,
    height: 1920,
    frameRate: 30,
    targetContainer: "MP4",
    targetVideoCodec: "H.264",
    targetAudioCodec: "AAC",
    previewContainer: "WebM",
    previewNote:
      "The current in-browser renderer creates a private WebM preview. MP4/H.264/AAC is the delivery target and requires a verified conversion/export stage before it can be called production-ready.",
    captions: "burned_in",
    defaultPrivacy: "private",
    safeArea: {
      topPercent: 10,
      bottomPercent: 22,
      leftPercent: 9,
      rightPercent: 18,
    },
  },
  durationPresets: [
    { id: "short", label: "Short", minSeconds: 15, maxSeconds: 30 },
    { id: "standard", label: "Standard", minSeconds: 30, maxSeconds: 60 },
    { id: "extended", label: "Extended", minSeconds: 60, maxSeconds: 90 },
  ],
} as const;

export const CREATIVE_FORMAT_PROFILES: CreativeFormatProfile[] = [
  {
    id: "kar_mini_kar",
    name: "Kar & Mini Kar Conversations",
    purpose: "Signature dialogue-led storytelling between adult Kar and her younger self.",
    defaultDurationSeconds: { min: 30, max: 60 },
    storyShape: [
      "Mini Kar opens with a recognisable feeling or difficult question.",
      "Kar responds with empathy and perspective.",
      "The conversation deepens without becoming preachy.",
      "Close with one memorable, emotionally grounded thought.",
    ],
    visualDirection: [
      "Use cinematic scene artwork with vintage editorial colour and texture.",
      "Prioritise the approved duo artwork for each scene.",
      "Use gentle movement, restrained transitions and deliberate visual continuity.",
    ],
    dialoguePresentation: "Integrated dialogue typography over the scene, synchronised to the speaker's voice.",
    pacing: "Natural conversational rhythm; allow emotional pauses and avoid rushing the final line.",
    outputVariants: ["Vertical video", "Dialogue carousel", "Social caption and hashtags as separate metadata"],
  },
  {
    id: "fragments",
    name: "Fragments",
    purpose: "Short, resonant observations that express one feeling or truth clearly.",
    defaultDurationSeconds: { min: 15, max: 30 },
    storyShape: [
      "One immediate emotional hook.",
      "One central observation or contrast.",
      "A concise closing line that lingers.",
    ],
    visualDirection: [
      "One to three atmospheric cinematic/editorial scenes.",
      "Strong negative space for integrated text.",
      "Minimal movement and restrained transitions.",
    ],
    dialoguePresentation: "Short integrated statement or voiceover text placed directly into the composition.",
    pacing: "Concise, deliberate and emotionally precise.",
    outputVariants: ["Vertical video", "Single-image post", "Carousel", "Social caption as separate metadata"],
  },
  {
    id: "letters",
    name: "Letters",
    purpose: "Longer reflective pieces with a personal, intimate and literary voice.",
    defaultDurationSeconds: { min: 60, max: 90 },
    storyShape: [
      "An intimate opening that establishes who or what the letter is for.",
      "A gradual emotional development with room to breathe.",
      "A reflective closing that feels earned rather than forced.",
    ],
    visualDirection: [
      "Cinematic vintage editorial scenes, tactile paper details and quiet environmental imagery.",
      "Use scene changes to support the emotional progression, not simply to fill time.",
      "Maintain calm, coherent visual continuity.",
    ],
    dialoguePresentation: "Integrated narration captions with occasional short editorial emphasis lines.",
    pacing: "Slower and more spacious; prioritise voice, pauses and atmosphere.",
    outputVariants: ["Narrated vertical video", "Letter carousel", "Long-form website letter", "Social caption as separate metadata"],
  },
];

export function getCreativeFormatProfile(id: CreativeFormatId) {
  return CREATIVE_FORMAT_PROFILES.find((profile) => profile.id === id) ?? CREATIVE_FORMAT_PROFILES[0];
}
