import { describe, expect, it, vi } from 'vitest';
import { audioFileName, cleanTranscript, ILMU_ASR_MODEL, transcribeAudio } from '@shared/ai/asr';
import { AiUnavailableError } from '@shared/ai/ilmu';

describe('voice to text (DEC-24)', () => {
  it('names the file by the recording format', () => {
    expect(audioFileName('fam/me/abc.webm')).toBe('voice.webm');
    expect(audioFileName('fam/me/abc.m4a')).toBe('voice.m4a');
    expect(audioFileName('fam/me/abc.OGG')).toBe('voice.ogg');
    expect(audioFileName('fam/me/abc')).toBe('voice.webm');
  });

  it('tidies the transcript', () => {
    expect(cleanTranscript('  remind me to buy   milk\n tomorrow ')).toBe('Remind me to buy milk tomorrow');
    expect(cleanTranscript('   ')).toBeNull();
    expect(cleanTranscript(42)).toBeNull();
    expect(cleanTranscript('a'.repeat(5000))!.length).toBe(4000);
  });

  it('sends the recording with the ASR model and returns the words', async () => {
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const form = init!.body as FormData;
      expect(form.get('model')).toBe(ILMU_ASR_MODEL);
      expect((form.get('file') as File).name).toBe('voice.webm');
      return new Response(JSON.stringify({ text: 'dinner at seven' }), { status: 200 });
    });
    const text = await transcribeAudio({
      apiKey: 'k',
      audio: new Blob(['x'], { type: 'audio/webm' }),
      fileName: 'voice.webm',
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });
    expect(text).toBe('Dinner at seven');
    expect(fetchImpl.mock.calls[0]![0]).toBe('https://api.ilmu.ai/v1/audio/transcriptions');
  });

  it('reports the service as unavailable on an error or a network failure', async () => {
    const bad = vi.fn(async () => new Response('nope', { status: 500 }));
    await expect(
      transcribeAudio({ apiKey: 'k', audio: new Blob(['x']), fileName: 'voice.webm', fetchImpl: bad as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
    const down = vi.fn(async () => {
      throw new TypeError('network');
    });
    await expect(
      transcribeAudio({ apiKey: 'k', audio: new Blob(['x']), fileName: 'voice.webm', fetchImpl: down as unknown as typeof fetch }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });
});
