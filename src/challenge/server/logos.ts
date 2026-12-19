/**
 * Club logos for مسيرة لاعب, from TheSportsDB's free API (no account, no cost).
 * The host searches by club name and picks one; the server then copies that
 * badge into our own media store, so the game never depends on the outside
 * site while it is being played, and no logo is kept in the code repository.
 */
const API = "https://www.thesportsdb.com/api/v1/json/123/searchteams.php?t=";
const BADGE_HOST = "r2.thesportsdb.com";
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;

export type LogoHit = { name: string; country: string; badge: string };

type Fetch = typeof fetch;

/** Only badge images from TheSportsDB's own image host may be copied. */
export function isBadgeUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return (
      u.protocol === "https:" &&
      u.hostname === BADGE_HOST &&
      /^\/images\/media\/team\/badge\/[\w-]+\.(png|jpe?g)$/i.test(u.pathname) &&
      !u.search
    );
  } catch {
    return false;
  }
}

/** Common Arabic club names → the English name TheSportsDB knows. */
const ARABIC: Record<string, string> = {
  الهلال: "Al Hilal SFC",
  النصر: "Al Nassr",
  الاتحاد: "Al-Ittihad Jeddah",
  الأهلي: "Al-Ahli Saudi",
  الاهلي: "Al-Ahli Saudi",
  الشباب: "Al-Shabab Riyadh",
  الاتفاق: "Al-Ettifaq",
  التعاون: "Al-Taawoun",
  الفتح: "Al-Fateh",
  الفيصلي: "Al-Faisaly",
  "ريال مدريد": "Real Madrid",
  برشلونة: "Barcelona",
  "أتلتيكو مدريد": "Atletico Madrid",
  "اتلتيكو مدريد": "Atletico Madrid",
  إشبيلية: "Sevilla",
  فالنسيا: "Valencia",
  "مانشستر يونايتد": "Manchester United",
  "مانشستر سيتي": "Manchester City",
  ليفربول: "Liverpool",
  تشيلسي: "Chelsea",
  أرسنال: "Arsenal",
  ارسنال: "Arsenal",
  توتنهام: "Tottenham",
  يوفنتوس: "Juventus",
  ميلان: "AC Milan",
  "إنتر ميلان": "Inter Milan",
  "انتر ميلان": "Inter Milan",
  الإنتر: "Inter Milan",
  روما: "Roma",
  نابولي: "Napoli",
  "بايرن ميونخ": "Bayern Munich",
  دورتموند: "Borussia Dortmund",
  "باريس سان جيرمان": "Paris Saint Germain",
  "سبورتنغ لشبونة": "Sporting CP",
  بنفيكا: "Benfica",
  بورتو: "Porto",
  أياكس: "Ajax",
  اياكس: "Ajax",
  الزمالك: "Zamalek",
  "الأهلي المصري": "Al Ahly",
  الوداد: "Wydad",
  الرجاء: "Raja Casablanca",
  الترجي: "Esperance",
  "انتر ميامي": "Inter Miami",
  "إنتر ميامي": "Inter Miami",
  سانتوس: "Santos",
  "بوكا جونيورز": "Boca Juniors",
  "ريفر بليت": "River Plate",
};

/** "سبورتنغ لشبونة (2002)" → "Sporting CP" */
export function logoQueries(raw: string): string[] {
  const q = raw
    .replace(/\(.*?\)/g, "")
    .replace(/[0-9٠-٩]+/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);
  if (!q) return [];
  const mapped = ARABIC[q] ?? ARABIC[q.replace(/^نادي\s+/, "")];
  if (mapped) return [mapped]; // a known club: its exact name is enough
  const base = q;
  const out = [base];
  if (!/[\u0600-\u06FF]/.test(base)) {
    const bare = base.replace(/^Al[-\s]/i, "");
    out.push(`Al ${bare} SFC`, `${base} FC`, `Al-${bare}`);
  }
  return [...new Set(out)].slice(0, 4);
}

export async function searchLogos(
  query: string,
  f: Fetch = fetch,
): Promise<LogoHit[]> {
  const queries = logoQueries(query);
  if (!queries.length) return [];
  // One request at a time (the free API limits how fast we may ask), stopping once something is found.
  const seen = new Set<string>();
  const hits: LogoHit[] = [];
  let failures = 0;
  for (const q of queries) {
    try {
      const res = await f(API + encodeURIComponent(q), {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`logo search ${res.status}`);
      const body = (await res.json()) as {
        teams?:
          | {
              strTeam?: string;
              strCountry?: string;
              strBadge?: string;
              strSport?: string;
            }[]
          | null;
      };
      for (const t of body.teams ?? []) {
        if (
          (t.strSport ?? "Soccer") !== "Soccer" ||
          !t.strBadge ||
          !isBadgeUrl(t.strBadge) ||
          seen.has(t.strBadge)
        )
          continue;
        seen.add(t.strBadge);
        hits.push({
          name: String(t.strTeam ?? ""),
          country: String(t.strCountry ?? ""),
          badge: t.strBadge,
        });
      }
    } catch {
      failures++;
    }
    if (hits.length) break;
  }
  if (!hits.length && failures === queries.length)
    throw new Error("logo search failed");
  return hits.slice(0, 8);
}

export async function fetchLogo(
  url: string,
  f: Fetch = fetch,
): Promise<{ mime: string; data: Buffer }> {
  if (!isBadgeUrl(url)) throw new Error("not a badge url");
  const res = await f(url, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    redirect: "error",
  });
  if (!res.ok) throw new Error(`logo ${res.status}`);
  const mime = String(res.headers.get("content-type") ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (mime !== "image/png" && mime !== "image/jpeg")
    throw new Error("logo is not png/jpeg");
  const data = Buffer.from(await res.arrayBuffer());
  if (!data.length || data.length > MAX_LOGO_BYTES)
    throw new Error("logo size");
  return { mime, data };
}
