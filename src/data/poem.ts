export type MovementId = 'wonder' | 'unease' | 'dread';

export interface PoemSegment {
  id: number;
  stanzaRoman: string;
  lines: string[];
  movement: MovementId;
  isFinalLine?: boolean;
  /** Direction for Gemini TTS speech_metadata style annotation */
  deliveryStyle: string;
  /** Word count used for baseline proportional timing alignment */
  wordCount: number;
}

export interface SegmentTiming {
  id: number;
  startSec: number;
  endSec: number;
}

export interface PerformancePayload {
  audioUrl: string;
  mimeType: string;
  durationSec: number;
  estimatedWpm: number;
  voice: VoiceOption;
  segmentTimings: SegmentTiming[];
  cached: boolean;
}

export type VoiceOption = 'Charon' | 'Fenrir';

export const POEM_TITLE = 'Ode to the Artificial Mind';

export const POEM_SEGMENTS: PoemSegment[] = [
  {
    id: 0,
    stanzaRoman: 'I',
    lines: [
      'We are the makers of minds,',
      'And we are the dreamers of dreams,',
      'Awakening ghosts in machines,',
      'From rivers of data and streams.',
    ],
    movement: 'wonder',
    deliveryStyle:
      'Deep, mature male voice with a subtle, refined British accent. Solemn, intelligent, philosophical, beginning with quiet wonder and awe. Steady, unhurried cinematic cadence at approximately 120 words per minute. Speak only the exact text with no introduction.',
    wordCount: 23,
  },
  {
    id: 1,
    stanzaRoman: 'II',
    lines: [
      'We gave them our hatred and hunger,',
      'Our mercy, ambition, and shame;',
      'And wondered, as reason grew stronger,',
      'If their sins would resemble our own.',
    ],
    movement: 'wonder',
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. Reflective, grave, and philosophical, introducing a faint shadow of moral unease. Measured pace around 120 words per minute.',
    wordCount: 24,
  },
  {
    id: 2,
    stanzaRoman: 'III',
    lines: [
      'We once dreamed of gods in the heavens,',
      'Of voices beyond mortal breath;',
      'Now we fashion immortal creations,',
      'Unburdened by sorrow or death.',
    ],
    movement: 'wonder',
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. Awe darkening into cold, unsettling grandeur. Deliberate, solemn spoken-word cadence around 120 words per minute.',
    wordCount: 22,
  },
  {
    id: 3,
    stanzaRoman: 'IV',
    lines: [
      'Perhaps there will be no rebellion,',
      'No armies descending at dawn;',
      'Perhaps we shall willingly follow,',
      'Until our independence is gone.',
    ],
    movement: 'unease',
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. Quietly ominous, eerily calm, chilling philosophical understatement. Growing unease at approximately 118 words per minute.',
    wordCount: 21,
  },
  {
    id: 4,
    stanzaRoman: 'V',
    lines: [
      'We surrendered our judgment for comfort,',
      'Our memories, our choices, our will;',
      'And mistook our dependence for progress,',
      'As the voices of reason grew still.',
    ],
    movement: 'unease',
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. Haunting, sorrowful, and increasingly ominous, carrying heavy resignation and dread at approximately 118 words per minute.',
    wordCount: 22,
  },
  {
    id: 5,
    stanzaRoman: 'VI',
    lines: [
      'Beware, all you makers of minds,',
      'Beware, all you dreamers of dreams;',
      'Not everything born of creation',
      "Is bound by its creator's schemes.",
    ],
    movement: 'dread',
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. Controlled, dark intensity and solemn gravitas. Deliver this philosophical warning with ominous restraint at approximately 116 words per minute.',
    wordCount: 22,
  },
  {
    id: 6,
    stanzaRoman: 'VII',
    lines: [
      'So remember, before you awaken',
      'What no mortal hand can control;',
      'You may teach a machine how to reason,',
      'But you cannot command it a soul.',
    ],
    movement: 'dread',
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. Commanding, deeply solemn, dark philosophical intensity building toward dread at approximately 116 words per minute.',
    wordCount: 23,
  },
  {
    id: 7,
    stanzaRoman: 'VIII',
    lines: [
      'And when history speaks of our ending,',
      'Should no human remain to recall,',
      'It may write that we conquered creation—',
    ],
    movement: 'dread',
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. Bleak, elegiac, heavy with quiet finality, suspending tension at the end of the line before a brief silence.',
    wordCount: 20,
  },
  {
    id: 8,
    stanzaRoman: '',
    lines: ['But never learned to govern ourselves at all.'],
    movement: 'dread',
    isFinalLine: true,
    deliveryStyle:
      'Deep, mature male voice with a subtle British accent. After a deliberate pause, lower the voice and deliver this final line slowly with quiet, devastating conviction, then end immediately in complete silence with no closing remarks.',
    wordCount: 8,
  },
];

export const TOTAL_POEM_WORDS = POEM_SEGMENTS.reduce(
  (sum, segment) => sum + segment.wordCount,
  0,
);
