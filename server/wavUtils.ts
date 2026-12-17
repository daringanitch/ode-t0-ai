import { POEM_SEGMENTS, SegmentTiming, TOTAL_POEM_WORDS } from '../src/data/poem.ts';

export interface ParsedWav {
  numChannels: number;
  sampleRate: number;
  bitsPerSample: number;
  pcmData: Buffer;
}

interface SilenceRegion {
  startSample: number;
  endSample: number;
  midSample: number;
  durationSec: number;
}

/**
 * Parses an uncompressed PCM WAV buffer by scanning RIFF chunks properly.
 */
export function parseWavBuffer(buffer: Buffer): ParsedWav {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Invalid WAV header returned by speech synthesis.');
  }

  let offset = 12;
  let numChannels = 1;
  let sampleRate = 24000;
  let bitsPerSample = 16;
  let pcmData: Buffer | null = null;

  while (offset + 8 <= buffer.length) {
    const chunkId = buffer.toString('ascii', offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(dataStart + chunkSize, buffer.length);

    if (chunkId === 'fmt ' && dataEnd - dataStart >= 16) {
      numChannels = buffer.readUInt16LE(dataStart + 2);
      sampleRate = buffer.readUInt32LE(dataStart + 4);
      bitsPerSample = buffer.readUInt16LE(dataStart + 14);
    } else if (chunkId === 'data') {
      pcmData = buffer.subarray(dataStart, dataEnd);
    }

    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (!pcmData || pcmData.length === 0) {
    throw new Error('WAV audio payload contained no PCM data chunk.');
  }

  return {
    numChannels,
    sampleRate,
    bitsPerSample,
    pcmData,
  };
}

/**
 * Encodes raw PCM bytes with a clean 44-byte RIFF WAV header.
 */
export function buildWavBuffer(
  pcmData: Buffer,
  sampleRate: number,
  numChannels: number,
  bitsPerSample: number,
): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;

  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(36 + pcmData.length, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(pcmData.length, 40);

  return Buffer.concat([header, pcmData]);
}

/**
 * Finds quiet silence valleys in 16-bit mono PCM audio.
 */
function detectSilenceRegions(
  pcmData: Buffer,
  sampleRate: number,
  bytesPerFrame: number,
): SilenceRegion[] {
  const totalFrames = Math.floor(pcmData.length / bytesPerFrame);
  const windowFrames = Math.max(1, Math.floor(sampleRate * 0.02)); // 20ms
  const rmsValues: number[] = [];

  for (let start = 0; start < totalFrames; start += windowFrames) {
    const end = Math.min(totalFrames, start + windowFrames);
    let sumSq = 0;
    for (let i = start; i < end; i++) {
      const sample = pcmData.readInt16LE(i * bytesPerFrame);
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - start));
    rmsValues.push(rms);
  }

  // Adaptive threshold based on median speech energy so quiet whispers stay intact
  const sortedRms = [...rmsValues].sort((a, b) => a - b);
  const p75 = sortedRms[Math.floor(sortedRms.length * 0.75)] || 1200;
  const silenceThreshold = Math.max(140, Math.min(420, p75 * 0.08));

  const regions: SilenceRegion[] = [];
  let runStart = -1;

  for (let i = 0; i < rmsValues.length; i++) {
    if (rmsValues[i] < silenceThreshold) {
      if (runStart === -1) runStart = i;
    } else if (runStart !== -1) {
      const startSample = runStart * windowFrames;
      const endSample = i * windowFrames;
      const durationSec = (endSample - startSample) / sampleRate;
      if (durationSec >= 0.16) {
        regions.push({
          startSample,
          endSample,
          midSample: Math.floor((startSample + endSample) / 2),
          durationSec,
        });
      }
      runStart = -1;
    }
  }

  return regions;
}

/**
 * Applies a short cosine fade at splice boundaries to prevent audible clicks.
 */
