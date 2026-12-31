import type { TagMap } from '../core/types';

const URL_ = 'https://graphql.anilist.co';
const BATCH = 50;

export interface Popular { id: number; title: string; cover: string; episodes: number | null; format: string }

async function query(q: string, variables: object, http: typeof fetch, tries = 2): Promise<any> {
  const res = await http(URL_, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, variables }),
  });
  if (res.status === 429 && tries > 0) {
    const wait = Number(res.headers.get('Retry-After')) || 60;
    await new Promise(r => setTimeout(r, wait * 1000));
    return query(q, variables, http, tries - 1);
  }
  if (!res.ok) throw new Error(`AniList answered with error ${res.status}.`);
  return (await res.json()).data;
}

const web: typeof fetch = (...a) => fetch(...a);

/** Tags for shows we haven't looked up yet. A show AniList doesn't know gets an empty list, so we don't ask again. */
export async function fetchTags(ids: number[], known: TagMap, http = web): Promise<TagMap> {
  const missing = ids.filter(id => !known[id]);
  const out: TagMap = { ...known };
  for (let i = 0; i < missing.length; i += BATCH) {
    const ask = missing.slice(i, i + BATCH);
    const data = await query(
      `query($ids:[Int]){Page(perPage:${BATCH}){media(idMal_in:$ids,type:ANIME){idMal tags{name rank isMediaSpoiler isGeneralSpoiler}}}}`,
      { ids: ask }, http);
    for (const id of ask) out[id] = [];
    for (const m of data.Page.media) {
      out[m.idMal] = m.tags.map((t: any) => ({
        name: t.name, rank: t.rank, spoiler: t.isMediaSpoiler || t.isGeneralSpoiler,
      }));
    }
  }
  return out;
}

export async function popularIn(year: number, page = 1, http = web): Promise<Popular[]> {
  const data = await query(
    `query($year:Int,$page:Int){Page(page:$page,perPage:50){media(seasonYear:$year,type:ANIME,isAdult:false,status:FINISHED,
      format_in:[TV,TV_SHORT,MOVIE,ONA,OVA],sort:POPULARITY_DESC){idMal title{romaji english} coverImage{large} episodes format}}}`,
    { year, page }, http);
  return data.Page.media.filter((m: any) => m.idMal).map((m: any) => ({
    id: m.idMal, title: m.title.english ?? m.title.romaji, cover: m.coverImage.large, episodes: m.episodes, format: m.format,
  }));
}
