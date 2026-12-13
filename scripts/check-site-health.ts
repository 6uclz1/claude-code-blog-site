/**
 * 公開中のサイトの異常検知。
 *
 * 公開前ゲート（validate-build.ts）はビルド結果しか見ないので、
 * 「ワークフローが緑のまま記事が作られなくなった」「デプロイが古い成果物を
 * 出し続けている」といった、CI が失敗しないまま静かに壊れる状態は捕まえられない。
 * ここでは実際に公開されている feed.xml を取りに行って、
 *
 *   - サイトが応答するか
 *   - フィードが壊れていないか（空タイトル・URL重複）
 *   - 締め切りを過ぎた日の記事が出ているか（日次更新が止まっていないか）
 *
 * を確かめる。定期実行して、問題があれば issue を立てるのに使う。
 *
 * 使い方:
 *     npm run health-check -- --feed https://example.com/feed.xml --max-delay-hours 18
 */

import { parseAtomFeed } from './lib/atom.ts';
import { parseFlags, parseNumber, runIfMain } from './lib/cli.ts';
import { addDays, type CivilDate, formatCivilDate, jstDateOf } from './lib/date.ts';
import { fetchText } from './lib/http.ts';
import { describeError } from './lib/logger.ts';
import { entryDatesJst, HATENA_RSS_URL, parseFeed as parseBookmarkFeed } from './lib/rss.ts';
import { createXmlParser, isNode } from './lib/xml-node.ts';

const DEFAULT_FEED_URL = 'https://6uclz1.github.io/claude-code-blog-site/feed.xml';

/**
 * D日の記事を作る日次実行の予定時刻（D+1日の 0:00 JST からの分）。
 * update-blog.yml の cron `43 22 * * *`（UTC）= 07:43 JST。
 */
const GENERATION_MINUTES_AFTER_MIDNIGHT_JST = 7 * 60 + 43;

/**
 * 日次実行が予定時刻からどれだけ遅れても異常としないか（時間）。
 *
 * GitHub Actions の schedule は混雑時に大きく遅れる。2026-12-10〜12 は記事の生成が
 * 予定より約13時間遅れ（19:50〜20:59 JST）、点検も 0 時 JST を回ってから動いた。
 * 以前は「最新記事が36時間以内か」を実時刻で測っていたため、記事が毎日出ているのに
 * 3日続けて異常を報告した。予定時刻＋この猶予を過ぎてもその日の記事が無いときだけ鳴らす
 */
const DEFAULT_MAX_DELAY_HOURS = 18;

const FETCH_TIMEOUT_MS = 30_000;

const MS_PER_HOUR = 3_600_000;

const parser = createXmlParser();

export interface FeedEntry {
  title: string;
  link: string;
  updated?: string;
}

/** Atom フィードから記事を取り出す。読めない形なら例外 */
export function parseFeed(xml: string): FeedEntry[] {
  const entries = parseAtomFeed(xml);
  if (!entries) throw new Error('Atom の <feed> がありません');

  return entries.map(({ title, link, updated, published }) => ({
    title,
    link,
    updated: updated || published || undefined,
  }));
}

export interface CheckOptions {
  /** 日次実行の予定時刻からの遅れの許容（時間） */
  maxDelayHours: number;
  minEntries: number;
  now?: Date;
  /** 更新停止と「対象日にブックマークがない正常な停止」を区別するための元RSS */
  sourceFeed?: string;
}

/** フィードの中身を検査して、見つかった異常を日本語で返す */
export function checkEntries(entries: FeedEntry[], options: CheckOptions): string[] {
  return [
    ...structureProblems(entries, options.minEntries),
    ...freshnessProblems(entries, options.maxDelayHours, options.now ?? new Date()),
  ];
}

