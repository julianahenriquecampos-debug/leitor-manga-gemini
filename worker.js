export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/extract") {
      return handleExtract(url);
    }

    if (url.pathname === "/api/image") {
      return handleImage(url);
    }

    return env.ASSETS.fetch(request);
  }
};

async function handleExtract(url) {
  const targetUrl = url.searchParams.get("url");
  if (!targetUrl) {
    return new Response(JSON.stringify({ erro: "URL não informada." }), {
      status: 400,
      headers: { "Content-Type": "application/json" }
    });
  }

  try {
    const mdMatch = targetUrl.match(/mangadex\.org\/chapter\/([a-f0-9-]+)/i);
    if (mdMatch) {
      const chapterId = mdMatch[1];
      const apiRes = await fetch(`https://api.mangadex.org/at-home/server/${chapterId}`, {
        headers: { "User-Agent": "LeitorMangaGemini/1.0" }
      });
      const data = await apiRes.json();
      if (!data.chapter) throw new Error("Capítulo não encontrado no MangaDex.");

      const baseUrl = data.baseUrl;
      const hash = data.chapter.hash;
      const images = data.chapter.data.map((file) => `${baseUrl}/data/${hash}/${file}`);

      return new Response(JSON.stringify({ images, referer: "https://mangadex.org/" }), {
        headers: { "Content-Type": "application/json" }
      });
    }

    const response = await fetch(targetUrl, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });

    if (!response.ok) throw new Error(`O site bloqueou o acesso (Status ${response.status}).`);
    const html = await response.text();

    const imgRegex = /<img[^>]+(?:data-src|data-lazy-src|data-original|src)=["']([^"']+)["'][^>]*>/gi;
    const found = new Set();
    let match;

    while ((match = imgRegex.exec(html)) !== null) {
      const rawUrl = match[1].trim();
      if (!rawUrl || rawUrl.startsWith("data:")) continue;
      if (/\.(svg|gif|ico)(\?|$)/i.test(rawUrl)) continue;
      if (/(logo|avatar|banner|icon|favicon|ads)/i.test(rawUrl)) continue;

      try {
        const fullUrl = new URL(rawUrl, targetUrl).href;
        found.add(fullUrl);
      } catch (_) {}
    }

    const images = Array.from(found);
    if (images.length === 0) {
      throw new Error("Nenhuma página encontrada. O site pode usar proteção anti-bot.");
    }

    return new Response(JSON.stringify({ images, referer: targetUrl }), {
      headers: { "Content-Type": "application/json" }
    });
  } catch (err) {
    return new Response(JSON.stringify({ erro: err.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}

async function handleImage(url) {
  const imgUrl = url.searchParams.get("url");
  const referer = url.searchParams.get("referer") || "";

  if (!imgUrl) return new Response("URL ausente", { status: 400 });

  try {
    const res = await fetch(imgUrl, {
      headers: {
        "Referer": referer,
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
      }
    });

    if (!res.ok) return new Response("Erro ao carregar imagem", { status: res.status });

    const contentType = res.headers.get("content-type") || "image/jpeg";
    return new Response(res.body, {
      headers: {
        "Content-Type": contentType,
        "Access-Control-Allow-Origin": "*",
        "Cache-Control": "no-store"
      }
    });
  } catch (err) {
    return new Response("Erro interno", { status: 500 });
  }
}