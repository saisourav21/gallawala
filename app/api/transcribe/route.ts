import { NextResponse } from 'next/server';
import { SarvamAIClient } from 'sarvamai';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const runtime = 'nodejs';
export const maxDuration = 300;

export async function POST(req: Request) {
  const apiKey = process.env.SARVAM_API_KEY;
  if (!apiKey) return NextResponse.json({ error: 'Sarvam is not configured. Add SARVAM_API_KEY to .env.local.' }, { status: 503 });

  try {
    const incoming = await req.formData();
    const audio = incoming.get('audio');
    if (!(audio instanceof File) || audio.size === 0) return NextResponse.json({ error: 'Audio chunk is missing.' }, { status: 400 });
    if (audio.size > 20 * 1024 * 1024) return NextResponse.json({ error: 'Recording is too large. Please keep a sale conversation under four minutes.' }, { status: 413 });
    // MediaRecorder commonly reports `audio/webm;codecs=opus`; Sarvam accepts the
    // WebM container but rejects MIME codec parameters, so normalize metadata only.
    const mimeType = audio.type.split(';', 1)[0].trim() || 'audio/webm';
    const upload = new File([audio], audio.name || 'kirana-audio.webm', { type: mimeType });

    const keyterms: string[] = [];
    const rawKeyterms = incoming.get('keyterms');
    if (typeof rawKeyterms === 'string') {
      try {
        const terms = JSON.parse(rawKeyterms);
        if (Array.isArray(terms)) keyterms.push(...terms.filter((term): term is string => typeof term === 'string').map((term) => term.slice(0, 64)).slice(0, 50));
      } catch { /* Ignore malformed optional keyterms. */ }
    }

    const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });
    const durationMs = Number(incoming.get('duration_ms')) || 0;
    if (durationMs > 25_000) {
      // Sarvam's synchronous REST transcription is limited to 30 seconds. Send longer
      // conversations as one Batch API file so Groq still receives one complete transcript.
      const directory = await mkdtemp(join(tmpdir(), 'gallawala-sarvam-'));
      try {
        const audioPath = join(directory, 'sale.webm');
        const outputDirectory = join(directory, 'output');
        await writeFile(audioPath, Buffer.from(await upload.arrayBuffer()));
        const job = await client.speechToTextJob.createJob({
          model: 'saaras:v4', mode: 'transcribe', languageCode: 'unknown',
          ...(keyterms.length ? { keyterms } : {}),
        });
        await job.uploadFiles([audioPath], 120);
        await job.start();
        const status = await job.waitUntilComplete(5, 240);
        if (status.job_state.toLowerCase() !== 'completed' && status.job_state.toLowerCase() !== 'partiallycompleted') {
          throw new Error('Sarvam batch transcription did not complete.');
        }
        const fileResults = await job.getFileResults();
        if (!fileResults.successful.length) throw new Error(fileResults.failed[0]?.error_message || 'Sarvam could not transcribe this conversation.');
        await job.downloadOutputs(outputDirectory);
        const mapping = (await job.getOutputMappings())[0];
        const result = JSON.parse(await readFile(join(outputDirectory, `${mapping.input_file}.json`), 'utf8'));
        return NextResponse.json({ transcript: result.transcript || '', language_code: result.language_code || null });
      } finally {
        await rm(directory, { recursive: true, force: true });
      }
    }

    const result = await client.speechToText.transcribe({
      file: upload, model: 'saaras:v4', mode: 'transcribe',
      // Auto-detect includes Odia, Hindi, and English. REST infers audio rate from the supplied media file.
      language_code: 'unknown', ...(keyterms.length ? { keyterms } : {}),
    });
    return NextResponse.json({ transcript: result.transcript || '', language_code: result.language_code || null });
  } catch (error) {
    const status = Number((error as { statusCode?: number })?.statusCode) || 502;
    console.error('Sarvam transcription request failed:', status, (error as Error)?.message || error);
    return NextResponse.json({ error: 'Sarvam could not transcribe this audio chunk.' }, { status: status >= 400 && status < 600 ? status : 502 });
  }
}