/** 件数・空タイトル・リンクの欠落と重複 */
function structureProblems(entries: FeedEntry[], minEntries: number): string[] {
  const problems: string[] = [];

  if (entries.length < minEntries) {
    problems.push(`フィードの記事が ${entries.length} 件しかありません（${minEntries} 件以上を期待）`);
  }

  if (entries.some((entry) => entry.title.trim() === '')) {
    problems.push('タイトルが空の記事がフィードに含まれています');
  }

  const seen = new Set<string>();
  for (const entry of entries) {
    if (entry.link === '') {
      problems.push('リンクのない記事がフィードに含まれています');
      continue;
    }
    if (seen.has(entry.link)) problems.push(`同じURLの記事が複数あります: ${entry.link}`);
    seen.add(entry.link);
  }

  return problems;
}

/**
 * 記事が出ているべき最後の日。
 *
 * D日の記事は D+1日 07:43 JST の実行で作られる。その予定時刻に
 * maxDelayHours を足した時刻を過ぎていれば D日分は締め切り済み。
 */
export function latestDueDate(now: Date, maxDelayHours: number): CivilDate {
  const shifted = new Date(
    now.getTime() - (GENERATION_MINUTES_AFTER_MIDNIGHT_JST * 60_000 + maxDelayHours * MS_PER_HOUR)
  );
  return addDays(jstDateOf(shifted), -1);
}

/** 最新記事が締め切り済みの日に追いついていなければ true */
function isBehind(newest: Date, now: Date, maxDelayHours: number): boolean {
  return formatCivilDate(jstDateOf(newest)) < formatCivilDate(latestDueDate(now, maxDelayHours));
}

/**
 * 「更新が止まった」を捕まえるのがこの検査の主目的。
 * 最新1件だけ見れば足りる（古い記事の日付は変わらない）
 */
function freshnessProblems(entries: FeedEntry[], maxDelayHours: number, now: Date): string[] {
  const newest = newestTimestamp(entries);
  if (newest === undefined) {
    return entries.length > 0 ? ['フィードの記事に読める日付がありません'] : [];
  }

  if (isBehind(newest, now, maxDelayHours)) {
    return [
      `最新記事は ${formatCivilDate(jstDateOf(newest))} 分で止まっています` +
        `（${formatCivilDate(latestDueDate(now, maxDelayHours))} 分まで出ているはず）。` +
        '自動更新が動いていない可能性があります',
    ];
  }
  // 未来の日付は、生成時に実行時刻を使ってしまったときに出る典型的な壊れ方
  if (hoursBetween(newest, now) < -24) {
    return [`最新記事の日付が未来になっています: ${newest.toISOString()}`];
  }
  return [];
}

function hoursBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / MS_PER_HOUR;
}

function newestTimestamp(entries: FeedEntry[]): Date | undefined {
  let newest: Date | undefined;
  for (const entry of entries) {
    if (!entry.updated) continue;
    const parsed = new Date(entry.updated);
    if (Number.isNaN(parsed.getTime())) continue;
    if (!newest || parsed > newest) newest = parsed;
  }
  return newest;
}

/**
 * 最後に公開した日より後で、記事の締め切り（latestDueDate）を過ぎたブックマークがあるか。
 *
 * 当日のブックマークは翌朝にまとめるため、まだ記事がなくても異常ではない。
 * 空のRSSは正常だが、壊れたRSSや日付を読めない記事で停止を見逃さないようにする。
 */
export function hasUnpublishedBookmarks(
  xml: string,
  latestPublished: Date,
  now: Date = new Date(),
  maxDelayHours: number = DEFAULT_MAX_DELAY_HOURS
): boolean {
  let document: unknown;
  try {
    document = parser.parse(xml);
  } catch (error) {
    throw new Error(`RSSを解析できません: ${describeError(error)}`);
  }

  if (
    !isNode(document) ||
    !['rdf:RDF', 'rss', 'feed'].some((root) => isNode(document[root]))
  ) {
    throw new Error('RSSの形式を認識できません');
  }

  const publishedDate = formatCivilDate(jstDateOf(latestPublished));
  const latestExpectedDate = formatCivilDate(latestDueDate(now, maxDelayHours));

  for (const bookmark of parseBookmarkFeed(xml)) {
    const dates = entryDatesJst(bookmark);
    if (dates.length === 0) {
      throw new Error(`ブックマークの日付を読み取れません: ${bookmark.link || '(URLなし)'}`);
    }

    if (
      dates.some((date) => {
        const day = formatCivilDate(date);
        return day > publishedDate && day <= latestExpectedDate;
      })
    ) {
      return true;
    }
  }

  return false;
}

