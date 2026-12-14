/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { ParticleCanvas, ParticleCanvasHandle, ParticleTheme } from './components/ParticleCanvas';
import {
  DEFAULT_PORTAL_CONFIG,
  MACHINE_LABELS,
  MachineConfigs,
  MachineId,
  PortalConfig,
} from './components/SettingsModal';

const STORAGE_KEY = 'packing_1kg_portal_config_v2';
const LEGACY_STORAGE_KEY = 'packing_1kg_portal_config_v1';

const PREVIOUS_DEFAULT_TITLE_1 = 'บันทึกตรวจเช็คเครื่องจักร (AM)';
const PREVIOUS_DEFAULT_TITLES_2 = [
  'บันทึกเหตุขัดข้อง (Downtime)',
  'ไลน์ 1 Kg (No.1-No.7)',
];

function normalizeLoadedMachine(raw?: Partial<PortalConfig>): PortalConfig {
  const merged = { ...DEFAULT_PORTAL_CONFIG, ...(raw || {}) };
  if (merged.FORM_1_TITLE === PREVIOUS_DEFAULT_TITLE_1) {
    merged.FORM_1_TITLE = DEFAULT_PORTAL_CONFIG.FORM_1_TITLE;
  }
  if (PREVIOUS_DEFAULT_TITLES_2.includes(merged.FORM_2_TITLE)) {
    merged.FORM_2_TITLE = DEFAULT_PORTAL_CONFIG.FORM_2_TITLE;
  }
  if (!merged.FORM_1_URL.trim()) {
    merged.FORM_1_URL = DEFAULT_PORTAL_CONFIG.FORM_1_URL;
  }
  if (!merged.FORM_2_URL.trim()) {
    merged.FORM_2_URL = DEFAULT_PORTAL_CONFIG.FORM_2_URL;
  }
  return merged;
}

function loadConfigs(): MachineConfigs {
  try {
    const savedV2 = window.localStorage.getItem(STORAGE_KEY);
    if (savedV2) {
      const parsed = JSON.parse(savedV2) as Partial<MachineConfigs>;
      return {
        rovema: normalizeLoadedMachine(parsed.rovema),
        hayssen: normalizeLoadedMachine(parsed.hayssen),
      };
    }
    const savedV1 = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (savedV1) {
      const parsedV1 = JSON.parse(savedV1) as Partial<PortalConfig>;
      return {
        rovema: normalizeLoadedMachine(parsedV1),
        hayssen: { ...DEFAULT_PORTAL_CONFIG },
      };
    }
  } catch {
    // Ignore storage read error
  }
  return {
    rovema: { ...DEFAULT_PORTAL_CONFIG },
    hayssen: { ...DEFAULT_PORTAL_CONFIG },
  };
}

