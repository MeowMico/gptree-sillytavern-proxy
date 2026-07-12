export interface SseMessage {
  event: string;
  data: string;
  id?: string;
}

const EVENT_BOUNDARY = /\r?\n\r?\n|\r\r/;

export async function* parseSseStream(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<SseMessage> {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let reachedEnd = false;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        reachedEnd = true;
        buffer += decoder.decode();
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      for (;;) {
        const boundary = EVENT_BOUNDARY.exec(buffer);
        if (!boundary || boundary.index === undefined) break;

        const block = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        const message = parseEventBlock(block);
        if (message) yield message;
      }
    }

    if (buffer.trim()) {
      const message = parseEventBlock(buffer);
      if (message) yield message;
    }
  } finally {
    if (!reachedEnd) {
      try {
        await reader.cancel();
      } catch {
        // The upstream may already have closed the stream.
      }
    }
    reader.releaseLock();
  }
}

function parseEventBlock(block: string): SseMessage | null {
  let event = "message";
  let id: string | undefined;
  const data: string[] = [];
  let hasField = false;

  for (const line of block.split(/\r\n|\r|\n/)) {
    if (!line || line.startsWith(":")) continue;

    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);

    hasField = true;
    if (field === "event") event = value || "message";
    else if (field === "data") data.push(value);
    else if (field === "id") id = value;
  }

  return hasField ? { event, data: data.join("\n"), id } : null;
}
