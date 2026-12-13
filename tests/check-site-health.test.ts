/** 公開中のサイトの異常検知(scripts/check-site-health.ts)のテスト */

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  checkEntries,
  checkSite,
  hasUnpublishedBookmarks,
  latestDueDate,
  main,
  parseArgs,
  parseFeed,
  type FeedEntry,
} from '../scripts/check-site-health.ts';
import { formatCivilDate } from '../scripts/lib/date.ts';
import { okResponse } from './helpers.ts';

const HOUR = 3_600_000;
// 2026-07-28 09:00 JST。07-26 分の締め切り（07-27 07:43 JST + 18時間 = 07-28 01:43 JST）は
// 過ぎ、07-27 分（07-28 07:43 JST + 18時間）はまだ
const NOW = new Date('2026-07-28T00:00:00Z');

const hoursAgo = (hours: number) => new Date(NOW.getTime() - hours * HOUR).toISOString();

function feed(...entries: string[]): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">${entries.join('')}
</feed>
`;
}

function entry({
  title = 'はてなブックマーク 2026年07月27日 の記事まとめ',
  href = 'https://example.com/2026/07/27/hatena-bookmarks/',
  updated = hoursAgo(6),
} = {}): string {
  return `
  <entry>
    <title type="html">${title}</title>
    <link href="${href}" rel="alternate" type="text/html"/>
    <published>${updated}</published>
    <updated>${updated}</updated>
  </entry>`;
}

function bookmarkFeed(...dates: string[]): string {
  const entries = dates.map((date, index) => `
    <item rdf:about="https://b.hatena.ne.jp/Buchi_6uclz1/bookmark-${index}">
      <title>記事 ${index}</title>
      <link>https://example.com/source-${index}</link>
      <dc:date>${date}</dc:date>
    </item>`);

  return `<?xml version="1.0" encoding="utf-8"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"
         xmlns:dc="http://purl.org/dc/elements/1.1/">
  ${entries.join('')}
