"use client";

import { useMemo, useState } from "react";
import {
  startOfMonth,
  endOfMonth,
  startOfWeek,
  endOfWeek,
  eachDayOfInterval,
  addMonths,
  isSameMonth,
  differenceInCalendarMonths,
} from "date-fns";
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Flame } from "lucide-react";
import { useSessions, useBodyMetrics, useProfile } from "@/lib/hooks";
import { toDateKey, todayKey, fmtNum, computeStreak, dateKeyToDate, isSessionDone, dayGrassLevel } from "@/lib/utils";
import { BODY_PART_META, DEFAULT_LABEL_COLOR } from "@/lib/constants";
import { MonthHeatmap, HeatmapLegend } from "@/components/heatmap";
import { DayDetailSheet } from "@/components/day-detail";
import { SyncPill } from "@/components/sync-pill";
import type { WorkoutSession, BodyPart } from "@/lib/types";

// 월별 잔디: 처음 보여줄 달 수, '더 보기' 한 번에 늘어나는 달 수
const GRASS_STEP = 4;

export default function HomePage() {
  const { data: sessions } = useSessions();
  const { data: metrics } = useBodyMetrics();
  const { data: profile } = useProfile();
  const [monthCursor, setMonthCursor] = useState(() => startOfMonth(new Date()));
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [grassShown, setGrassShown] = useState(GRASS_STEP);

  const weekStartsOn: 0 | 1 = profile?.weekStartsMonday === false ? 0 : 1;

  const byDate = useMemo(() => {
    const m = new Map<string, WorkoutSession[]>();
    for (const s of sessions ?? []) {
      const arr = m.get(s.date) ?? [];
      arr.push(s);
      m.set(s.date, arr);
    }
    return m;
  }, [sessions]);

  const bwByDate = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of metrics ?? []) if (b.weight != null) m.set(b.date, b.weight);
    return m;
  }, [metrics]);

  // 잔디: '운동을 완료(종료)한 날'만 초록. 계획만 저장한 미래 날짜/진행 중 세션은 제외.
  // 레벨은 dayGrassLevel(완료 세트수·러닝 거리 기준, 위젯과 동일).
  const heatData = useMemo(() => {
    const m = new Map<string, number>();
    for (const [date, arr] of byDate) {
      const done = arr.filter(isSessionDone);
      if (done.length === 0) continue;
      m.set(date, dayGrassLevel(done));
    }
    return m;
  }, [byDate]);

  // 월별 잔디에 보여줄 달(이번 달부터 최근 순). 첫 완료 기록이 있는 달까지만 — 빈 달이 늘어서지 않게(최소 2달).
  // todayKey()를 deps에 둬 날짜가 바뀌면 다시 계산.
  const today = todayKey();
  const grassMonths = useMemo(() => {
    let min = today;
    for (const k of heatData.keys()) if (k < min) min = k;
    const now = startOfMonth(dateKeyToDate(today));
    const total = Math.max(2, differenceInCalendarMonths(now, dateKeyToDate(min)) + 1);
    return Array.from({ length: total }, (_, i) => addMonths(now, -i));
  }, [heatData, today]);

  // 연속기록: '완료한 날'만 대상(잔디와 동일 기준)
  const streak = useMemo(
    () => computeStreak(new Set(heatData.keys()), weekStartsOn),
    [heatData, weekStartsOn]
  );

  // 이번 달 통계 (운동 일수는 '완료한 날'만, 볼륨/세트는 완료 세트 합계)
  const monthStats = useMemo(() => {
    let days = 0;
    let volume = 0;
    let sets = 0;
    for (const [date, arr] of byDate) {
      const d = new Date(date);
      if (isSameMonth(d, monthCursor)) {
        const done = arr.filter(isSessionDone);
        if (done.length) days++;
        volume += done.reduce((n, s) => n + s.totalVolume, 0);
        sets += done.reduce((n, s) => n + s.totalSets, 0);
      }
    }
    return { days, volume, sets };
  }, [byDate, monthCursor]);

  const grid = useMemo(() => {
    const start = startOfWeek(startOfMonth(monthCursor), { weekStartsOn });
    const end = endOfWeek(endOfMonth(monthCursor), { weekStartsOn });
    return eachDayOfInterval({ start, end });
  }, [monthCursor, weekStartsOn]);

  const weekdayLabels =
    weekStartsOn === 1
      ? ["월", "화", "수", "목", "금", "토", "일"]
      : ["일", "월", "화", "수", "목", "금", "토"];

  const monthLabel = `${monthCursor.getFullYear()}년 ${monthCursor.getMonth() + 1}월`;
  // 위 통계 칸은 달력에 보이는 달 기준 → 다른 달을 볼 땐 '이번 달' 대신 그 달 이름
  const statMonth = isSameMonth(monthCursor, dateKeyToDate(today))
    ? "이번 달"
    : `${monthCursor.getMonth() + 1}월`;

  // 월별 잔디의 달 이름을 누르면: 위 달력·통계를 그 달로 바꾸고 맨 위로
  const openMonth = (m: Date) => {
    setMonthCursor(m);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="px-4 pt-4">
      {/* 헤더 */}
      <header className="flex items-center justify-between mb-4">
        <div className="text-2xl font-black tracking-tight text-brand">오운완</div>
        <SyncPill />
      </header>

      {/* 스트릭 + 월 통계 */}
      <div className="grid grid-cols-3 gap-2 mb-5">
        <StatBox
          highlight
          label="연속기록"
          value={
            <span className="flex items-center gap-1">
              <Flame size={18} className="text-brand" />
              {streak.current}
            </span>
          }
          sub={streak.current > 0 ? "일째" : "오늘 시작!"}
        />
        <StatBox label={`${statMonth} 운동`} value={monthStats.days} sub="일" />
        <StatBox
          label={`${statMonth} 볼륨`}
          value={fmtNum(monthStats.volume)}
          sub={profile?.unit === "lb" ? "lb·회" : "kg·회"}
        />
      </div>

      {/* 월 캘린더 */}
      <section className="rounded-app bg-surface border border-border shadow-[var(--shadow-card)] p-3 mb-5">
        <div className="flex items-center justify-between px-1 mb-2">
          <div className="font-bold">{monthLabel}</div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setMonthCursor((m) => addMonths(m, -1))}
              className="h-8 w-8 grid place-items-center rounded-full hover:bg-surface-2 text-text-2"
              aria-label="이전 달"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={() => setMonthCursor(startOfMonth(new Date()))}
              className="h-8 px-3 rounded-full text-sm font-semibold hover:bg-surface-2 text-brand"
            >
              오늘
            </button>
            <button
              onClick={() => setMonthCursor((m) => addMonths(m, 1))}
              className="h-8 w-8 grid place-items-center rounded-full hover:bg-surface-2 text-text-2"
              aria-label="다음 달"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 text-center text-[11px] font-semibold text-text-3 mb-1">
          {weekdayLabels.map((w) => (
            <div key={w}>{w}</div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-y-1">
          {grid.map((day) => {
            const key = toDateKey(day);
            const inMonth = isSameMonth(day, monthCursor);
            const isToday = key === todayKey();
            const daySessions = byDate.get(key);
            const parts: BodyPart[] = daySessions
              ? [...new Set(daySessions.flatMap((s) => s.bodyParts))]
              : [];
            const hasBw = bwByDate.has(key);
            // 하루 대표 라벨이 있으면 우선, 없으면 라벨 붙은 첫 운동의 라벨
            const dayLbl = profile?.dayLabels?.[key];
            const labeledSession = daySessions?.find((s) => s.label);
            const dayLabel = dayLbl?.label || labeledSession?.label || null;
            const dayLabelColor =
              (dayLbl?.label ? dayLbl.color : labeledSession?.labelColor) || DEFAULT_LABEL_COLOR;
            // 운동 완료(운동 종료까지 누른 날) = 도장. 시작만 하고 안 끝낸 날은 점선.
            const doneDay = heatData.has(key);
            const inProgress =
              !doneDay && !!daySessions?.some((s) => s.startedAt && !s.endedAt);
            return (
              <button
                key={key}
                onClick={() => setSelectedDay(key)}
                // 앞뒤 달 날짜는 흐리게 — 그 도장까지 이번 달 운동으로 세지 않게
                className={`flex flex-col items-center gap-1 py-1 rounded-xl active:bg-surface-2 transition ${
                  inMonth ? "" : "opacity-40"
                }`}
                aria-label={`${day.getMonth() + 1}월 ${day.getDate()}일${
                  doneDay ? " 운동 완료" : inProgress ? " 운동 진행 중" : ""
                }`}
              >
                <span
                  className={`grid h-8 w-8 place-items-center rounded-full text-[13px] transition ${
                    doneDay
                      ? "bg-brand text-white font-black shadow-[0_2px_6px_rgba(22,196,127,0.45)]"
                      : inProgress
                      ? "border-2 border-dashed border-brand/60 font-bold text-brand-strong"
                      : inMonth
                      ? "font-semibold text-text"
                      : "font-semibold text-text-3"
                  } ${
                    isToday
                      ? "ring-2 ring-brand ring-offset-2 ring-offset-surface"
                      : ""
                  }`}
                >
                  {day.getDate()}
                </span>
                {dayLabel ? (
                  <span
                    className="block w-full truncate px-0.5 text-center text-[9px] font-bold leading-none"
                    style={{ color: dayLabelColor }}
                  >
                    {dayLabel}
                  </span>
                ) : (
                  <span
                    className={`flex h-1.5 items-center gap-0.5 ${
                      doneDay ? "" : "opacity-45"
                    }`}
                  >
                    {parts.slice(0, 3).map((bp) => (
                      <span
                        key={bp}
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: BODY_PART_META[bp].color }}
                      />
                    ))}
                    {parts.length === 0 && hasBw && (
                      <span className="h-1.5 w-1.5 rounded-full bg-text-3/40" />
                    )}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 범례 — 도장(완료)과 오늘 표시의 의미 */}
        <div className="mt-2 flex items-center justify-center gap-3 text-[10px] text-text-3">
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full bg-brand" /> 운동 완료
          </span>
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full border-2 border-dashed border-brand/60" />{" "}
            진행 중
          </span>
          <span className="flex items-center gap-1">
            <span className="h-3 w-3 rounded-full ring-2 ring-brand ring-inset" /> 오늘
          </span>
        </div>
      </section>

      {/* 월별 잔디 */}
      <section className="rounded-app bg-surface border border-border shadow-[var(--shadow-card)] p-4 mb-4">
        <div className="flex items-center justify-between mb-3">
          <div className="font-bold">월별 운동 기록</div>
          <span className="text-xs text-text-3">
            최장 연속 {streak.longest}일
          </span>
        </div>
        {heatData.size === 0 ? (
          <div className="rounded-xl border border-dashed border-border px-4 py-7 text-center">
            <div className="text-sm font-semibold text-text-2">
              첫 운동을 기록하면 여기 잔디가 자라기 시작해요 🌱
            </div>
            <div className="mt-1 text-xs text-text-3">
              한 주에 한 번만 운동해도 연속기록은 이어져요
            </div>
          </div>
        ) : (
          <>
            <div className="mb-3 flex items-center justify-between rounded-lg bg-surface-2/60 px-2.5 py-1.5">
              <span className="text-[11px] font-semibold text-text-2">칸 숫자 = 운동 강도</span>
              <HeatmapLegend />
            </div>
            <MonthHeatmap
              data={heatData}
              months={grassMonths.slice(0, grassShown)}
              weekStartsOn={weekStartsOn}
              onSelect={setSelectedDay}
              onOpenMonth={openMonth}
            />
            {grassMonths.length > GRASS_STEP && (
              <button
                onClick={() =>
                  setGrassShown((n) => (n < grassMonths.length ? n + GRASS_STEP : GRASS_STEP))
                }
                className="mt-4 flex h-9 w-full items-center justify-center gap-1 rounded-full bg-surface-2 text-xs font-bold text-text-2 active:scale-[0.99]"
              >
                {grassShown < grassMonths.length ? (
                  <>
                    이전 달 더 보기 <ChevronDown size={14} />
                  </>
                ) : (
                  <>
                    접기 <ChevronUp size={14} />
                  </>
                )}
              </button>
            )}
            <p className="mt-3 text-[11px] leading-snug text-text-3">
              💡 달 이름을 누르면 위 달력이 그 달로 바뀌어요.
              <br />한 주에 한 번만 운동해도 연속기록은 이어져요.
            </p>
          </>
        )}
      </section>

      <DayDetailSheet dateKey={selectedDay} onClose={() => setSelectedDay(null)} />
    </div>
  );
}

function StatBox({
  label,
  value,
  sub,
  highlight,
}: {
  label: string;
  value: React.ReactNode;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-app border p-3 ${
        highlight
          ? "border-brand/30 bg-brand-soft/50"
          : "border-border bg-surface"
      }`}
    >
      <div className="text-[11px] font-semibold text-text-3">{label}</div>
      <div className="mt-0.5 flex items-baseline gap-0.5">
        <span className="text-xl font-black">{value}</span>
        {sub && <span className="text-[11px] text-text-3">{sub}</span>}
      </div>
    </div>
  );
}
