import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "img-src 'self' data: blob: https:",
      "style-src 'self' 'unsafe-inline'",
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "font-src 'self' data:",
      "connect-src 'self'",
      // vídeos da página do evento (links do YouTube sem cookies, Vimeo e Google Drive; src/lib/video.ts)
      "frame-src https://www.youtube-nocookie.com https://player.vimeo.com https://drive.google.com",
      "frame-ancestors 'none'",
      "form-action 'self'",
      "base-uri 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  // imagem Docker enxuta para a VPS; na Netlify o adaptador oficial cuida do empacotamento
  output: process.env.NETLIFY ? undefined : "standalone",
  poweredByHeader: false,
  // só no `next dev`: o indicador fica no topo para não cobrir a barra de navegação inferior do celular
  devIndicators: { position: "top-right" },
  serverExternalPackages: ["postgres", "bcryptjs", "nodemailer"],
  // Endereço principal do site na Netlify (variável de build URL): base dos links de e-mail em
  // produção quando APP_URL não foi definido. Vem da Netlify, nunca da requisição.
  env: { NETLIFY_SITE_URL: process.env.URL ?? "" },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // comprovantes do Pix (imagem ou PDF enviados por convidados): abrem isolados, sem scripts
      { source: "/api/paginas/comprovante/:id", headers: [{ key: "Content-Security-Policy", value: "sandbox; default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'" }] },
    ];
  },
};

export default nextConfig;
