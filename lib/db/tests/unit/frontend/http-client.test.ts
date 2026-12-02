/**
 * The browser command client (src/data-access/client.ts): request shape, idempotency key, error envelopes,
 * empty and non-JSON responses, network failures. fetch is stubbed; no server is involved.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createLab, importStock, searchItems, signIn, uploadPhoto } from '@/data-access/client';

afterEach(() => vi.unstubAllGlobals());

function stubFetch(response: Response) {
  const fn = vi.fn(async () => response);
  vi.stubGlobal('fetch', fn);
  return fn;
}

describe('HTTP command client', () => {
  it('sends JSON with the idempotency key and returns the data', async () => {
    const fetchMock = stubFetch(
      new Response(JSON.stringify({ data: { id: 'lab-1' } }), { status: 201 }),
    );
    const r = await createLab(
      { name: 'L', collegeKey: 'K', collegeName: 'C', location: 'X' },
      'key-123',
    );
    expect(r).toEqual({ ok: true, data: { id: 'lab-1' } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('/api/v1/labs');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('key-123');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(String(init.body))).toMatchObject({ name: 'L' });
  });

  it('returns the API error envelope unchanged for the screen to show', async () => {
    const error = {
      code: 'DUPLICATE',
      message: 'A lab already exists for this college.',
      fieldErrors: [{ path: 'collegeKey', message: 'x' }],
      requestId: 'r1',
    };
    stubFetch(new Response(JSON.stringify({ error }), { status: 409 }));
    expect(
      await createLab({ name: 'L', collegeKey: 'K', collegeName: 'C', location: 'X' }, 'k'),
    ).toEqual({ ok: false, error });
  });

  it('turns a non-JSON failure into a plain message (nothing changed)', async () => {
    stubFetch(
      new Response('<html>Bad gateway</html>', { status: 502, headers: { 'x-request-id': 'r9' } }),
    );
    const r = await createLab({ name: 'L', collegeKey: 'K', collegeName: 'C', location: 'X' }, 'k');
    expect(r).toMatchObject({ ok: false, error: { code: 'INTERNAL', requestId: 'r9' } });
  });

  it('lets a network failure throw, so useCommand keeps the key for a safe retry', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    await expect(
      createLab({ name: 'L', collegeKey: 'K', collegeName: 'C', location: 'X' }, 'k'),
    ).rejects.toThrow('Failed to fetch');
  });

  it('uploads files as multipart: CSV text and real photo bytes', async () => {
    const fetchMock = stubFetch(
      new Response(JSON.stringify({ data: { createdItems: 1 } }), { status: 201 }),
    );
    await importStock({ name: 's.csv', text: 'Name,Quantity,Unit cost\nA,1,1\n' }, 'lab-9', 'k');
    let form = (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
    expect((form.get('file') as File).name).toBe('s.csv');
    expect(form.get('destinationLabId')).toBe('lab-9');
    const photo = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'p.png', {
      type: 'image/png',
    });
    stubFetch(new Response(JSON.stringify({ data: { photoId: 'ph' } }), { status: 201 }));
    const fetch2 = globalThis.fetch as unknown as ReturnType<typeof vi.fn>;
    await uploadPhoto(photo, 'k2');
    form = (fetch2.mock.calls[0] as unknown as [string, RequestInit])[1].body as FormData;
    expect(form.get('file')).toBe(photo);
    expect(form.get('step')).toBe('FLAG');
  });

  it('sign-in reports a temporary password; search skips short queries', async () => {
    stubFetch(
      new Response(JSON.stringify({ data: { user: { id: 'u' }, mustChangePassword: true } }), {
        status: 200,
      }),
    );
    expect(await signIn('a@b.org', 'pw')).toMatchObject({
      ok: true,
      data: { mustChangePassword: true },
    });
    const fetchMock = stubFetch(new Response('{}'));
    expect(await searchItems('a')).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