function formatThaiClock(date: Date): string {
  const dateStr = date.toLocaleDateString('th-TH', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timeStr = date.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return `${dateStr} • ${timeStr} น.`;
}

function isValidExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function splitFormTitle(title: string): { main: string; sub: string | null } {
  const parenMatch = title.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (parenMatch && parenMatch[1].trim()) {
    return { main: parenMatch[1].trim(), sub: parenMatch[2].trim() };
  }
  const noMatch = title.match(/^(.*?)\s+(No\.\s*\d+\s*-\s*\d+)\s*$/i);
  if (noMatch && noMatch[1].trim()) {
    return { main: noMatch[1].trim(), sub: noMatch[2].trim() };
  }
  return { main: title, sub: null };
}

export default function App() {
  const [configs] = useState<MachineConfigs>(loadConfigs);
  const [activeMachine, setActiveMachine] = useState<MachineId>('rovema');
  const [isDark, setIsDark] = useState(false);
  const [liveClock, setLiveClock] = useState<string>(() => formatThaiClock(new Date()));
  const [toastState, setToastState] = useState<{
    visible: boolean;
    message: string;
    theme: ParticleTheme | 'neutral';
  }>({
    visible: false,
    message: '',
    theme: 'cyan',
  });

  const particleRef = useRef<ParticleCanvasHandle>(null);
  const tiltCardRef = useRef<HTMLElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Sync dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [isDark]);

  // Real-time Thai clock
  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setLiveClock(formatThaiClock(new Date()));
    }, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  // Cleanup toast timeout on unmount
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = (message: string, theme: ParticleTheme | 'neutral') => {
    setToastState({ visible: true, message, theme });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastState((prev) => ({ ...prev, visible: false }));
    }, 3200);
  };

  const createRipple = (el: HTMLElement, clientX: number, clientY: number) => {
    const rect = el.getBoundingClientRect();
    const diameter = Math.max(rect.width, rect.height);
    const radius = diameter / 2;

    const x = clientX || rect.left + rect.width / 2;
    const y = clientY || rect.top + rect.height / 2;

    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    ripple.style.width = `${diameter}px`;
    ripple.style.height = `${diameter}px`;
    ripple.style.left = `${x - rect.left - radius}px`;
    ripple.style.top = `${y - rect.top - radius}px`;

    el.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });

    return { x, y };
  };

  const handleHeroClick = (
    event: React.MouseEvent<HTMLElement>,
    title: string,
    url: string,
    theme: ParticleTheme
  ) => {
    const coords = createRipple(event.currentTarget, event.clientX, event.clientY);
    particleRef.current?.spawnParticles(coords.x, coords.y, theme);

    const cleanUrl = url.trim();
    if (isValidExternalUrl(cleanUrl)) {
      showToast(`กำลังเปิด "${title}" ในแท็บใหม่...`, theme);
    } else {
      showToast(`กำลังเปิด "${title}"`, theme);
    }
  };

  const handleCardMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (window.matchMedia('(pointer: coarse)').matches) return;
    const card = tiltCardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const rotateX = ((y - centerY) / centerY) * -5;
    const rotateY = ((x - centerX) / centerX) * 5;
    card.style.transform = `rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg)`;
  };

  const handleCardMouseLeave = () => {
    const card = tiltCardRef.current;
    if (!card) return;
    card.style.transform = 'rotateX(0deg) rotateY(0deg)';
  };


  const handleSelectMachine = (machine: MachineId) => {
    setActiveMachine(machine);
    showToast(`เลือกเครื่องจักร ${MACHINE_LABELS[machine]} (1 Kg)`, machine === 'rovema' ? 'cyan' : 'pink');
  };

  const config = configs[activeMachine];
  const url1Valid = isValidExternalUrl(config.FORM_1_URL);
  const url2Valid = isValidExternalUrl(config.FORM_2_URL);
  const form2Parts = splitFormTitle(config.FORM_2_TITLE);

  const toastDotClass =
    toastState.theme === 'cyan'
      ? 'w-3 h-3 rounded-full shrink-0 bg-gradient-to-r from-cyan-400 to-indigo-500 shadow-sm'
      : toastState.theme === 'pink'
        ? 'w-3 h-3 rounded-full shrink-0 bg-gradient-to-r from-pink-400 to-purple-500 shadow-sm'
        : 'w-3 h-3 rounded-full shrink-0 bg-slate-400 shadow-sm';

  return (
    <div
      className={`relative flex min-h-screen flex-col items-center justify-center p-4 sm:p-6 ${
        isDark ? 'portal-bg-dark' : 'portal-bg-light'
      }`}
    >
      {/* พื้นหลังลูกบอลแสงเรืองรอง (Floating Glowing Orbs) */}
      <div className="orb orb-1" aria-hidden="true" />
      <div className="orb orb-2" aria-hidden="true" />
      <div className="orb orb-3" aria-hidden="true" />

      {/* Canvas แสดงอนุภาคประกายดาว/คอนเฟตติ 60fps */}
      <ParticleCanvas ref={particleRef} />

      {/* แถบควบคุมมุมขวาบน: ปุ่มสลับโหมด สว่าง / มืด */}
      <header className="fixed top-4 right-4 z-40 flex items-center gap-2.5 sm:top-6 sm:right-6">

        <button
          type="button"
          onClick={() => setIsDark((prev) => !prev)}
          aria-label="สลับโหมดสีสว่างและสีมืด"
          className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-2.5 text-sm font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-400/60 dark:text-slate-100"
        >
          {!isDark ? (
            <span className="flex items-center justify-center text-amber-500">
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                <circle cx="12" cy="12" r="4" />
                <path
                  strokeLinecap="round"
                  d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32l1.41 1.41M2 12h2m16 0h2M4.93 19.07l1.41-1.41m11.32-11.32l1.41-1.41"
                />
              </svg>
            </span>
          ) : (
            <span className="flex items-center justify-center text-indigo-300">
              <svg className="h-4 w-4 sm:h-5 sm:w-5" fill="none" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z" />
              </svg>
            </span>
          )}
          <span className="hidden tracking-wide sm:inline">
            {isDark ? 'โหมดมืด' : 'โหมดสว่าง'}
          </span>
        </button>
      </header>

      {/* การ์ดหลักสไตล์ Glassmorphism พร้อมเอฟเฟกต์ 3D Tilt */}
      <main className="glass-card-wrapper z-20 my-auto w-full max-w-2xl pt-14 pb-6 sm:pt-8">
        <section
          ref={tiltCardRef}
          onMouseMove={handleCardMouseMove}
          onMouseLeave={handleCardMouseLeave}
          className="glass-card relative rounded-[2rem] p-6 text-center sm:p-10"
        >
          {/* แถบสถานะระบบแบบสด + นาฬิกา/วันที่ภาษาไทย Real-time */}
          <div className="mb-7 flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/20 pb-4 dark:border-white/10">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-1.5 dark:bg-emerald-400/15">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-emerald-500" />
              </span>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                ระบบพร้อมใช้งาน
              </span>
            </div>
            <div className="rounded-full border border-white/60 bg-white/45 px-3.5 py-1.5 text-xs font-medium text-slate-600 tabular-nums sm:text-sm dark:border-white/15 dark:bg-white/10 dark:text-slate-300">
              {liveClock}
            </div>
          </div>

          {/* โลโก้เครื่องบรรจุ 1 Kg ในกรอบกระจกเรืองแสง */}
          <div className="mx-auto mb-5 flex h-18 w-18 items-center justify-center rounded-3xl border border-white/70 bg-gradient-to-br from-sky-400/30 via-indigo-400/25 to-pink-400/30 shadow-lg backdrop-blur-md sm:h-22 sm:w-22 dark:border-white/25">
            <svg
              className="h-12 w-12 text-indigo-700 sm:h-14 sm:w-14 dark:text-cyan-300"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="โลโก้เครื่องบรรจุ 1 Kg"
            >
              <defs>
                <linearGradient id="packHopperGrad" x1="18" y1="8" x2="46" y2="26" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
                  <stop offset="100%" stopColor="#818cf8" stopOpacity="0.35" />
                </linearGradient>
                <linearGradient id="packPouchGrad" x1="20" y1="30" x2="44" y2="56" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#ec4899" stopOpacity="0.32" />
                  <stop offset="100%" stopColor="#6366f1" stopOpacity="0.42" />
                </linearGradient>
              </defs>

              {/* กรวยป้อนวัตถุดิบ (Hopper) */}
              <path
                d="M17 8H47L39.5 19H24.5L17 8Z"
                fill="url(#packHopperGrad)"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* ฝา/ขอบบนกรวย */}
              <path
                d="M14 8H50"
                stroke="currentColor"
                strokeWidth="2.6"
                strokeLinecap="round"
              />

              {/* ท่อบรรจุ (Filling Chute) */}
              <rect
                x="27"
                y="19"
                width="10"
                height="7"
                stroke="currentColor"
                strokeWidth="2.2"
                fill="currentColor"
                fillOpacity="0.1"
              />

              {/* หัวซีลปากถุงซ้าย-ขวา (Sealing Jaws) */}
              <rect
                x="14"
                y="26"
                width="9"
                height="5"
                rx="1.5"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="2.2"
              />
              <rect
                x="41"
                y="26"
                width="9"
                height="5"
                rx="1.5"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="2.2"
              />

              {/* ถุงบรรจุ 1 Kg (1 Kg Pouch) */}
              <rect
                x="20"
                y="31"
                width="24"
                height="24"
                rx="4"
                fill="url(#packPouchGrad)"
                stroke="currentColor"
                strokeWidth="2.4"
              />
              {/* รอยซีลด้านบนถุง */}
              <path
                d="M20.5 35.5H43.5"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeDasharray="2 2"
              />
              {/* ข้อความ 1Kg บนถุง */}
              <text
                x="32"
                y="49"
                textAnchor="middle"
                fill="currentColor"
                fontSize="10"
                fontWeight="700"
                fontFamily="Prompt, sans-serif"
              >
                1Kg
              </text>

              {/* สายพานรองรับด้านล่าง */}
              <path
                d="M12 58H52"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeOpacity="0.65"
              />
            </svg>
          </div>

          {/* หัวข้อหลัก และหัวข้อย่อย */}
          <h1 className="mb-2 bg-gradient-to-r from-sky-600 via-indigo-600 to-pink-500 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-4xl dark:from-cyan-300 dark:via-indigo-300 dark:to-pink-400">
            ระบบบันทึกแบบฟอร์ม
          </h1>
          <div className="mb-3.5 inline-flex items-center rounded-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-pink-400 p-[1.5px] shadow-[0_8px_24px_-4px_rgba(99,102,241,0.28)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-4px_rgba(236,72,153,0.34)]">
            <div className="inline-flex items-center gap-2.5 rounded-full bg-white/85 px-4 py-1.5 backdrop-blur-xl dark:bg-slate-900/80">
              <span className="bg-gradient-to-r from-sky-600 via-indigo-600 to-pink-600 bg-clip-text text-sm font-bold tracking-wide text-transparent sm:text-base dark:from-cyan-300 dark:via-indigo-200 dark:to-pink-300">
                เครื่องบรรจุ
              </span>
              <span className="rounded-full bg-gradient-to-r from-sky-500 via-indigo-500 to-pink-500 px-2.5 py-0.5 text-xs font-bold tracking-wide text-white shadow-sm">
                1 Kg
              </span>
            </div>
          </div>

          {/* แถวปุ่มเลือกเครื่องจักร: Rovema และ Hayssen */}
          <div className="mb-7 flex flex-wrap items-center justify-center gap-3 sm:mb-9">
            {(['rovema', 'hayssen'] as MachineId[]).map((machine) => {
              const isSelected = activeMachine === machine;
              const isRovema = machine === 'rovema';
              const borderGrad = isRovema
                ? 'from-cyan-400 via-sky-500 to-indigo-500'
                : 'from-pink-400 via-fuchsia-500 to-violet-500';
              const activeFillGrad = isRovema
                ? 'bg-gradient-to-r from-sky-500 via-blue-600 to-indigo-600'
                : 'bg-gradient-to-r from-pink-500 via-fuchsia-500 to-violet-600';
              const activeGlow = isRovema
                ? 'shadow-[0_10px_26px_-4px_rgba(14,165,233,0.48)]'
                : 'shadow-[0_10px_26px_-4px_rgba(236,72,153,0.48)]';

              return (
                <button
                  key={machine}
                  type="button"
                  onClick={() => handleSelectMachine(machine)}
                  aria-pressed={isSelected}
                  className={`inline-flex cursor-pointer items-center rounded-full bg-gradient-to-r ${borderGrad} p-[1.5px] transition-all duration-300 hover:-translate-y-0.5 active:scale-95 ${
                    isSelected
                      ? activeGlow
                      : 'opacity-85 shadow-[0_6px_18px_-4px_rgba(99,102,241,0.18)] hover:opacity-100'
                  }`}
                >
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-5 py-1.5 text-sm font-bold tracking-wide transition-all duration-300 sm:text-base ${
                      isSelected
                        ? `${activeFillGrad} text-white`
                        : 'bg-white/85 text-slate-700 backdrop-blur-xl dark:bg-slate-900/80 dark:text-slate-100'
                    }`}
                  >
                    <span
                      className={
                        isSelected
                          ? 'text-white'
                          : `bg-gradient-to-r ${borderGrad} bg-clip-text text-transparent dark:brightness-125`
                      }
                    >
                      {MACHINE_LABELS[machine]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* พื้นที่จัดวางปุ่ม 2 ปุ่มขนาดใหญ่ (Responsive) */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
            {/* ปุ่มที่ 1: บันทึกตรวจเช็คเครื่องจักร (AM) */}
            {url1Valid ? (
              <a
                href={config.FORM_1_URL.trim()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => handleHeroClick(e, config.FORM_1_TITLE, config.FORM_1_URL, 'cyan')}
                className="hero-btn btn-theme-1 group flex min-h-[175px] flex-col justify-between rounded-3xl p-6 text-left text-white focus:outline-none focus:ring-4 focus:ring-sky-300/60"
              >
                <div className="mb-5 flex w-full items-start justify-between">
                  <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/40 bg-white/25 p-3 shadow-inner transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                    <svg className="h-7 w-7 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0118 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3l1.5 1.5 3-3.75"
                      />
                    </svg>
                  </div>
                  <span className="rounded-full border border-white/40 bg-white/25 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
                    Hayssen
                  </span>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="bg-gradient-to-r from-white via-cyan-100 to-amber-100 bg-clip-text text-2xl leading-tight font-extrabold tracking-wide text-transparent drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)] sm:text-3xl">
                      {config.FORM_1_TITLE}
                    </span>
                    <svg
                      className="h-6 w-6 shrink-0 text-cyan-100 opacity-95 transition-transform duration-300 group-hover:translate-x-1.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </div>
                </div>
              </a>
            ) : (
              <button
                type="button"
                onClick={(e) => handleHeroClick(e, config.FORM_1_TITLE, config.FORM_1_URL, 'cyan')}
                className="hero-btn btn-theme-1 group flex min-h-[175px] flex-col justify-between rounded-3xl p-6 text-left text-white focus:outline-none focus:ring-4 focus:ring-sky-300/60"
              >
                <div className="mb-5 flex w-full items-start justify-between">
                  <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/40 bg-white/25 p-3 shadow-inner transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                    <svg className="h-7 w-7 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M11.35 3.836c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m8.9-4.414c.376.023.75.05 1.124.08 1.131.094 1.976 1.057 1.976 2.192V16.5A2.25 2.25 0 0118 18.75h-2.25m-7.5-10.5H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V18.75m-7.5-10.5h6.375c.621 0 1.125.504 1.125 1.125v9.375m-8.25-3l1.5 1.5 3-3.75"
                      />
                    </svg>
                  </div>
                  <span className="rounded-full border border-white/40 bg-white/25 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
                    Hayssen
                  </span>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="bg-gradient-to-r from-white via-cyan-100 to-amber-100 bg-clip-text text-2xl leading-tight font-extrabold tracking-wide text-transparent drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)] sm:text-3xl">
                      {config.FORM_1_TITLE}
                    </span>
                    <svg
                      className="h-6 w-6 shrink-0 text-cyan-100 opacity-95 transition-transform duration-300 group-hover:translate-x-1.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </div>
                </div>
              </button>
            )}

            {/* ปุ่มที่ 2: บันทึกเหตุขัดข้อง (Downtime) */}
            {url2Valid ? (
              <a
                href={config.FORM_2_URL.trim()}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => handleHeroClick(e, config.FORM_2_TITLE, config.FORM_2_URL, 'pink')}
                className="hero-btn btn-theme-2 group flex min-h-[175px] flex-col justify-between rounded-3xl p-6 text-left text-white focus:outline-none focus:ring-4 focus:ring-pink-300/60"
              >
                <div className="mb-5 flex w-full items-start justify-between">
                  <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/40 bg-white/25 p-3 shadow-inner transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12">
                    <svg className="h-7 w-7 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 004.486-6.336l-3.276 3.277a3.004 3.004 0 01-2.25-2.25l3.276-3.276a4.5 4.5 0 00-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437l1.745-1.437m6.615 8.206L15.75 15.75M4.867 19.125h.008v.008h-.008v-.008z"
                      />
                    </svg>
                  </div>
                  <span className="rounded-full border border-white/40 bg-white/25 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
                    Rovema &amp; Hayssen
                  </span>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="leading-tight">
                      <span className="block bg-gradient-to-r from-white via-pink-100 to-amber-100 bg-clip-text text-2xl font-extrabold tracking-wide text-transparent drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)] sm:text-3xl">
                        {form2Parts.main}
                      </span>
                      {form2Parts.sub && (
                        <span className="mt-0.5 block text-sm font-semibold tracking-wide text-pink-50/90 sm:text-base">
                          {form2Parts.sub}
                        </span>
                      )}
                    </span>
                    <svg
                      className="h-6 w-6 shrink-0 text-pink-100 opacity-95 transition-transform duration-300 group-hover:translate-x-1.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </div>
                </div>
              </a>
            ) : (
              <button
                type="button"
                onClick={(e) => handleHeroClick(e, config.FORM_2_TITLE, config.FORM_2_URL, 'pink')}
                className="hero-btn btn-theme-2 group flex min-h-[175px] flex-col justify-between rounded-3xl p-6 text-left text-white focus:outline-none focus:ring-4 focus:ring-pink-300/60"
              >
                <div className="mb-5 flex w-full items-start justify-between">
                  <div className="flex h-13 w-13 items-center justify-center rounded-2xl border border-white/40 bg-white/25 p-3 shadow-inner transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12">
                    <svg className="h-7 w-7 text-white" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M11.42 15.17L17.25 21A2.652 2.652 0 0021 17.25l-5.877-5.877M11.42 15.17l2.496-3.03c.317-.384.74-.626 1.208-.766M11.42 15.17l-4.655 5.653a2.548 2.548 0 11-3.586-3.586l6.837-5.63m5.108-.233c.55-.164 1.163-.188 1.743-.14a4.5 4.5 0 004.486-6.336l-3.276 3.277a3.004 3.004 0 01-2.25-2.25l3.276-3.276a4.5 4.5 0 00-6.336 4.486c.091 1.076-.071 2.264-.904 2.95l-.102.085m-1.745 1.437L5.909 7.5H4.5L2.25 3.75l1.5-1.5L7.5 4.5v1.409l4.26 4.26m-1.745 1.437l1.745-1.437m6.615 8.206L15.75 15.75M4.867 19.125h.008v.008h-.008v-.008z"
                      />
                    </svg>
                  </div>
                  <span className="rounded-full border border-white/40 bg-white/25 px-3 py-1 text-[11px] font-medium backdrop-blur-md">
                    Rovema &amp; Hayssen
                  </span>
                </div>
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span className="leading-tight">
                      <span className="block bg-gradient-to-r from-white via-pink-100 to-amber-100 bg-clip-text text-2xl font-extrabold tracking-wide text-transparent drop-shadow-[0_2px_10px_rgba(255,255,255,0.35)] sm:text-3xl">
                        {form2Parts.main}
                      </span>
                      {form2Parts.sub && (
                        <span className="mt-0.5 block text-sm font-semibold tracking-wide text-pink-50/90 sm:text-base">
                          {form2Parts.sub}
                        </span>
                      )}
                    </span>
                    <svg
                      className="h-6 w-6 shrink-0 text-pink-100 opacity-95 transition-transform duration-300 group-hover:translate-x-1.5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      viewBox="0 0 24 24"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" />
                    </svg>
                  </div>
                </div>
              </button>
            )}
          </div>

          {/* ส่วนท้ายของการ์ด */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 border-t border-slate-400/20 pt-5 text-xs text-slate-600 dark:border-white/10 dark:text-slate-300">
            <span className="text-center leading-relaxed opacity-90">
              แบบฟอร์มตรวจเช็คเครื่องบรรจุ 1 Kg ประจำวัน • บันทึก OEE • แจ้งเครื่องจักรหยุดทำงาน / บันทึกอาการเสีย
            </span>
          </div>
        </section>
      </main>

      {/* แถบแจ้งเตือน Toast แบบกระจกใส (Interactive Feedback) */}
      <div
        role="status"
        aria-live="polite"
        className={`glass-toast fixed bottom-6 left-1/2 z-50 flex min-w-[260px] max-w-[92vw] items-center gap-3 rounded-2xl px-5 py-3 ${
          toastState.visible ? 'toast-visible' : 'toast-hidden'
        }`}
      >
        <span className={toastDotClass} />
        <p className="text-xs font-medium text-slate-800 sm:text-sm dark:text-slate-100">
          {toastState.message}
        </p>
      </div>
    </div>
  );
}
