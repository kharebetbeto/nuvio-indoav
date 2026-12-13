const BASE_URL = "https://www.indoav.com";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  "Referer": BASE_URL + "/"
};

// Fungsi pencarian berdasarkan judul/kata kunci
async function searchVideo(query) {
  const searchUrl = `${BASE_URL}/?s=${encodeURIComponent(query)}`;
  const res = await fetch(searchUrl, { headers: HEADERS });
  const html = await res.text();

  // Ambil URL halaman video pertama dari hasil pencarian
  const match = html.match(/<a[^>]+href="(https:\/\/www\.indoav\.com\/[^"]+)"[^>]*>/i);
  return match ? match[1] : null;
}

// Fungsi utama yang dipanggil Nuvio untuk mengambil stream
async function getStreams(tmdbId, mediaType, season, episode, metadata) {
  try {
    const title = metadata?.title || "";
    if (!title) return [];

    const pageUrl = await searchVideo(title);
    if (!pageUrl) return [];

    const pageRes = await fetch(pageUrl, { headers: HEADERS });
    const pageHtml = await pageRes.text();

    const streams = [];

    // 1. Cek jika ada link langsung .m3u8 atau .mp4 di source halaman
    const directMatches = pageHtml.match(/https?:\/\/[^"'\\\s]+\.(?:m3u8|mp4)(?:\?[^"'\\\s]*)?/gi) || [];
    for (const streamUrl of [...new Set(directMatches)]) {
      streams.push({
        name: "IndoAV Direct",
        title: `${title} (Auto)`,
        url: streamUrl,
        quality: "1080p",
        headers: HEADERS
      });
    }

    // 2. Cek jika video memakai iframe embed player pihak ketiga
    const iframeMatch = pageHtml.match(/<iframe[^>]+src=["']([^"']+)["']/i);
    if (iframeMatch && streams.length === 0) {
      const embedUrl = iframeMatch[1].startsWith("//") ? "https:" + iframeMatch[1] : iframeMatch[1];
      const embedRes = await fetch(embedUrl, { headers: { ...HEADERS, Referer: pageUrl } });
      const embedHtml = await embedRes.text();

      const embedStream = embedHtml.match(/https?:\/\/[^"'\\\s]+\.(?:m3u8|mp4)(?:\?[^"'\\\s]*)?/i);
      if (embedStream) {
        streams.push({
          name: "IndoAV Embed",
          title: `${title} (Embed)`,
          url: embedStream[0],
          quality: "1080p",
          headers: { ...HEADERS, Referer: embedUrl }
        });
      }
    }

    return streams;
  } catch (err) {
    return [];
  }
}

module.exports = { getStreams };
