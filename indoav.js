const BASE_URL = "https://www.indoav.com";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Referer": BASE_URL + "/"
};

function extractMediaUrls(html) {
  const regex = /https?:\/\/[^"'\\\s<>]+\.(?:m3u8|mp4)(?:\?[^"'\\\s<>]*)?/gi;
  const matches = html.match(regex) || [];
  return [...new Set(matches)];
}

async function extractFromPage(pageUrl, labelTitle) {
  const streams = [];
  const res = await fetch(pageUrl, { headers: HEADERS });
  if (!res.ok) return streams;
  const html = await res.text();

  // 1. Cek link .m3u8 atau .mp4 langsung di halaman
  const directUrls = extractMediaUrls(html);
  for (const url of directUrls) {
    streams.push({
      name: "IndoAV",
      title: `${labelTitle} (Direct)`,
      url: url,
      quality: "1080p",
      headers: { ...HEADERS, Referer: pageUrl }
    });
  }

  // 2. Cek semua iframe embed player jika belum ketemu direct link
  if (streams.length === 0) {
    const iframeRegex = /<iframe[^>]+src=["']([^"']+)["']/gi;
    let match;
    while ((match = iframeRegex.exec(html)) !== null) {
      let embedUrl = match[1];
      if (embedUrl.startsWith("//")) embedUrl = "https:" + embedUrl;
      if (!embedUrl.startsWith("http")) continue;

      try {
        const embedRes = await fetch(embedUrl, {
          headers: { ...HEADERS, Referer: pageUrl }
        });
        if (!embedRes.ok) continue;
        const embedHtml = await embedRes.text();
        const embedUrls = extractMediaUrls(embedHtml);
        for (const url of embedUrls) {
          streams.push({
            name: "IndoAV",
            title: `${labelTitle} (Embed)`,
            url: url,
            quality: "1080p",
            headers: { ...HEADERS, Referer: embedUrl }
          });
        }
      } catch (e) {
        // Lanjut ke iframe berikutnya
      }
    }
  }

  return streams;
}

async function getStreams(tmdbId, mediaType, season, episode, metadata) {
  try {
    const title = (metadata && metadata.title) ? metadata.title.trim() : "";
    let targetUrl = "";

    // 1. Cari berdasarkan judul jika tersedia
    if (title) {
      const searchUrl = `${BASE_URL}/?s=${encodeURIComponent(title)}`;
      const searchRes = await fetch(searchUrl, { headers: HEADERS });
      if (searchRes.ok) {
        const searchHtml = await searchRes.text();
        const postMatch = searchHtml.match(/<a[^>]+href="(https?:\/\/(?:www\.)?indoav\.com\/(?!category|tag|page|wp-)[^"#?]+)"/i);
        if (postMatch) targetUrl = postMatch[1];
      }
    }

    // 2. Fallback ke video terbaru di beranda (berguna saat tombol Test Provider ditekan)
    if (!targetUrl) {
      const homeRes = await fetch(BASE_URL + "/", { headers: HEADERS });
      if (homeRes.ok) {
        const homeHtml = await homeRes.text();
        const homeMatch = homeHtml.match(/<a[^>]+href="(https?:\/\/(?:www\.)?indoav\.com\/(?!category|tag|page|wp-)[^"#?]+)"/i);
        if (homeMatch) targetUrl = homeMatch[1];
      }
    }

    if (!targetUrl) return [];
    return await extractFromPage(targetUrl, title || "IndoAV Stream");
  } catch (err) {
    return [];
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { getStreams };
}