function applyMicroFades(
  leftBuf: Buffer,
  rightBuf: Buffer,
  sampleRate: number,
  bytesPerFrame: number,
): void {
  const fadeFrames = Math.floor(sampleRate * 0.012); // 12ms
  const leftTotal = Math.floor(leftBuf.length / bytesPerFrame);
  const rightTotal = Math.floor(rightBuf.length / bytesPerFrame);

  const leftFade = Math.min(fadeFrames, leftTotal);
  for (let i = 0; i < leftFade; i++) {
    const frameIdx = leftTotal - leftFade + i;
    const gain = 0.5 * (1 + Math.cos((Math.PI * i) / leftFade));
    const sample = leftBuf.readInt16LE(frameIdx * bytesPerFrame);
    leftBuf.writeInt16LE(Math.round(sample * gain), frameIdx * bytesPerFrame);
  }

  const rightFade = Math.min(fadeFrames, rightTotal);
  for (let i = 0; i < rightFade; i++) {
    const gain = 0.5 * (1 - Math.cos((Math.PI * i) / rightFade));
    const sample = rightBuf.readInt16LE(i * bytesPerFrame);
    rightBuf.writeInt16LE(Math.round(sample * gain), i * bytesPerFrame);
  }
}

/**
 * Analyzes the generated narration WAV, ensures a solemn pause before the final
 * line and a clean silent ending (while keeping total runtime < 120s), and returns
 * synchronized stanza timings for the frontend cinema stage.
 */
