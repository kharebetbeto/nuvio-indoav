const BASE_URL = "https://www.indoav.com";
const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Referer": BASE_URL + "/"
};

function fetchWithTimeout(url, options, timeoutMs) {
  if (typeof setTimeout === "function") {
    return Promise.race([
      fetch(url, options),
      new Promise(function (_, reject) {
        setTimeout(function () {
          reject(new Error("Timeout 8 detik"));
        }, timeoutMs || 8000);
      })
    ]);
  }
  return fetch(url, options);
}

function extractMediaUrls(html) {
  const regex = /https?:\/\/[^"'\\\s<>]+\.(?:m3u8|mp4)(?:\?[^"'\\\s<>]*)?/gi;
  const matches = html.match(regex) || [];
  return [...new Set(matches)];
}

async function getStreams(tmdbId, mediaType, season, episode) {
  try {
    const homeRes = await fetchWithTimeout(BASE_URL + "/", { headers: HEADERS }, 8000);
    if (!homeRes || !homeRes.ok) {
      return [{
        name: "IndoAV [Status]",
        title: "Gagal akses IndoAV (HTTP " + (homeRes ? homeRes.status : "Error") + ")",
        url: BASE_URL,
        quality: "Info"
      }];
    }

    const homeHtml = await homeRes.text();
    const postMatch = homeHtml.match(/<a[^>]+href="(https?:\/\/(?:www\.)?indoav\.com\/(?!category|tag|page|wp-)[^"#?]+)"/i);

    if (!postMatch) {
      return [{
        name: "IndoAV [Status]",
        title: "Halaman terbuka (" + homeHtml.length + " karakter), tapi link video tidak ditemukan / terblokir Cloudflare",
        url: BASE_URL,
        quality: "Info"
      }];
    }

    const pageUrl = postMatch[1];
    const pageRes = await fetchWithTimeout(pageUrl, { headers: HEADERS }, 8000);
    const pageHtml = await pageRes.text();
    const streams = [];

    const directUrls = extractMediaUrls(pageHtml);
    for (const url of directUrls) {
      streams.push({
        name: "IndoAV",
        title: "Direct Stream",
        url: url,
        quality: "1080p",
        headers: { ...HEADERS, Referer: pageUrl }
      });
    }

    if (streams.length === 0) {
      const iframeMatch = pageHtml.match(/<iframe[^>]+src=["']([^"']+)["']/i);
      if (iframeMatch) {
        let embedUrl = iframeMatch[1].startsWith("//") ? "https:" + iframeMatch[1] : iframeMatch[1];
        const embedRes = await fetchWithTimeout(embedUrl, { headers: { ...HEADERS, Referer: pageUrl } }, 8000);
        const embedHtml = await embedRes.text();
        const embedUrls = extractMediaUrls(embedHtml);
        for (const url of embedUrls) {
          streams.push({
            name: "IndoAV",
            title: "Embed Stream",
            url: url,
            quality: "1080p",
            headers: { ...HEADERS, Referer: embedUrl }
          });
        }
      }
    }

    if (streams.length === 0) {
      return [{
        name: "IndoAV [Status]",
        title: "Halaman video ditemukan, tapi player terenkripsi: " + pageUrl,
        url: pageUrl,
        quality: "Info"
      }];
    }

    return streams;
  } catch (err) {
    return [{
      name: "IndoAV [Error]",
      title: "Koneksi gagal: " + (err && err.message ? err.message : "Unknown error"),
      url: BASE_URL,
      quality: "Error"
    }];
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { getStreams };
}
