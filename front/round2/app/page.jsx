'use client';

import { useState } from 'react';
import { Gamepad2, Home, Menu, Trophy, X } from 'lucide-react';
import App from '../src/App';
import { Button } from '../components/ui/button';

/* 메뉴마다 실제로 이동할 게임 화면을 붙여 둔다. */
const navigation = [
  { label: '게임 홈', icon: Home, screen: 'intro', section: 'home' },
  { label: '야구 미션', icon: Gamepad2, screen: 'game', section: 'mission' },
  { label: '명예의 전당', icon: Trophy, screen: 'ranking', section: 'ranking' },
];

/* 게임 화면이 사이드바의 어느 메뉴에 속하는지. */
const sections = { intro: 'home', lesson: 'home', tutorial: 'home', game: 'mission', finish: 'mission', ranking: 'ranking' };
const titles = { intro: '게임 홈', lesson: '오늘의 수학 개념', tutorial: '연습 문제 영상', game: '야구 미션', finish: '미션 결과', ranking: '명예의 전당' };

function Sidebar({ screen, onNavigate, onClose }) {
  return <aside className="flex h-full flex-col border-r border-emerald-100 bg-[#fffdf4] p-5">
    <div className="flex items-center justify-between border-b border-emerald-100 pb-5">
      <div><p className="font-['Press_Start_2P'] text-[9px] text-club-green">SPORTS MATH</p><h1 className="mt-2 font-['Jua'] text-2xl text-club-ink">SM 야구부</h1></div>
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onClose} aria-label="메뉴 닫기"><X size={19} /></Button>
    </div>
    <nav className="mt-6 space-y-2">{navigation.map(({ label, icon: Icon, screen: target, section }) => {
      const active = sections[screen] === section;
      return <button key={label} aria-current={active ? 'page' : undefined} onClick={() => onNavigate(target)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left font-['Jua'] text-lg transition hover:scale-[1.02] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-club-green ${active ? 'bg-emerald-100 text-club-green' : 'text-slate-600 hover:bg-emerald-50'}`}><Icon size={19} />{label}</button>;
    })}</nav>
    <div className="mt-auto rounded-2xl bg-emerald-50 p-4 space-y-2"><p className="font-['Jua'] text-lg text-club-green">오늘의 목표</p><p className="text-sm leading-6 text-slate-600">대각선 송구 3번 성공하고 수학 에이스가 되어보세요!</p></div>
  </aside>;
}

export default function Page() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [screen, setScreen] = useState('intro');
  const navigate = (target) => { setScreen(target); setMenuOpen(false); };
  return <div className="grid h-screen grid-cols-1 overflow-hidden bg-[#eef8f1] md:grid-cols-[2fr_8fr]">
    <div className="hidden md:block"><Sidebar screen={screen} onNavigate={navigate} /></div>
    {menuOpen && <div className="fixed inset-0 z-50 bg-slate-900/20 md:hidden" onClick={() => setMenuOpen(false)}><div className="h-full w-72 bg-[#fffdf4] shadow-2xl" onClick={(event) => event.stopPropagation()}><Sidebar screen={screen} onNavigate={navigate} onClose={() => setMenuOpen(false)} /></div></div>}
    <main className="flex min-w-0 flex-col overflow-hidden">
      <header className="flex items-center gap-3 border-b border-emerald-100 bg-[#fffdf4] px-4 py-3 md:pr-6">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setMenuOpen(true)} aria-label="메뉴 열기"><Menu size={21} /></Button>
        <div className="min-w-0"><p className="font-['Press_Start_2P'] text-[8px] text-club-orange">SM BASEBALL</p><h2 className="truncate font-['Jua'] text-xl text-club-ink">{titles[screen]}</h2></div>
        <span className="ml-auto hidden shrink-0 rounded-xl border border-emerald-200 bg-white px-3 py-2 font-['Jua'] text-sm text-club-green sm:inline-block">오늘의 개념 · 피타고라스의 정리</span>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto"><App screen={screen} onScreenChange={setScreen} /></div>
    </main>
  </div>;
}
