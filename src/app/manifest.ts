import type { MetadataRoute } from "next";

/** Permite "Adicionar à tela inicial": abre em tela cheia, como aplicativo. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Planfest — planeje sua festa",
    short_name: "Planfest",
    description: "Planeje sua festa com IA e encontre fornecedores na Região Metropolitana do Rio.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#e5384f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Planejar com IA", url: "/planejar" },
      { name: "Buscar fornecedores", url: "/fornecedores" },
      { name: "Minhas festas", url: "/painel" },
    ],
  };
}
