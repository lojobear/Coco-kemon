// Compressed transport only: database payload remains ordinary JSONB.
export const MAX_SAVE_BYTES = 16 * 1024 * 1024;
const MAX_WIRE_BYTES = MAX_SAVE_BYTES + 65536;
const SUPABASE_URL = 'https://lrjszbguvqgdsqvvcoqe.supabase.co';
const KEY = 'sb_publishable_y7dGWisvgKzLvRVpbzd0zw_BISm05fI';
const headers = {'Cache-Control':'no-store','Content-Type':'application/json'};

async function boundedBytes(stream: ReadableStream<Uint8Array>, limit: number) {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) { await reader.cancel(); throw new RangeError('Save too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function compressedCloudSave(request: Request): Promise<Response> {
  if (request.method !== 'POST') return Response.json({error:'Method not allowed'},{status:405,headers});
  const token = request.headers.get('Authorization');
  if (!token?.startsWith('Bearer ')) return Response.json({code:'28000'},{status:401,headers});
  if (!request.body || request.headers.get('Content-Type') !== 'application/gzip') return Response.json({error:'Expected gzip'},{status:400,headers});
  try {
    const compressed = await boundedBytes(request.body, MAX_WIRE_BYTES);
    const decoded = await boundedBytes(new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip')), MAX_WIRE_BYTES);
    const body = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(decoded));
    if (!body.save_payload || !Number.isInteger(body.expected_revision) || body.expected_revision < 0) return Response.json({error:'Invalid save request'},{status:400,headers});
    if (new TextEncoder().encode(JSON.stringify(body.save_payload)).byteLength > MAX_SAVE_BYTES) return Response.json({code:'23514'},{status:413,headers});
    // Forward only the caller's bearer token; existing RPC enforces ownership and revision.
    const response = await fetch(SUPABASE_URL + '/rest/v1/rpc/write_game_save', {
      method:'POST', headers:{apikey:KEY,Authorization:token,'Content-Type':'application/json',Accept:'application/vnd.pgrst.object+json'},
      body:JSON.stringify(body),signal:AbortSignal.timeout(55000),
    });
    return new Response(response.body,{status:response.status,headers});
  } catch (error) {
    return Response.json({error:'Could not process compressed save'},{status:error instanceof RangeError ? 413 : 503,headers});
  }
}
