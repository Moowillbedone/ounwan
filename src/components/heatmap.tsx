"use client";

import { ChevronRight } from "lucide-react";
import { toDateKey, todayKey } from "@/lib/utils";

const WEEKDAY = ["일", "월", "화", "수", "목", "금", "토"];

function ariaFor(key: string, tKey: string, lvl: number): string {
  const when = key === tKey ? "오늘" : key;
  if (lvl < 0) return `${when} · 예정`;
  return lvl > 0 ? `${when} · 운동 ${lvl}단계` : `${when} · 미기록`;
}

/**
 * 월별 잔디. 달마다 미니 달력 한 칸씩(최근 달부터 2열) — 그 달 날짜만 요일 자리에 놓아 달끼리 섞이지 않는다.
 * (예전 깃허브식 격자는 한 세로줄에 두 달이 섞여 월 구분이 어려웠다)
 * data: dateKey → level(1~4, 없으면 미기록). 주 시작 요일은 위 월 캘린더와 같은 프로필 설정.
 */
export function MonthHeatmap({
  data,
  months,
  weekStartsOn = 1,
  onSelect,
  onOpenMonth,
}: {
  data: Map<string, number>;
  months: Date[]; // 각 달의 1일
  weekStartsOn?: 0 | 1;
  onSelect?: (dateKey: string) => void;
  onOpenMonth?: (month: Date) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-5">
      {months.map((m) => (
        <MonthBlock
          key={toDateKey(m)}
          month={m}
          data={data}
          weekStartsOn={weekStartsOn}
          onSelect={onSelect}
          onOpenMonth={onOpenMonth}
        />
      ))}
    </div>
  );
}

function MonthBlock({
  month,
  data,
  weekStartsOn,
  onSelect,
  onOpenMonth,
}: {
  month: Date;
  data: Map<string, number>;
  weekStartsOn: 0 | 1;
  onSelect?: (dateKey: string) => void;
  onOpenMonth?: (month: Date) => void;
}) {
  const tKey = todayKey();
  const y = month.getFullYear();
  const m = month.getMonth();
  const isThisMonth = tKey.startsWith(toDateKey(month).slice(0, 7));
  const lastDay = new Date(y, m + 1, 0).getDate();
  const lead = (month.getDay() - weekStartsOn + 7) % 7; // 1일이 놓일 요일 자리
  const keys = Array.from({ length: lastDay }, (_, i) => toDateKey(new Date(y, m, i + 1)));
  const doneDays = keys.filter((k) => (data.get(k) ?? 0) > 0).length;
  const otherYear = y !== Number(tKey.slice(0, 4)); // 1월에 보는 작년 12월 등 → 연도도 표시

  return (
    <section aria-label={`${y}년 ${m + 1}월 ${doneDays}일 운동`}>
      <button
        onClick={() => onOpenMonth?.(month)}
        className="mb-1.5 flex w-full items-center justify-between rounded-md active:opacity-60"
        aria-label={`${y}년 ${m + 1}월 달력으로 보기`}
      >
        <span
          className={`flex items-center text-sm font-black ${isThisMonth ? "text-brand-strong" : "text-text"}`}
        >
          {otherYear && (
            <span className="mr-1 text-[10px] font-bold text-text-3">{String(y).slice(2)}년</span>
          )}
          {m + 1}월
          <ChevronRight size={14} className="text-text-3" />
        </span>
        {/* '12월 … 18일'만 쓰면 날짜(12월 18일)로 읽혀서 '운동'까지 쓴다 */}
        <span className="text-[11px] font-semibold tabular-nums text-text-2">
          <b className="text-[13px] font-black text-text">{doneDays}</b>일 운동
        </span>
      </button>

      <div className="grid grid-cols-7 gap-[3px]">
        {Array.from({ length: 7 }, (_, i) => (
          <span key={i} className="pb-0.5 text-center text-[9px] font-semibold leading-none text-text-3">
            {WEEKDAY[(weekStartsOn + i) % 7]}
          </span>
        ))}
        {keys.map((key, i) => {
          // 아직 안 온 날이라도 완료 기록이 있으면(계획한 운동을 미리 한 경우) 기록으로 표시
          const lvl = data.get(key) ?? (key > tKey ? -1 : 0);
          const future = lvl < 0;
          const isToday = key === tKey;
          return (
            <button
              key={key}
              onClick={() => onSelect?.(key)}
              disabled={future}
              aria-label={ariaFor(key, tKey, lvl)}
              className="grid aspect-square place-items-center rounded-[5px] text-[10px] font-black leading-none tabular-nums transition active:scale-90"
              style={{
                gridColumnStart: i === 0 ? lead + 1 : undefined,
                color: lvl > 0 ? `var(--grass-ink-${lvl})` : undefined,
                background:
                  lvl > 0 ? `var(--grass-${lvl})` : isToday ? "var(--brand-soft)" : "var(--grass-0)",
                opacity: future ? 0.4 : undefined,
                // 운동한 날은 아래 두께를 줘 살짝 볼록하게('이번 달' 위젯 타일과 같은 느낌)
                boxShadow:
                  lvl > 0 ? `inset 0 -2px 0 color-mix(in srgb, var(--grass-${lvl}) 72%, #000)` : undefined,
                outline: isToday ? "1.5px solid var(--brand)" : undefined,
                outlineOffset: "1px",
              }}
            >
              {/* 강도 숫자(1 가벼움 ~ 4 빡셈) — 색만으로는 단계 구분이 어려워서 */}
              {lvl > 0 ? lvl : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function HeatmapLegend() {
  return (
    <div className="flex items-center gap-1.5 text-[11px] text-text-3">
      <span>가벼움</span>
      {[1, 2, 3, 4].map((n) => (
        <span
          key={n}
          className="grid h-[14px] w-[14px] place-items-center rounded-[3px] text-[8.5px] font-black leading-none"
          style={{ background: `var(--grass-${n})`, color: `var(--grass-ink-${n})` }}
        >
          {n}
        </span>
      ))}
      <span>빡셈</span>
    </div>
  );
}
