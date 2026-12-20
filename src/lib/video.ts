/**
 * Vídeos da página do evento entram por LINK (YouTube, Vimeo ou Google Drive) e são incorporados.
 * Não guardamos arquivos de vídeo no banco: seriam pesados demais (vários MB cada) e o YouTube/Drive já fazem
 * isso bem — o anfitrião pode deixar o vídeo como "não listado" (YouTube) ou "qualquer pessoa com o link" (Drive).
 */
export type VideoRef = { provider: "youtube" | "vimeo" | "drive"; id: string; url: string };

export const MAX_VIDEOS = 4;

export function parseVideoUrl(raw: string): VideoRef | null {
  const s = raw.trim();
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, "");
  const yt = /^[A-Za-z0-9_-]{11}$/;
  if (host === "youtu.be") {
    const id = u.pathname.slice(1).split("/")[0];
    return yt.test(id) ? { provider: "youtube", id, url: `https://youtu.be/${id}` } : null;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "music.youtube.com") {
    const id = u.searchParams.get("v") ?? u.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] ?? "";
    return yt.test(id) ? { provider: "youtube", id, url: `https://youtu.be/${id}` } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = u.pathname.match(/(?:\/video)?\/(\d{6,12})(?:\/|$)/)?.[1];
    return id ? { provider: "vimeo", id, url: `https://vimeo.com/${id}` } : null;
  }
  if (host === "drive.google.com") {
    const id = u.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/)?.[1] ?? u.searchParams.get("id");
    return id && /^[A-Za-z0-9_-]{10,}$/.test(id) ? { provider: "drive", id, url: `https://drive.google.com/file/d/${id}/view` } : null;
  }
  return null;
}

/** Endereço do player incorporado (sem cookies de rastreio quando o serviço permite). */
export function embedUrl(v: VideoRef): string {
  if (v.provider === "youtube") return `https://www.youtube-nocookie.com/embed/${v.id}?rel=0`;
  if (v.provider === "vimeo") return `https://player.vimeo.com/video/${v.id}?dnt=1`;
  return `https://drive.google.com/file/d/${v.id}/preview`;
}

export const VIDEO_FRAME_SOURCES = ["https://www.youtube-nocookie.com", "https://player.vimeo.com", "https://drive.google.com"];