</rdf:RDF>`;
}

const options = { maxDelayHours: 18, minEntries: 1, now: NOW };
const sourceOptions = { ...options, sourceFeed: 'https://example.com/bookmarks.xml' };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('parseFeed', () => {
  it('タイトル・リンク・日付を取り出す', () => {
    const [parsed] = parseFeed(feed(entry({ title: 'まとめ', href: 'https://example.com/a/' })));

    expect(parsed).toMatchObject({ title: 'まとめ', link: 'https://example.com/a/' });
  });

  it('記事が1件でも配列で返す', () => {
    expect(parseFeed(feed(entry()))).toHaveLength(1);
  });

  it('記事が複数でも全部返す', () => {
    expect(parseFeed(feed(entry(), entry({ href: 'https://example.com/b/' })))).toHaveLength(2);
  });

  it('記事がなければ空配列', () => {
    expect(parseFeed(feed())).toEqual([]);
  });

  it('<feed> でなければ例外', () => {
    expect(() => parseFeed('<rss><channel/></rss>')).toThrow(/feed/);
  });
});

describe('checkEntries', () => {
  const entries = (...items: Partial<FeedEntry>[]): FeedEntry[] =>
    items.map((item) => ({
      title: 'まとめ',
      link: 'https://example.com/a/',
      updated: hoursAgo(6),
      ...item,
    }));

  it('正常なフィードは問題なしとする', () => {
    expect(checkEntries(entries({}), options)).toEqual([]);
  });

  it('最新記事が古すぎたら止まっていると判断する', () => {
    const problems = checkEntries(entries({ updated: hoursAgo(72) }), options);

    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/自動更新が動いていない/);
  });

  it('締め切り済みの最後の日（07-26）の記事が出ていれば正常とする', () => {
    expect(checkEntries(entries({ updated: '2026-07-26T00:00:00Z' }), options)).toEqual([]);
  });

  it('締め切り済みの日（07-26）の記事が無ければ止まっていると判断する', () => {
    const problems = checkEntries(entries({ updated: '2026-07-25T00:00:00Z' }), options);

    expect(problems).toEqual([
      '最新記事は 2026-07-25 分で止まっています（2026-07-26 分まで出ているはず）。' +
        '自動更新が動いていない可能性があります',
    ]);
  });

  it('最新記事が新しければ古い記事があっても問題にしない', () => {
    expect(
      checkEntries(
        entries({ updated: hoursAgo(6) }, { link: 'https://example.com/b/', updated: hoursAgo(900) }),
        options
      )
    ).toEqual([]);
  });

  it('未来の日付を見つける', () => {
    const problems = checkEntries(entries({ updated: hoursAgo(-48) }), options);

    expect(problems.join()).toMatch(/未来/);
  });

  it('空のタイトルを見つける', () => {
    expect(checkEntries(entries({ title: '  ' }), options).join()).toMatch(/タイトルが空/);
  });

  it('URLの重複を見つける', () => {
    const problems = checkEntries(entries({}, {}), options);

    expect(problems.join()).toMatch(/同じURLの記事/);
  });

  it('リンクのない記事を見つける', () => {
    expect(checkEntries(entries({ link: '' }), options).join()).toMatch(/リンクのない記事/);
  });

  it('記事が足りなければ問題にする', () => {
    expect(checkEntries([], { ...options, minEntries: 1 }).join()).toMatch(/記事が 0 件/);
  });

  it('日付の読めない記事しかなければ問題にする', () => {
    expect(checkEntries(entries({ updated: undefined }), options).join()).toMatch(/読める日付/);
  });
});

describe('checkSite', () => {
  it('正常なサイトは ok を返す', async () => {
    const result = await checkSite('https://example.com/feed.xml', options, async () =>
      feed(entry())
    );

    expect(result).toMatchObject({ ok: true, entryCount: 1 });
  });

  it('取得できなければ ok=false（以降の検査はしない）', async () => {
    const result = await checkSite('https://example.com/feed.xml', options, async () => {
      throw new Error('HTTP 503');
    });

    expect(result.ok).toBe(false);
    expect(result.problems).toEqual(['フィードを取得できません: HTTP 503']);
  });

  it('フィードが壊れていれば ok=false', async () => {
    const result = await checkSite('https://example.com/feed.xml', options, async () => '<rss/>');

    expect(result.ok).toBe(false);
    expect(result.problems.join()).toMatch(/壊れています/);
  });

  it('既定では実際に HTTP で取りに行く', async () => {
    const fetchMock = vi.fn(async () => okResponse(feed(entry()), 'application/xml'));
    vi.stubGlobal('fetch', fetchMock);

    const result = await checkSite('https://example.com/feed.xml', options);

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(result.ok).toBe(true);
  });

  it('古い記事でも対象日の新しいブックマークがなければ正常とする', async () => {
    const result = await checkSite('https://example.com/feed.xml', sourceOptions, async (url) =>
      url === sourceOptions.sourceFeed
        ? bookmarkFeed(hoursAgo(96))
        : feed(entry({ updated: hoursAgo(72) }))
    );

    expect(result).toMatchObject({ ok: true, sourceIdle: true, entryCount: 1 });
    expect(result.problems).toEqual([]);
  });

  it('古い記事の後に締め切り済みの日のブックマークがあれば停止を検知する', async () => {
    const result = await checkSite('https://example.com/feed.xml', sourceOptions, async (url) =>
      url === sourceOptions.sourceFeed
        ? bookmarkFeed(hoursAgo(36))
        : feed(entry({ updated: hoursAgo(72) }))
    );

    expect(result.ok).toBe(false);
    expect(result.problems.join()).toMatch(/自動更新が動いていない/);
  });

  it('日次実行が大きく遅れていても、記事が毎日出ていれば異常にしない', async () => {
    // 2026-12-12 の実例: 12-11 分の記事は 20:59 JST に生成され、点検は 12-13 00:19 JST に
    // 動いた。12-12 のブックマークはまだ締め切り前（12-13 07:43 JST の実行の対象）
    const now = new Date('2026-12-12T15:19:14Z');
    const result = await checkSite(
      'https://example.com/feed.xml',
      { ...sourceOptions, now },
      async (url) =>
        url === sourceOptions.sourceFeed
          ? bookmarkFeed('2026-12-12T10:00:00+09:00', '2026-12-11T10:00:00+09:00')
          : feed(entry({ updated: '2026-12-11T00:00:00Z' }))
    );

    expect(result).toMatchObject({ ok: true });
    expect(result.problems).toEqual([]);
  });

  it('遅れの猶予を過ぎても前日分が出ていなければ停止を検知する', async () => {
    const now = new Date('2026-12-12T17:00:00Z'); // 12-11 分の締め切り（12-13 01:43 JST）の後
    const result = await checkSite(
      'https://example.com/feed.xml',
      { ...sourceOptions, now },
      async (url) =>
        url === sourceOptions.sourceFeed
          ? bookmarkFeed('2026-12-11T10:00:00+09:00')
          : feed(entry({ updated: '2026-12-10T00:00:00Z' }))
    );

    expect(result.ok).toBe(false);
    expect(result.problems.join()).toMatch(/2026-12-10 分で止まっています/);
  });

  it('当日のブックマークは翌朝の生成対象なので停止とみなさない', async () => {
    const result = await checkSite('https://example.com/feed.xml', sourceOptions, async (url) =>
      url === sourceOptions.sourceFeed
        ? bookmarkFeed(hoursAgo(2))
        : feed(entry({ updated: hoursAgo(72) }))
    );

    expect(result).toMatchObject({ ok: true, sourceIdle: true });
  });

  it('元RSSの確認に失敗したときは古い記事を正常扱いしない', async () => {
    const result = await checkSite('https://example.com/feed.xml', sourceOptions, async (url) => {
      if (url === sourceOptions.sourceFeed) throw new Error('HTTP 503');
      return feed(entry({ updated: hoursAgo(72) }));
    });

    expect(result.ok).toBe(false);
    expect(result.problems.join()).toMatch(/ブックマーク元を確認できません: HTTP 503/);
    expect(result.problems.join()).toMatch(/自動更新が動いていない/);
  });

  it('ブックマークがなくても別のフィード異常は見逃さない', async () => {
    const result = await checkSite('https://example.com/feed.xml', sourceOptions, async (url) =>
      url === sourceOptions.sourceFeed
        ? bookmarkFeed()
        : feed(entry({ title: '', updated: hoursAgo(72) }))
    );

    expect(result.ok).toBe(false);
    expect(result.problems).toEqual(['タイトルが空の記事がフィードに含まれています']);
  });
});

describe('latestDueDate', () => {
  const due = (iso: string) => formatCivilDate(latestDueDate(new Date(iso), 18));

  it('D日分は D+1日 07:43 JST から18時間後に締め切りになる', () => {
    // 12-11 分の締め切りは 12-13 01:43 JST = 12-12 16:43 UTC
    expect(due('2026-12-12T16:42:59Z')).toBe('2026-12-10');
    expect(due('2026-12-12T16:43:00Z')).toBe('2026-12-11');
  });

  it('予定どおりの点検時刻（10:00 JST）では前々日分までを求める', () => {
    expect(due('2026-12-13T01:00:00Z')).toBe('2026-12-11');
  });

  it('猶予を0にすると生成予定時刻ちょうどで締め切る', () => {
    expect(formatCivilDate(latestDueDate(new Date('2026-12-12T22:43:00Z'), 0))).toBe('2026-12-12');
  });
});

describe('hasUnpublishedBookmarks', () => {
  const latestPublished = new Date(hoursAgo(72));

  it('空の元RSSは未公開ブックマークなしとする', () => {
    expect(hasUnpublishedBookmarks(bookmarkFeed(), latestPublished, NOW)).toBe(false);
  });

  it('元RSSが壊れていれば例外にする', () => {
    expect(() => hasUnpublishedBookmarks('<broken/>', latestPublished, NOW)).toThrow(/形式/);
  });
});

describe('parseArgs', () => {
  it('既定値を持つ', () => {
    expect(parseArgs([])).toMatchObject({ maxDelayHours: 18, minEntries: 1 });
  });

  it('引数を読む', () => {
    expect(parseArgs(['--feed', 'https://example.com/f.xml', '--max-delay-hours=24'])).toMatchObject({
      feed: 'https://example.com/f.xml',
      maxDelayHours: 24,
    });
  });

  it('ブックマーク元のRSSを変更できる', () => {
    expect(parseArgs(['--source-feed', 'https://example.com/bookmarks.xml'])).toMatchObject({
      sourceFeed: 'https://example.com/bookmarks.xml',
    });
  });

  it('知らない引数は例外', () => {
    expect(() => parseArgs(['--nope'])).toThrow(/不明な引数/);
  });
});

describe('main', () => {
  it('正常なら 0 を返す', async () => {
    // main() は options を受け取らず実時刻で判定するため、記事の日時も実時刻から
    // 作る。固定の NOW を使うと、その日の締め切りを過ぎた日にこのテストが落ちる。
    const fresh = entry({ updated: new Date(Date.now() - 6 * HOUR).toISOString() });
    vi.stubGlobal('fetch', async () => okResponse(feed(fresh), 'application/xml'));
    vi.spyOn(process.stdout, 'write').mockReturnValue(true);

    expect(await main(['--feed', 'https://example.com/feed.xml'])).toBe(0);
  });

  it('異常があれば 1 を返す', async () => {
    vi.stubGlobal('fetch', async () => okResponse(feed(), 'application/xml'));
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    expect(await main(['--feed', 'https://example.com/feed.xml'])).toBe(1);
  });

  it('引数が不正なら 2 を返す', async () => {
    vi.spyOn(process.stderr, 'write').mockReturnValue(true);

    expect(await main(['--nope'])).toBe(2);
  });
});