export interface HealthResult {
  ok: boolean;
  problems: string[];
  entryCount: number;
  /** 新しい記事がない原因が、対象日のブックマーク不足だと確認できた */
  sourceIdle?: boolean;
}

export async function checkSite(
  feedUrl: string,
  options: CheckOptions,
  fetchFeed: (url: string) => Promise<string> = (url) =>
    fetchText(url, { timeoutMs: FETCH_TIMEOUT_MS })
): Promise<HealthResult> {
  let xml: string;
  try {
    xml = await fetchFeed(feedUrl);
  } catch (error) {
    // 取得できない時点で以降の検査は無意味なので、ここで打ち切る
    return { ok: false, problems: [`フィードを取得できません: ${describeError(error)}`], entryCount: 0 };
  }

  let entries: FeedEntry[];
  try {
    entries = parseFeed(xml);
  } catch (error) {
    return { ok: false, problems: [`フィードが壊れています: ${describeError(error)}`], entryCount: 0 };
  }

  const now = options.now ?? new Date();
  const problems = structureProblems(entries, options.minEntries);

  // 最新記事が古くても、その後に記事にすべきブックマークが無いなら正常な停止。
  // 元RSSで確かめられたときだけ鮮度の警告を出さない
  const newest = newestTimestamp(entries);
  let sourceIdle = false;
  let sourceProblem: string | undefined;
  if (options.sourceFeed && newest && isBehind(newest, now, options.maxDelayHours)) {
    try {
      sourceIdle = !hasUnpublishedBookmarks(
        await fetchFeed(options.sourceFeed),
        newest,
        now,
        options.maxDelayHours
      );
    } catch (error) {
      sourceProblem = `ブックマーク元を確認できません: ${describeError(error)}`;
    }
  }

  if (!sourceIdle) problems.push(...freshnessProblems(entries, options.maxDelayHours, now));
  if (sourceProblem) problems.push(sourceProblem);

  return {
    ok: problems.length === 0,
    problems,
    entryCount: entries.length,
    ...(sourceIdle ? { sourceIdle: true } : {}),
  };
}

interface CliArgs extends CheckOptions {
  feed: string;
}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    feed: DEFAULT_FEED_URL,
    maxDelayHours: DEFAULT_MAX_DELAY_HOURS,
    minEntries: 1,
    sourceFeed: HATENA_RSS_URL,
  };

  parseFlags(argv, {
    '--feed': (value) => {
      args.feed = value();
    },
    '--max-delay-hours': (value) => {
      args.maxDelayHours = parseNumber('--max-delay-hours', value());
    },
    '--source-feed': (value) => {
      args.sourceFeed = value();
    },
    '--min-entries': (value) => {
      args.minEntries = parseNumber('--min-entries', value());
    },
  });

  return args;
}

export async function main(argv: string[] = process.argv.slice(2)): Promise<number> {
  let args: CliArgs;
  try {
    args = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`${describeError(error)}\n`);
    return 2;
  }

  const result = await checkSite(args.feed, args);
  if (!result.ok) {
    process.stderr.write(`❌ サイトに異常があります (${args.feed}):\n`);
    for (const problem of result.problems) process.stderr.write(`  - ${problem}\n`);
    return 1;
  }

  const sourceStatus = result.sourceIdle
    ? '; 前回公開以降に対象日のブックマークはありません'
    : '';
  process.stdout.write(
    `✅ サイトは正常です (${result.entryCount} 件の記事, ${args.feed}${sourceStatus})\n`
  );
  return 0;
}

runIfMain(import.meta.url, main);
