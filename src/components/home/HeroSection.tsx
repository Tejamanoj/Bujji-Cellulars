"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import "./bc-carousel.css";

const slides = [
  ["Shop devices", "Browse products", "/shop", "left top"],
  ["Get a repair", "Book a repair", "/repairs", "right top"],
  ["Accessories", "Explore accessories", "/shop?category=mobile-accessories", "left bottom"],
  ["Back covers", "Shop covers", "/shop?category=back-covers", "right bottom"],
] as const;
const count = slides.length;

export function HeroSection() {
  const [[position, previous], setPosition] = useState([0, 0]);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [touching, setTouching] = useState(false);
  const start = useRef<[number, number] | null>(null);
  const active = ((position % count) + count) % count;
  const stopped = paused || hover || hidden || touching;

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setHidden(document.hidden);
    const reduce = () => { if (motion.matches) setPaused(true); };
    sync();
    reduce();
    document.addEventListener("visibilitychange", sync);
    motion.addEventListener("change", reduce);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      motion.removeEventListener("change", reduce);
    };
  }, []);

  useEffect(() => {
    if (stopped) return;
    const timer = window.setTimeout(() => setPosition(([p]) => [p + 1, p]), 4000);
    return () => window.clearTimeout(timer);
  }, [stopped, position]);

  function move(delta: number) {
    setPaused(true);
    setPosition(([p]) => [p + delta, p]);
  }

  const next = slides[(active + 1) % count];

  return (
    <section className="bcHero" aria-label="Shop and repair" aria-roledescription="carousel"
      onPointerEnter={e => { if (e.pointerType === "mouse") setHover(true); }}
      onPointerLeave={() => setHover(false)}
      onFocus={e => { if (e.target.matches(":focus-visible")) setPaused(true); }}
      onKeyDown={e => {
        if (e.key === "ArrowRight") move(1);
        if (e.key === "ArrowLeft") move(-1);
      }}
      onTouchStart={e => {
        const t = e.touches[0];
        start.current = e.touches.length === 1 ? [t.clientX, t.clientY] : null;
        setTouching(true);
      }}
      onTouchCancel={() => { start.current = null; setTouching(false); }}
      onTouchEnd={e => {
        setTouching(false);
        if (!start.current) return;
        const t = e.changedTouches[0];
        const dx = t.clientX - start.current[0];
        const dy = t.clientY - start.current[1];
        start.current = null;
        if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.4)) move(dx < 0 ? 1 : -1);
      }}>
      <h1 className="sr-only">Bujji Cellulars — devices, accessories and repairs</h1>
      <div className="bcStage">
      <div aria-live={stopped ? "polite" : "off"}>
        {slides.map(([title, action, href, backgroundPosition], i) => {
          const offset = (i - active + count) % count;
          const outgoing = i !== active && i === ((previous % count) + count) % count;
          return (
            <div key={title} className="bcPanel" aria-hidden={i !== active} inert={i !== active}
              style={{ transform: "translateX(" + (outgoing ? (position > previous ? -100 : 100) : offset === count - 1 ? -100 : offset * 100) + "%)",
                transitionProperty: outgoing || !offset ? "transform" : "none",
                zIndex: offset === 0 ? 2 : outgoing ? 1 : 0 }}>
              <div className="bcPhoto" style={{ backgroundPosition }} />
              <div className="bcCopy">
                <small>Bujji Cellulars <span>/</span> 0{i + 1}</small>
                <h2>{title}</h2>
                <Link href={href}>{action} <ArrowUpRight size={17} /></Link>
              </div>
            </div>
          );
        })}
      </div>
      <div className="bcControls">
        <button aria-label={paused ? "Play slideshow" : "Pause slideshow"} onClick={() => setPaused(!paused)}>
          {paused ? <Play size={16}/> : <Pause size={16}/>}
        </button>
        {slides.map(([title], i) => (
          <button key={title} aria-label={"Show " + title} aria-current={active === i}
            onClick={() => move(i - active)}><span /></button>
        ))}
      </div>
      <div className="bcArrows">
        <button aria-label="Previous slide" onClick={() => move(-1)}><ChevronLeft /></button>
        <button aria-label="Next slide" onClick={() => move(1)}><ChevronRight /></button>
      </div>
      </div>
      <button type="button" className="bcNext" aria-label={"Preview next slide: " + next[0]} onClick={() => move(1)}>
        <span className="bcNextPhoto" key={next[0]} style={{ backgroundPosition: next[3] }} />
        <span className="bcNextText"><small>Up next</small>{next[0]}</span>
        <ChevronRight aria-hidden="true" />
      </button>
    </section>
  );
}
