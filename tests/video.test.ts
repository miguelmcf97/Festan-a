import { describe, expect, it } from "vitest";
import { embedUrl, parseVideoUrl } from "@/lib/video";
import { paletteOf, templateForEventType, templateOf, TEMPLATES } from "@/lib/site-templates";

describe("links de vídeo", () => {
  it("reconhece YouTube (watch, youtu.be, shorts), Vimeo e Google Drive", () => {
    expect(parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10")).toEqual({ provider: "youtube", id: "dQw4w9WgXcQ", url: "https://youtu.be/dQw4w9WgXcQ" });
    expect(parseVideoUrl("youtu.be/dQw4w9WgXcQ")?.id).toBe("dQw4w9WgXcQ");
    expect(parseVideoUrl("https://youtube.com/shorts/dQw4w9WgXcQ")?.id).toBe("dQw4w9WgXcQ");
    expect(parseVideoUrl("https://vimeo.com/76979871")).toMatchObject({ provider: "vimeo", id: "76979871" });
    expect(parseVideoUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing")).toMatchObject({ provider: "drive", id: "1AbCdEfGhIjKlMnOp" });
  });
  it("recusa outros sites e IDs estranhos", () => {
    expect(parseVideoUrl("https://exemplo.com/video.mp4")).toBeNull();
    expect(parseVideoUrl("https://youtube.com/watch?v=<script>")).toBeNull();
    expect(parseVideoUrl("javascript:alert(1)")).toBeNull();
  });
  it("monta o player sem cookies de rastreio", () => {
    expect(embedUrl({ provider: "youtube", id: "dQw4w9WgXcQ", url: "" })).toBe("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0");
    expect(embedUrl({ provider: "vimeo", id: "76979871", url: "" })).toContain("dnt=1");
  });
});

describe("modelos da página", () => {
  it("sugere o modelo pelo tipo da festa e cai no clássico", () => {
    expect(templateForEventType("CASAMENTO")).toBe("casamento");
    expect(templateForEventType("ANIVERSARIO_INFANTIL")).toBe("infantil");
    expect(templateForEventType("CHA_REVELACAO")).toBe("cha");
    expect(templateForEventType("OUTRO")).toBe("classico");
    expect(templateOf("inexistente").key).toBe("classico");
  });
  it("usa a primeira paleta quando a salva não é do modelo", () => {
    expect(paletteOf(templateOf("casamento"), "arcoiris").key).toBe("marfim");
    expect(paletteOf(templateOf("infantil"), "safari").key).toBe("safari");
  });
  it("todo modelo tem textos nos dois idiomas", () => {
    for (const t of Object.values(TEMPLATES)) for (const c of Object.values(t.copy)) expect(c.pt && c.en).toBeTruthy();
  });
});