export function masterNarrationWav(rawWav: Buffer): {
  wavBuffer: Buffer;
  durationSec: number;
  estimatedWpm: number;
  segmentTimings: SegmentTiming[];
} {
  const parsed = parseWavBuffer(rawWav);
  const { sampleRate, numChannels, bitsPerSample } = parsed;
  const bytesPerFrame = (numChannels * bitsPerSample) / 8;

  if (bitsPerSample !== 16) {
    const durationSec = parsed.pcmData.length / bytesPerFrame / sampleRate;
    return {
      wavBuffer: rawWav,
      durationSec,
      estimatedWpm: Math.round((TOTAL_POEM_WORDS / Math.max(1, durationSec)) * 60),
      segmentTimings: computeProportionalTimings(durationSec),
    };
  }

  let pcmData = Buffer.from(parsed.pcmData);
  const rawTotalFrames = Math.floor(pcmData.length / bytesPerFrame);
  const rawDurationSec = rawTotalFrames / sampleRate;

  // Locate speech start/end bounds to trim excessive dead air before mastering
  const regions = detectSilenceRegions(pcmData, sampleRate, bytesPerFrame);
  const internalRegions = regions.filter(
    (r) => r.startSample > sampleRate * 0.4 && r.endSample < rawTotalFrames - sampleRate * 0.4,
  );

  // Estimate expected boundary fractions from cumulative word counts
  const expectedFractions: number[] = [];
  let runningWords = 0;
  for (let i = 0; i < POEM_SEGMENTS.length - 1; i++) {
    runningWords += POEM_SEGMENTS[i].wordCount;
    expectedFractions.push(runningWords / TOTAL_POEM_WORDS);
  }

  // Match each of the 8 inter-segment boundaries to the best nearby silence valley
  const boundarySamples: number[] = [];
  let minSampleCursor = Math.floor(sampleRate * 0.8);

  for (let b = 0; b < expectedFractions.length; b++) {
    const expectedSec = expectedFractions[b] * rawDurationSec;
    const expectedSample = Math.floor(expectedSec * sampleRate);
    // Allow wider window for boundary 7 (final line pause) since final line is slower
    const searchWindowSec = b === expectedFractions.length - 1 ? 4.5 : 3.2;
    const searchWindowSamples = Math.floor(searchWindowSec * sampleRate);

    let bestRegion: SilenceRegion | null = null;
    let bestScore = Infinity;

    for (const region of internalRegions) {
      if (region.midSample <= minSampleCursor) continue;
      const dist = Math.abs(region.midSample - expectedSample);
      if (dist > searchWindowSamples) continue;
      // Favor longer pauses (true stanza breaks) close to the expected word position
      const score = dist / sampleRate - region.durationSec * 1.4;
      if (score < bestScore) {
        bestScore = score;
        bestRegion = region;
      }
    }

    const chosenSample = bestRegion ? bestRegion.midSample : Math.max(minSampleCursor + sampleRate, expectedSample);
    boundarySamples.push(chosenSample);
    minSampleCursor = chosenSample + Math.floor(sampleRate * 0.6);
  }

  // Ensure a deliberate, poignant silence (~1.25s) before the final line if the
  // natural pause was shorter than 1.0s and total duration remains safely < 118s
  const finalBoundaryIdx = boundarySamples.length - 1;
  const finalBoundarySample = boundarySamples[finalBoundaryIdx];
  const matchedFinalRegion = internalRegions.find(
    (r) => Math.abs(r.midSample - finalBoundarySample) < sampleRate * 0.2,
  );

  let insertedFinalPauseFrames = 0;
  if (matchedFinalRegion && matchedFinalRegion.durationSec < 1.05 && rawDurationSec < 116) {
    const neededSec = Math.min(1.25 - matchedFinalRegion.durationSec, 117.5 - rawDurationSec);
    if (neededSec > 0.15) {
      insertedFinalPauseFrames = Math.floor(neededSec * sampleRate);
      const splitByte = matchedFinalRegion.midSample * bytesPerFrame;
      const leftPart = Buffer.from(pcmData.subarray(0, splitByte));
      const rightPart = Buffer.from(pcmData.subarray(splitByte));
      applyMicroFades(leftPart, rightPart, sampleRate, bytesPerFrame);
      const silencePad = Buffer.alloc(insertedFinalPauseFrames * bytesPerFrame);
      pcmData = Buffer.concat([leftPart, silencePad, rightPart]);
      boundarySamples[finalBoundaryIdx] =
        matchedFinalRegion.midSample + Math.floor(insertedFinalPauseFrames * 0.75);
    }
  }

  // Append clean trailing silence (~1.6s) while keeping total runtime under 119.5s
  const currentDurationSec = Math.floor(pcmData.length / bytesPerFrame) / sampleRate;
  const trailingSilenceSec = Math.max(0.4, Math.min(1.6, 119.0 - currentDurationSec));
  if (trailingSilenceSec > 0.25) {
    const tailFade = Buffer.alloc(0);
    applyMicroFades(pcmData, tailFade, sampleRate, bytesPerFrame);
    const trailingBuffer = Buffer.alloc(Math.floor(trailingSilenceSec * sampleRate) * bytesPerFrame);
    pcmData = Buffer.concat([pcmData, trailingBuffer]);
  }

  const finalTotalFrames = Math.floor(pcmData.length / bytesPerFrame);
  const finalDurationSec = finalTotalFrames / sampleRate;
  const spokenDurationSec = Math.max(1, finalDurationSec - trailingSilenceSec);

  // Build final monotonic SegmentTiming[]
  const segmentTimings: SegmentTiming[] = [];
  let prevStartSec = 0;
  for (let i = 0; i < POEM_SEGMENTS.length; i++) {
    const endSec =
      i < boundarySamples.length
        ? Math.min(finalDurationSec - 0.1, boundarySamples[i] / sampleRate)
        : finalDurationSec;
    segmentTimings.push({
      id: POEM_SEGMENTS[i].id,
      startSec: Number(prevStartSec.toFixed(2)),
      endSec: Number(Math.max(prevStartSec + 0.5, endSec).toFixed(2)),
    });
    prevStartSec = Math.max(prevStartSec + 0.5, endSec);
  }

  const wavBuffer = buildWavBuffer(pcmData, sampleRate, numChannels, bitsPerSample);

  return {
    wavBuffer,
    durationSec: Number(finalDurationSec.toFixed(2)),
    estimatedWpm: Math.round((TOTAL_POEM_WORDS / spokenDurationSec) * 60),
    segmentTimings,
  };
}

function computeProportionalTimings(durationSec: number): SegmentTiming[] {
  const timings: SegmentTiming[] = [];
  let cursor = 0;
  for (const segment of POEM_SEGMENTS) {
    const slice = (segment.wordCount / TOTAL_POEM_WORDS) * durationSec;
    timings.push({
      id: segment.id,
      startSec: Number(cursor.toFixed(2)),
      endSec: Number((cursor + slice).toFixed(2)),
    });
    cursor += slice;
  }
  return timings;
}
